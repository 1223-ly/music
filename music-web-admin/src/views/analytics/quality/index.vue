<template>
  <div class="app-container quality-monitor">
    <!-- 顶部：标题 + 口径说明 + 数据更新时间（口径可见性验收项） -->
    <div class="quality-monitor__header">
      <div class="quality-monitor__title-row">
        <span class="quality-monitor__title">数据质量监控</span>
        <el-popover placement="bottom-start" :width="500" trigger="click">
          <template #reference>
            <el-button link type="primary" :icon="InfoFilled">统计口径</el-button>
          </template>
          <p class="quality-monitor__scope">{{ definition }}</p>
        </el-popover>
      </div>
      <span class="quality-monitor__update-time">
        数据更新时间：{{ formatDateTime(overviewBlock.data.value?.updateTime ?? '', 'YYYY-MM-DD HH:mm') }}
      </span>
    </div>

    <!-- 筛选行：质量数据按单日核查（T+1），与其他页的时间范围筛选不同，故使用页面级筛选 -->
    <div class="quality-monitor__filters">
      <el-date-picker
        v-model="date"
        type="date"
        value-format="YYYY-MM-DD"
        placeholder="核查日期"
        :clearable="false"
        :disabled-date="disableFuture"
        style="width: 160px"
      />
      <el-select v-model="issueType" style="width: 140px">
        <el-option v-for="item in QUALITY_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-button :icon="Refresh" :loading="refreshing" @click="refreshAll">刷新</el-button>
      <!-- 导出问题清单：异步任务；无权限角色前端隐藏（后端仍校验 analytics:export） -->
      <el-button
        v-if="canExport"
        type="primary"
        :icon="Download"
        :loading="exporting"
        @click="handleExport"
      >
        导出 CSV
      </el-button>
    </div>

    <!-- 质量概览：健康分 + 四类问题量 -->
    <el-card shadow="never" class="quality-monitor__card">
      <template #header>
        <div class="quality-monitor__card-header">
          <span>质量概览（{{ formatDate(date) }}）</span>
          <span class="quality-monitor__card-sub">健康分低于 90 判定为不健康</span>
        </div>
      </template>
      <div v-if="overviewBlock.error.value" class="quality-monitor__block-state">
        <el-result icon="error" title="加载失败" :sub-title="overviewBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="overviewBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <QualityOverview
        v-else
        :health-score="overviewBlock.data.value?.healthScore ?? 0"
        :metrics="overviewBlock.data.value?.metrics ?? []"
        :loading="overviewBlock.loading.value"
      />
    </el-card>

    <!-- 健康分趋势 -->
    <el-card shadow="never" class="quality-monitor__card">
      <template #header>
        <div class="quality-monitor__card-header">
          <span>健康分趋势（近 30 天）</span>
          <span class="quality-monitor__card-sub">截止 {{ formatDate(date) }}</span>
        </div>
      </template>
      <div v-if="trendBlock.error.value" class="quality-monitor__block-state">
        <el-result icon="error" title="加载失败" :sub-title="trendBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="trendBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!trendBlock.loading.value && (trendBlock.data.value?.points.length ?? 0) === 0" class="quality-monitor__block-state">
        <el-empty description="暂无趋势数据" />
      </div>
      <QualityTrendChart v-else :data="trendBlock.data.value" :loading="trendBlock.loading.value" />
    </el-card>

    <!-- 问题清单：服务端分页/排序（DataTable），danger 级别行高亮 -->
    <el-card shadow="never" class="quality-monitor__card">
      <template #header>
        <div class="quality-monitor__card-header">
          <span>问题清单（{{ formatDate(date) }}）</span>
          <el-alert
            v-if="issuesError"
            :title="issuesError"
            type="error"
            :closable="false"
            class="quality-monitor__issues-error"
          />
        </div>
      </template>
      <DataTable
        ref="issuesTableRef"
        :columns="issueColumns"
        :fetch="fetchIssues"
        :params="{ date, type: issueType }"
        :row-class-name="issueRowClassName"
      >
        <template #type="{ row }">
          <el-tag :type="row.level === 'danger' ? 'danger' : 'warning'" size="small" effect="light">
            {{ QUALITY_TYPE_LABELS[row.type as QualityIssueType] }}
          </el-tag>
        </template>
        <template #detail="{ row }">{{ row.detail }}</template>
        <template #level="{ row }">
          <el-tag :type="QUALITY_LEVEL_META[row.level as QualityIssueLevel].tagType" size="small">
            {{ QUALITY_LEVEL_META[row.level as QualityIssueLevel].label }}
          </el-tag>
        </template>
      </DataTable>
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { InfoFilled, Refresh, Download } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import {
  qualityExportTaskDetail,
  qualityIssues,
  qualityOverview,
  qualityTrend,
  submitQualityExport,
  type QualityIssue,
  type QualityIssueLevel,
  type QualityIssueType,
  type QualityOverviewData,
  type QualityTrendData,
} from '@/api/modules/analytics/quality'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import { useBlock } from '@/composables/useBlock'
import { useExportTask } from '@/composables/useExportTask'
import { hasPermission } from '@/composables/permission'
import { formatDateTime, formatDate } from '@/utils/format'
import { QUALITY_DEFINITION, QUALITY_LEVEL_META, QUALITY_TYPE_LABELS, QUALITY_TYPE_OPTIONS } from '@/views/analytics/constants'
import QualityOverview from './components/QualityOverview.vue'
import QualityTrendChart from './components/QualityTrendChart.vue'

defineOptions({ name: 'AnalyticsQuality' })

// ---------- 页面级筛选：质量按单日核查（T+1，默认昨天），不与其他页共享时间范围 ----------
const date = ref(dayjs().subtract(1, 'day').format('YYYY-MM-DD'))
const issueType = ref<QualityIssueType | 'all'>('all')

/** 禁选今天与未来：当日质量在次日 06:00 后才可查 */
function disableFuture(value: Date): boolean {
  return dayjs(value).isAfter(dayjs().subtract(1, 'day'), 'day')
}

// ---------- 数据：区块级 loading / error，失败不弹全局提示、互相隔离 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，在调用处显式标注响应类型，保留类型检查
const overviewBlock = useBlock<QualityOverviewData | null>(() => qualityOverview({ date: date.value }), null)
const trendBlock = useBlock<QualityTrendData | null>(() => qualityTrend({ date: date.value, days: 30 }), null)

const definition = computed(() => overviewBlock.data.value?.definition ?? QUALITY_DEFINITION)

/** 任一区块加载中即视为刷新中 */
const refreshing = computed(() => [overviewBlock.loading, trendBlock.loading].some(Boolean))

// ---------- 问题清单：DataTable 服务端分页；fetch 内自捕获错误（DataTable.load 不 catch） ----------

const issuesError = ref('')
const issuesTableRef = ref<{ refresh: () => void } | null>(null)

async function fetchIssues(query: Record<string, unknown>): Promise<PageResult<QualityIssue>> {
  issuesError.value = ''
  try {
    return (await qualityIssues({
      date: date.value,
      type: issueType.value,
      pageNum: Number(query.pageNum ?? 1),
      pageSize: Number(query.pageSize ?? 10),
      sortField: query.sortField as string | undefined,
      sortOrder: query.sortOrder as 'ASC' | 'DESC' | undefined,
    })) as PageResult<QualityIssue>
  } catch (error) {
    issuesError.value = error instanceof Error ? error.message : '问题清单加载失败，请稍后重试'
    return { list: [], total: 0 }
  }
}

/** danger 级别行高亮（样式见底部 :deep） */
function issueRowClassName({ row }: { row: Record<string, unknown> }): string {
  return row.level === 'danger' ? 'quality-danger-row' : ''
}

const issueColumns: DataTableColumn[] = [
  { prop: 'type', label: '类型', width: 110, slot: 'type' },
  { prop: 'metric', label: '指标 / 事件', width: 150 },
  { prop: 'detail', label: '问题描述', minWidth: 320, slot: 'detail', showOverflowTooltip: false },
  { prop: 'level', label: '级别', width: 90, slot: 'level' },
  { prop: 'detectedAt', label: '检出时间', width: 140, sortable: true },
]

// ---------- 加载调度：日期变化 -> 概览/趋势刷新；类型变化只影响问题清单（DataTable params 深监听） ----------

function refreshAll(): void {
  void overviewBlock.load()
  void trendBlock.load()
  void issuesTableRef.value?.refresh()
}

onMounted(() => {
  refreshAll()
})

watch(date, () => {
  void overviewBlock.load()
  void trendBlock.load()
})

// ---------- 导出：提交 -> 轮询 -> 完成通知下载（后端记录审计日志） ----------

// 导出按钮权限：前端隐藏仅是交互优化，后端仍会校验 analytics:export 并记录审计日志
const canExport = hasPermission('analytics:export')

const { exporting, startExport } = useExportTask({
  reportName: '质量问题清单',
  submit: () => submitQualityExport({ date: date.value, type: issueType.value }),
  detail: qualityExportTaskDetail,
})

function handleExport(): void {
  void startExport('csv')
}
</script>
<style scoped lang="scss">
.quality-monitor {
  &__header {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  &__title-row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }

  &__title {
    font-size: 16px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__update-time {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__scope {
    margin: 0;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }

  &__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    margin-bottom: 16px;
  }

  &__card {
    & + & {
      margin-top: 16px;
    }
  }

  &__card-header {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    font-weight: 600;
  }

  &__card-sub {
    font-size: 12px;
    font-weight: normal;
    color: var(--el-text-color-secondary);
  }

  &__issues-error {
    flex: 1;
    max-width: 480px;
    padding: 4px 12px;
  }

  &__block-state {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 220px;
  }

  // danger 行高亮：el-table 行内元素在子组件内，需 :deep 穿透
  :deep(.quality-danger-row td.el-table__cell) {
    background: var(--el-color-danger-light-9);
  }
}
</style>
