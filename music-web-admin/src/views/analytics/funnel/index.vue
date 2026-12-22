<template>
  <div class="app-container funnel">
    <!-- 顶部：标题 + 口径说明 + 数据更新时间（口径可见性验收项） -->
    <div class="funnel__header">
      <div class="funnel__title-row">
        <span class="funnel__title">转化漏斗</span>
        <el-popover placement="bottom-start" :width="460" trigger="click">
          <template #reference>
            <el-button link type="primary" :icon="InfoFilled">统计口径</el-button>
          </template>
          <div class="funnel__scope">
            <p class="funnel__scope-text">{{ definition }}</p>
            <el-divider style="margin: 8px 0" />
            <div v-for="step in FUNNEL_STEPS" :key="step.key" class="funnel__scope-step">
              <b>{{ step.name }}</b>
              <span>{{ step.definition }}</span>
            </div>
          </div>
        </el-popover>
        <el-tag v-if="overview.data.value?.delayed" type="warning" size="small" effect="light">
          T+1 数据未产出，最近一天暂不可查
        </el-tag>
      </div>
      <span class="funnel__update-time">
        数据更新时间：{{ formatDateTime(overview.data.value?.updateTime ?? '', 'YYYY-MM-DD HH:mm') }}
      </span>
    </div>

    <!-- 筛选栏：时间范围 + 维度 + 刷新 + 导出（写入 analytics store，页面 watch 联动刷新） -->
    <AnalyticsFilterBar
      :range-type="store.rangeType"
      :custom-range="store.customRange"
      :category="store.category"
      :user-group="store.userGroup"
      :source-page="store.sourcePage"
      :refreshing="overview.loading.value"
      :exporting="exporting"
      :last-refresh-time="store.lastRefreshTime"
      :partial-data="overview.data.value?.partialData ?? false"
      @change-range="store.setRange"
      @change-category="store.setCategory"
      @change-user-group="store.setUserGroup"
      @change-source-page="store.setSourcePage"
      @refresh="refresh"
      @export="handleExport"
    />

    <!-- 漏斗图：区块级加载/错误/空状态，与其他区块互不影响 -->
    <el-card shadow="never" class="funnel__card">
      <template #header>
        <div class="funnel__card-header">
          <span>各环节转化情况</span>
          <span v-if="funnelLabel" class="funnel__card-sub">{{ funnelLabel }}</span>
        </div>
      </template>
      <div v-if="overview.error.value" class="funnel__block-error">
        <el-result icon="error" title="加载失败" :sub-title="overview.error.value">
          <template #extra>
            <el-button type="primary" @click="overview.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!overview.loading.value && isEmpty" class="funnel__block-empty">
        <el-empty description="当前筛选条件下暂无漏斗数据，请调整时间范围或筛选条件" />
      </div>
      <FunnelChart v-else :data="overview.data.value" :loading="overview.loading.value" />
    </el-card>

    <!-- 环节明细表：与漏斗图同源数据，展示绝对量与环节间转化率 -->
    <el-card shadow="never" class="funnel__card">
      <template #header>
        <div class="funnel__card-header">
          <span>环节明细</span>
          <span v-if="definition" class="funnel__card-sub">口径见顶部「统计口径」</span>
        </div>
      </template>
      <FunnelStepTable :steps="overview.data.value?.steps ?? []" :loading="overview.loading.value && !overview.data.value" />
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, onActivated, onMounted, watch } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import {
  funnelExportTaskDetail,
  funnelOverview,
  submitFunnelExport,
  type FunnelOverviewData,
} from '@/api/modules/analytics/funnel'
import { useAnalyticsStore } from '@/stores/modules/analytics'
import { useBlock } from '@/composables/useBlock'
import { useExportTask } from '@/composables/useExportTask'
import { formatDateTime } from '@/utils/format'
import { FUNNEL_DEFINITION, FUNNEL_STEPS, SOURCE_PAGE_LABELS, SONG_CATEGORY_OPTIONS, USER_GROUP_LABELS } from '@/views/analytics/constants'
import AnalyticsFilterBar from '@/views/analytics/components/AnalyticsFilterBar.vue'
import FunnelChart from './components/FunnelChart.vue'
import FunnelStepTable from './components/FunnelStepTable.vue'

defineOptions({ name: 'AnalyticsFunnel' })

const store = useAnalyticsStore()

// ---------- 数据：区块级 loading / error，失败不弹全局提示 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，在调用处显式标注响应类型，保留类型检查
const overview = useBlock<FunnelOverviewData | null>(() => funnelOverview(store.filterParams), null)

const definition = computed(() => overview.data.value?.definition ?? FUNNEL_DEFINITION)

/** 当前筛选条件的人类可读描述（卡片副标题，证明图表与筛选联动） */
const funnelLabel = computed(() => {
  const categoryLabel = SONG_CATEGORY_OPTIONS.find((item) => item.value === store.category)?.label
  const dims = [
    categoryLabel ?? '全部分类',
    USER_GROUP_LABELS[store.userGroup],
    SOURCE_PAGE_LABELS[store.sourcePage],
  ]
  return `${dims.join(' · ')}`
})

/** 接口正常返回但五个环节全为 0：视为空数据而非错误 */
const isEmpty = computed(() => {
  const steps = overview.data.value?.steps ?? []
  return steps.length > 0 && steps.every((step) => step.users === 0)
})

// ---------- 加载调度：筛选变化 -> 同步刷新 ----------

function refresh(): void {
  void overview.load()
  store.markRefreshed()
}

let mountedOnce = false
onMounted(() => {
  // 首次进入全量加载；onActivated 首次挂载后也会触发，用标记去重
  mountedOnce = true
  refresh()
})

// keepAlive 返回时刷新数据；筛选状态由持久化的 analytics store 保留
onActivated(() => {
  if (!mountedOnce) refresh()
  mountedOnce = false
})

// filterParams 是 computed，时间范围与任一维度变化都会触发，统一走服务端筛选
watch(
  () => store.filterParams,
  () => refresh(),
)

// ---------- 导出：提交 -> 轮询 -> 完成通知下载（后端记录审计日志） ----------

const { exporting, startExport } = useExportTask({
  reportName: '转化漏斗报表',
  submit: () => submitFunnelExport(store.filterParams),
  detail: funnelExportTaskDetail,
})

function handleExport(): void {
  void startExport('csv')
}
</script>
<style scoped lang="scss">
.funnel {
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
    &-text {
      margin: 0;
      font-size: 13px;
      line-height: 1.8;
      color: var(--el-text-color-regular);
    }

    &-step {
      display: flex;
      gap: 8px;
      margin-top: 6px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-text-color-secondary);

      b {
        flex-shrink: 0;
      }
    }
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

  &__block-error,
  &__block-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 320px;
  }
}
</style>
