<template>
  <div class="app-container dashboard">
    <!-- 顶部筛选与状态栏 -->
    <FilterBar
      :range-type="store.rangeType"
      :custom-range="store.customRange"
      :refreshing="refreshing"
      :last-refresh-time="store.lastRefreshTime"
      :partial-data="summaryBlock.data.value?.partialData ?? false"
      @change-range="store.setRange"
      @refresh="refreshAll"
      @export="handleExport"
    />

    <!-- 异常提醒区 -->
    <AlertPanel
      :alerts="alertBlock.data.value"
      :loading="alertBlock.loading.value"
      :error="alertBlock.error.value"
      @retry="alertBlock.load"
      @handle="handleAlert"
    />

    <!-- 核心指标卡片：1 行 6 列，窄屏自动换行 -->
    <el-row :gutter="16">
      <el-col v-for="metric in visibleMetrics" :key="metric.key" :xs="24" :sm="12" :md="8" :lg="4">
        <MetricCard
          :metric="metric"
          :dict="dictMap.get(metric.key) ?? null"
          :loading="summaryBlock.loading.value && !summaryBlock.data.value"
          @drill="drillMetric"
        />
      </el-col>
    </el-row>

    <!-- 趋势图表 + 内容概况 -->
    <el-row :gutter="16" class="dashboard__section">
      <el-col :xs="24" :lg="14">
        <TrendChart
          :data="trendBlock.data.value"
          :loading="trendBlock.loading.value"
          :error="trendBlock.error.value"
          @retry="trendBlock.load"
        />
      </el-col>
      <el-col :xs="24" :lg="10">
        <ContentOverview
          :data="contentBlock.data.value"
          :loading="contentBlock.loading.value"
          :error="contentBlock.error.value"
          @retry="contentBlock.load"
          @drill="drillContent"
        />
      </el-col>
    </el-row>

    <!-- 热门排行：三栏并排，排序指标与时间范围联动 -->
    <div class="dashboard__ranking-head">
      <span class="dashboard__section-title">热门排行</span>
      <el-radio-group
        :model-value="store.rankingMetric"
        size="small"
        @update:model-value="onRankingMetricChange($event as RankingMetric)"
      >
        <el-radio-button
          v-for="item in RANKING_METRIC_OPTIONS"
          :key="item.value"
          :value="item.value"
        >
          {{ item.label }}
        </el-radio-button>
      </el-radio-group>
    </div>
    <el-row :gutter="16">
      <template v-if="rankingBlock.data.value.length > 0">
        <el-col v-for="group in rankingBlock.data.value" :key="group.type" :xs="24" :md="8">
          <RankingList
            :type="group.type"
            :items="group.items"
            :loading="rankingBlock.loading.value"
            :error="rankingBlock.error.value"
            :metric="store.rankingMetric"
            @retry="rankingBlock.load"
            @item-click="(item: RankingItem) => drillRanking(group.type, item)"
          />
        </el-col>
      </template>
      <!-- 首次加载骨架：三栏等宽占位 -->
      <template v-else>
        <el-col
          v-for="type in ['song', 'artist', 'playlist'] as const"
          :key="type"
          :xs="24"
          :md="8"
        >
          <RankingList
            :type="type"
            :items="[]"
            :loading="true"
            :error="''"
            :metric="store.rankingMetric"
          />
        </el-col>
      </template>
    </el-row>

    <!-- 页脚：全局数据更新时间（导航栏全局统计的兜底展示） -->
    <div class="dashboard__footer">
      全局数据最近刷新：{{ store.lastRefreshTime || formatDateTime(appStore.dataUpdateTime) }}
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ElNotification } from 'element-plus'
import {
  alerts,
  contentOverview,
  exportReport,
  exportTaskDetail,
  metricsDict,
  ranking,
  summary,
  trend,
} from '@/api/modules/dashboard'
import type {
  ContentOverviewData,
  ContentStatus,
  DashboardAlert,
  DashboardSummary,
  ExportFormat,
  ExportTask,
  MetricCardData,
  MetricDictItem,
  RankingGroup,
  RankingItem,
  RankingMetric,
  TrendData,
} from '@/api/modules/dashboard'
import { useAppStore } from '@/stores/modules/app'
import { useDashboardStore } from '@/stores/modules/dashboard'
import { formatDateTime } from '@/utils/format'
import AlertPanel from '@/views/dashboard/components/AlertPanel.vue'
import ContentOverview from '@/views/dashboard/components/ContentOverview.vue'
import FilterBar from '@/views/dashboard/components/FilterBar.vue'
import MetricCard from '@/views/dashboard/components/MetricCard.vue'
import RankingList from '@/views/dashboard/components/RankingList.vue'
import TrendChart from '@/views/dashboard/components/TrendChart.vue'
import { drillTo } from '@/views/dashboard/composables/drill'
import { useBlock } from '@/composables/useBlock'
import {
  CONTENT_DRILL,
  EXPORT_POLL_INTERVAL,
  EXPORT_POLL_TIMEOUT,
  METRIC_DRILL,
  RANKING_DRILL,
  RANKING_METRIC_OPTIONS,
} from '@/views/dashboard/constants'

defineOptions({ name: 'Dashboard' })

const router = useRouter()
const appStore = useAppStore()
const store = useDashboardStore()

// ---------- 区块级数据：每个区块独立的 loading / error，互不影响 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，这里在调用处显式标注响应类型，保留类型检查

const summaryBlock = useBlock<DashboardSummary | null>(() => summary(store.rangeParams), null)
const trendBlock = useBlock<TrendData | null>(() => trend(store.rangeParams), null)
const contentBlock = useBlock<ContentOverviewData | null>(() => contentOverview(), null)
const rankingBlock = useBlock<RankingGroup[]>(
  () => ranking({ ...store.rangeParams, metric: store.rankingMetric }),
  [],
)
const alertBlock = useBlock<DashboardAlert[]>(() => alerts(), [])
// 指标字典与筛选无关，只加载一次；失败可重试
const dictBlock = useBlock<MetricDictItem[]>(() => metricsDict(), [])

const dictMap = computed(() => {
  const map = new Map<string, MetricDictItem>()
  dictBlock.data.value.forEach((item) => map.set(item.key, item))
  return map
})

/** 首次加载时卡片骨架占位：保持 6 卡布局稳定，避免加载完成前后布局跳动 */
const placeholderMetrics = computed<MetricCardData[]>(() =>
  Array.from({ length: 6 }, (_, index) => ({
    key: `placeholder-${index}`,
    value: 0,
    subValue: null,
    subLabel: null,
    changeRatio: null,
    changeLabel: null,
    spark: [],
    freshness: 'hourly' as const,
    updateTime: '',
  })),
)

const visibleMetrics = computed(() => summaryBlock.data.value?.metrics ?? placeholderMetrics.value)

// ---------- 加载调度 ----------

/** 随时间范围变化的数据：卡片 + 趋势 + 排行 */
function loadRangeBlocks(): void {
  void summaryBlock.load()
  void trendBlock.load()
  void rankingBlock.load()
}

/** 与时间范围无关的当前状态数据：内容概况 + 告警 */
function loadStateBlocks(): void {
  void contentBlock.load()
  void alertBlock.load()
}

/** 任一区块加载中即视为刷新中：刷新按钮进入 loading 态，防止重复点击 */
const refreshing = computed(() =>
  [
    summaryBlock.loading,
    trendBlock.loading,
    contentBlock.loading,
    rankingBlock.loading,
    alertBlock.loading,
  ].some(Boolean),
)

function refreshAll(): void {
  loadRangeBlocks()
  loadStateBlocks()
  void dictBlock.load()
  store.markRefreshed()
  // 同步导航栏共享的全局统计（数据更新时间、告警数）；失败不影响本页区块
  appStore.fetchGlobalStats().catch(() => {})
}

let mountedOnce = false
onMounted(() => {
  // 首次进入全量加载；onActivated 首次挂载后也会触发，用标记去重
  mountedOnce = true
  refreshAll()
})

// keepAlive 返回时刷新数据：下钻处理后明细可能已变化，回来应看到最新状态
// （筛选状态由持久化的 dashboard store 保留，不受重建影响）
onActivated(() => {
  if (!mountedOnce) refreshAll()
  mountedOnce = false
})

// 时间范围 / 排行指标变化 -> 相关区块同步刷新
// rangeParams 是 computed，依赖 rangeType 与 customRange，两者任一变化都会触发
watch(
  () => store.rangeParams,
  () => loadRangeBlocks(),
)
watch(
  () => store.rankingMetric,
  () => void rankingBlock.load(),
)

// ---------- 下钻 ----------
// 所有下钻统一走 drillTo：目标页面存在则带筛选条件跳转，未上线则提示而非 404。

function drillMetric(key: string): void {
  const target = METRIC_DRILL[key]
  if (!target) return
  // 今日新增用户：带注册时间范围，目标列表页读取后自动应用，
  // 保证"卡片数字 = 列表条数"（今日新增按当日 0 点起统计，时区 Asia/Shanghai）
  const extraQuery: Record<string, string> = { from: 'dashboard' }
  if (key === 'new-users-today') {
    extraQuery.createTimeStart = dayjs().format('YYYY-MM-DD')
    extraQuery.createTimeEnd = dayjs().format('YYYY-MM-DD')
  }
  drillTo(router, target, extraQuery)
}

function drillContent(type: string, status?: ContentStatus): void {
  const target = CONTENT_DRILL[type]
  if (!target) return
  // 状态筛选通过 query 传递，目标列表读取后按状态过滤（如待审核队列）
  drillTo(router, target, { from: 'dashboard', ...(status ? { status } : {}) })
}

function drillRanking(type: 'song' | 'artist' | 'playlist', item: RankingItem): void {
  const target = RANKING_DRILL[type]
  drillTo(router, target, { id: String(item.id) })
}

function handleAlert(alert: DashboardAlert): void {
  // 异常提醒与"任务与告警"模块联动：target 为该告警的处理入口路径
  drillTo(router, { moduleName: alert.targetName, path: alert.target })
}

// ---------- 异步导出：提交 -> 轮询 -> 完成通知下载 ----------

const exporting = ref(false)
/** 进行中的轮询定时器：页面卸载时统一清理，避免离开页面后继续轮询 */
const exportTimers = new Set<number>()

async function handleExport(format: ExportFormat): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  try {
    // 后端校验 dashboard:export 权限并记录审计日志（操作人/时间/筛选条件/数据范围）
    const { taskId } = await exportReport({
      ...store.rangeParams,
      format,
    })
    ElMessage.success('导出任务已提交，可在任务中心查看进度')
    pollExportTask(taskId)
  } catch {
    // 提交失败（含越权 403）：createExportTask 为 silent 请求，此处统一提示
    ElMessage.error('导出任务提交失败，请稍后重试')
  } finally {
    exporting.value = false
  }
}

/** 轮询任务状态：完成通知下载；失败给出原因；超时提示到任务中心查看 */
function pollExportTask(taskId: string): void {
  const startAt = Date.now()
  const timer = window.setInterval(async () => {
    try {
      const task: ExportTask = await exportTaskDetail(taskId)
      if (task.status === 'success') {
        stopPoll()
        ElNotification({
          title: '导出完成',
          message: '报表已生成，可在任务中心下载',
          type: 'success',
          duration: 10_000,
        })
        // Mock 环境返回占位文件地址；真实环境为对象存储签名 URL
        if (task.fileUrl) window.open(task.fileUrl, '_blank')
      } else if (task.status === 'failed') {
        stopPoll()
        ElNotification({
          title: '导出失败',
          message: task.failureReason ?? '未知原因，可在任务中心重试',
          type: 'error',
        })
      } else if (Date.now() - startAt > EXPORT_POLL_TIMEOUT) {
        stopPoll()
        ElMessage.info('导出任务处理时间较长，请稍后在任务中心查看')
      }
    } catch {
      stopPoll()
      ElMessage.error('导出任务状态查询失败，请到任务中心查看')
    }
  }, EXPORT_POLL_INTERVAL)
  exportTimers.add(timer)

  function stopPoll(): void {
    window.clearInterval(timer)
    exportTimers.delete(timer)
  }
}

onUnmounted(() => {
  exportTimers.forEach((timer) => window.clearInterval(timer))
  exportTimers.clear()
})

function onRankingMetricChange(value: RankingMetric): void {
  store.setRankingMetric(value)
}
</script>
<style scoped lang="scss">
.dashboard {
  &__section {
    margin-top: 16px;
  }

  &__ranking-head {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    margin: 16px 0;
  }

  &__section-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__footer {
    margin-top: 16px;
    font-size: 12px;
    text-align: right;
    color: var(--el-text-color-placeholder);
  }
}
</style>