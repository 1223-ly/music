<template>
  <div class="app-container retention-analytics">
    <!-- 顶部：标题 + 口径（本页口径必须默认可见，弹窗承载完整定义） -->
    <div class="retention-analytics__header">
      <div class="retention-analytics__title-row">
        <span class="retention-analytics__title">留存分析</span>
        <el-popover placement="bottom-start" :width="500" trigger="click">
          <template #reference>
            <el-button link type="primary" :icon="InfoFilled">统计口径</el-button>
          </template>
          <p class="retention-analytics__scope">{{ definition }}</p>
        </el-popover>
        <el-tag v-if="matrixBlock.data.value?.delayed" type="warning" size="small" effect="light">
          T+1 数据未产出，最近一天暂不可查
        </el-tag>
      </div>
      <span class="retention-analytics__update-time">
        数据更新时间：{{ formatDateTime(matrixBlock.data.value?.updateTime ?? '', 'YYYY-MM-DD HH:mm') }}
      </span>
    </div>

    <!-- 口径摘要：本页口径强制默认可见（验收项），完整定义见弹窗 -->
    <el-alert type="info" :closable="false" class="retention-analytics__scope-alert">
      <template #title>
        口径：N 日留存率 =（D0 新增用户中第 D+N 日有有效播放的人数）÷（D0 新增用户数）；未成熟 cohort 显示「—」而非 0。时间范围即
        cohort（新增日期）区间。
      </template>
    </el-alert>

    <!-- 筛选栏：时间范围（= cohort 区间）+ 用户群体 + 刷新 + 导出 -->
    <AnalyticsFilterBar
      :range-type="store.rangeType"
      :custom-range="store.customRange"
      :category="store.category"
      :user-group="store.userGroup"
      :source-page="store.sourcePage"
      :refreshing="refreshing"
      :exporting="exporting"
      :last-refresh-time="store.lastRefreshTime"
      :partial-data="matrixBlock.data.value?.partialData ?? false"
      @change-range="store.setRange"
      @change-category="store.setCategory"
      @change-user-group="store.setUserGroup"
      @change-source-page="store.setSourcePage"
      @refresh="refreshAll"
      @export="handleExport"
    />

    <!-- 留存概览：每个周期取最新可计算 cohort（不随时间范围变化，口径见 definition） -->
    <el-card shadow="never" class="retention-analytics__card">
      <template #header>
        <div class="retention-analytics__card-header">
          <span>留存概览</span>
          <span class="retention-analytics__card-sub">各周期取最新可计算 cohort</span>
        </div>
      </template>
      <div v-if="summaryBlock.error.value" class="retention-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="summaryBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="summaryBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!summaryBlock.loading.value && (summaryBlock.data.value?.metrics.length ?? 0) === 0" class="retention-analytics__block-state">
        <el-empty description="暂无留存概览数据" />
      </div>
      <RetentionSummary
        v-else
        :metrics="summaryBlock.data.value?.metrics ?? []"
        :loading="summaryBlock.loading.value"
      />
    </el-card>

    <!-- 留存矩阵：行 = cohort 日（含分母新增人数），列 = D1/D7/D30 -->
    <el-card shadow="never" class="retention-analytics__card">
      <template #header>
        <div class="retention-analytics__card-header">
          <span>留存矩阵</span>
          <span class="retention-analytics__card-sub">单元格按留存率深浅着色，「—」为数据未成熟</span>
        </div>
      </template>
      <div v-if="matrixBlock.error.value" class="retention-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="matrixBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="matrixBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!matrixBlock.loading.value && (matrixBlock.data.value?.cohorts.length ?? 0) === 0" class="retention-analytics__block-state">
        <el-empty description="当前筛选条件下暂无 cohort 数据，请调整时间范围" />
      </div>
      <RetentionMatrix v-else :cohorts="matrixBlock.data.value?.cohorts ?? []" :loading="matrixBlock.loading.value" />
    </el-card>

    <!-- 留存曲线：各周期留存率随 cohort 日期的变化，未成熟为断点 -->
    <el-card shadow="never" class="retention-analytics__card">
      <template #header>
        <div class="retention-analytics__card-header">
          <span>留存曲线</span>
          <span class="retention-analytics__card-sub">未成熟 cohort 断点显示，不做插值</span>
        </div>
      </template>
      <div v-if="curveBlock.error.value" class="retention-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="curveBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="curveBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!curveBlock.loading.value && (curveBlock.data.value?.series.length ?? 0) === 0" class="retention-analytics__block-state">
        <el-empty description="当前筛选条件下暂无曲线数据" />
      </div>
      <RetentionCurve v-else :data="curveBlock.data.value" :loading="curveBlock.loading.value" />
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, onActivated, onMounted, watch } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import {
  retentionCurve,
  retentionExportTaskDetail,
  retentionMatrix,
  retentionSummary,
  submitRetentionExport,
  type RetentionCurveData,
  type RetentionMatrixData,
  type RetentionSummaryData,
} from '@/api/modules/analytics/retention'
import { useAnalyticsStore } from '@/stores/modules/analytics'
import { useBlock } from '@/composables/useBlock'
import { useExportTask } from '@/composables/useExportTask'
import { formatDateTime } from '@/utils/format'
import { RETENTION_DEFINITION } from '@/views/analytics/constants'
import AnalyticsFilterBar from '@/views/analytics/components/AnalyticsFilterBar.vue'
import RetentionSummary from './components/RetentionSummary.vue'
import RetentionMatrix from './components/RetentionMatrix.vue'
import RetentionCurve from './components/RetentionCurve.vue'

defineOptions({ name: 'AnalyticsRetention' })

const store = useAnalyticsStore()

// ---------- 数据：区块级 loading / error，失败不弹全局提示、互相隔离 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，在调用处显式标注响应类型，保留类型检查
const summaryBlock = useBlock<RetentionSummaryData | null>(() => retentionSummary(store.filterParams), null)
const matrixBlock = useBlock<RetentionMatrixData | null>(() => retentionMatrix(store.filterParams), null)
const curveBlock = useBlock<RetentionCurveData | null>(() => retentionCurve(store.filterParams), null)

const definition = computed(() => matrixBlock.data.value?.definition ?? RETENTION_DEFINITION)

/** 任一区块加载中即视为刷新中：刷新按钮 loading，防止重复点击 */
const refreshing = computed(() =>
  [summaryBlock.loading, matrixBlock.loading, curveBlock.loading].some(Boolean),
)

// ---------- 加载调度：筛选变化 -> 全量刷新 ----------

function refreshAll(): void {
  void summaryBlock.load()
  void matrixBlock.load()
  void curveBlock.load()
  store.markRefreshed()
}

let mountedOnce = false
onMounted(() => {
  // 首次进入全量加载；onActivated 首次挂载后也会触发，用标记去重
  mountedOnce = true
  refreshAll()
})

// keepAlive 返回时刷新数据；筛选状态由持久化的 analytics store 保留
onActivated(() => {
  if (!mountedOnce) refreshAll()
  mountedOnce = false
})

// filterParams 是 computed，时间范围（cohort 区间）与用户群体变化都会触发，统一走服务端筛选
watch(
  () => store.filterParams,
  () => refreshAll(),
)

// ---------- 导出：提交 -> 轮询 -> 完成通知下载（后端记录审计日志） ----------

const { exporting, startExport } = useExportTask({
  reportName: '留存矩阵报表',
  submit: () => submitRetentionExport(store.filterParams),
  detail: retentionExportTaskDetail,
})

function handleExport(): void {
  void startExport('csv')
}
</script>
<style scoped lang="scss">
.retention-analytics {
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

  &__scope-alert {
    margin-bottom: 16px;
  }

  &__scope {
    margin: 0;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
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
    font-weight: 600;
  }

  &__card-sub {
    font-size: 12px;
    font-weight: normal;
    color: var(--el-text-color-secondary);
  }

  &__block-state {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 280px;
  }
}
</style>
