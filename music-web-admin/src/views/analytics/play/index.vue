<template>
  <div class="app-container play-analytics">
    <!-- 顶部：标题 + 口径说明 + 数据更新时间（口径可见性验收项） -->
    <div class="play-analytics__header">
      <div class="play-analytics__title-row">
        <span class="play-analytics__title">播放分析</span>
        <el-popover placement="bottom-start" :width="460" trigger="click">
          <template #reference>
            <el-button link type="primary" :icon="InfoFilled">统计口径</el-button>
          </template>
          <p class="play-analytics__scope">{{ definition }}</p>
        </el-popover>
        <el-tag v-if="trendBlock.data.value?.delayed" type="warning" size="small" effect="light">
          最近时段数据可能延迟
        </el-tag>
      </div>
      <span class="play-analytics__update-time">
        数据更新时间：{{ formatDateTime(trendBlock.data.value?.updateTime ?? '', 'YYYY-MM-DD HH:mm') }}
      </span>
    </div>

    <!-- 筛选栏：时间范围 + 维度 + 刷新 + 导出（写入 analytics store，页面 watch 联动刷新） -->
    <AnalyticsFilterBar
      :range-type="store.rangeType"
      :custom-range="store.customRange"
      :category="store.category"
      :user-group="store.userGroup"
      :source-page="store.sourcePage"
      :refreshing="refreshing"
      :exporting="exporting"
      :last-refresh-time="store.lastRefreshTime"
      :partial-data="trendBlock.data.value?.partialData ?? false"
      @change-range="store.setRange"
      @change-category="store.setCategory"
      @change-user-group="store.setUserGroup"
      @change-source-page="store.setSourcePage"
      @refresh="refreshAll"
      @export="handleExport"
    />

    <!-- 趋势：粒度切换仅影响本卡片，只刷新趋势区块 -->
    <el-card shadow="never" class="play-analytics__card">
      <template #header>
        <div class="play-analytics__card-header">
          <span>播放趋势</span>
          <el-radio-group
            :model-value="store.granularity"
            size="small"
            @update:model-value="store.setGranularity($event as PlayGranularity)"
          >
            <el-radio-button v-for="item in GRANULARITY_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio-button>
          </el-radio-group>
        </div>
      </template>
      <div v-if="trendBlock.error.value" class="play-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="trendBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="trendBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!trendBlock.loading.value && trendPoints.length === 0" class="play-analytics__block-state">
        <el-empty description="当前筛选条件下暂无趋势数据，请调整时间范围或筛选条件" />
      </div>
      <PlayTrendChart v-else :data="trendBlock.data.value" :loading="trendBlock.loading.value" />
    </el-card>

    <el-row :gutter="16" class="play-analytics__row">
      <!-- 分布：维度切换仅刷新本区块 -->
      <el-col :xs="24" :lg="12">
        <el-card shadow="never" class="play-analytics__card">
          <template #header>
            <div class="play-analytics__card-header">
              <span>播放分布</span>
              <el-select
                :model-value="dimension"
                size="small"
                style="width: 130px"
                @update:model-value="dimension = $event as PlayDistributionDimension"
              >
                <el-option
                  v-for="item in PLAY_DISTRIBUTION_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </div>
          </template>
          <div v-if="distBlock.error.value" class="play-analytics__block-state">
            <el-result icon="error" title="加载失败" :sub-title="distBlock.error.value">
              <template #extra>
                <el-button type="primary" @click="distBlock.load">重试</el-button>
              </template>
            </el-result>
          </div>
          <div v-else-if="!distBlock.loading.value && (distBlock.data.value?.items.length ?? 0) === 0" class="play-analytics__block-state">
            <el-empty description="当前筛选条件下暂无分布数据" />
          </div>
          <PlayDistribution v-else :data="distBlock.data.value" :loading="distBlock.loading.value" />
        </el-card>
      </el-col>

      <!-- 时段热力图：实时数据，不随粒度切换变化 -->
      <el-col :xs="24" :lg="12">
        <el-card shadow="never" class="play-analytics__card">
          <template #header>
            <div class="play-analytics__card-header">
              <span>活跃时段热力图</span>
              <span class="play-analytics__card-sub">周 × 24 小时</span>
            </div>
          </template>
          <div v-if="heatBlock.error.value" class="play-analytics__block-state">
            <el-result icon="error" title="加载失败" :sub-title="heatBlock.error.value">
              <template #extra>
                <el-button type="primary" @click="heatBlock.load">重试</el-button>
              </template>
            </el-result>
          </div>
          <div v-else-if="!heatBlock.loading.value && (heatBlock.data.value?.cells.length ?? 0) === 0" class="play-analytics__block-state">
            <el-empty description="当前筛选条件下暂无时段数据" />
          </div>
          <PlayHeatmap v-else :data="heatBlock.data.value" :loading="heatBlock.loading.value" />
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>
<script setup lang="ts">
import { computed, onActivated, onMounted, ref, watch } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import {
  playDistribution,
  playExportTaskDetail,
  playHeatmap,
  playTrend,
  submitPlayExport,
  type PlayDistributionData,
  type PlayDistributionDimension,
  type PlayGranularity,
  type PlayHeatmapData,
  type PlayTrendData,
} from '@/api/modules/analytics/play'
import { useAnalyticsStore } from '@/stores/modules/analytics'
import { useBlock } from '@/composables/useBlock'
import { useExportTask } from '@/composables/useExportTask'
import { formatDateTime } from '@/utils/format'
import { GRANULARITY_OPTIONS, PLAY_DEFINITION, PLAY_DISTRIBUTION_OPTIONS } from '@/views/analytics/constants'
import AnalyticsFilterBar from '@/views/analytics/components/AnalyticsFilterBar.vue'
import PlayTrendChart from './components/PlayTrendChart.vue'
import PlayDistribution from './components/PlayDistribution.vue'
import PlayHeatmap from './components/PlayHeatmap.vue'

defineOptions({ name: 'AnalyticsPlay' })

const store = useAnalyticsStore()

// ---------- 数据：区块级 loading / error，失败不弹全局提示、互相隔离 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，在调用处显式标注响应类型，保留类型检查
const trendBlock = useBlock<PlayTrendData | null>(
  () => playTrend({ ...store.filterParams, granularity: store.granularity }),
  null,
)
const distBlock = useBlock<PlayDistributionData | null>(
  () => playDistribution({ ...store.filterParams, dimension: dimension.value }),
  null,
)
const heatBlock = useBlock<PlayHeatmapData | null>(() => playHeatmap(store.filterParams), null)

const definition = computed(() => trendBlock.data.value?.definition ?? PLAY_DEFINITION)

/** 任一区块加载中即视为刷新中：刷新按钮 loading，防止重复点击 */
const refreshing = computed(() =>
  [trendBlock.loading, distBlock.loading, heatBlock.loading].some(Boolean),
)

/** 趋势接口正常返回但所有点为 0：视为空数据而非错误 */
const trendPoints = computed(() => trendBlock.data.value?.points ?? [])

// ---------- 加载调度：筛选变化 -> 全量刷新；粒度/分布维度 -> 单区块刷新 ----------

function refreshAll(): void {
  void trendBlock.load()
  void distBlock.load()
  void heatBlock.load()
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

// filterParams 是 computed，时间范围与任一维度变化都会触发，统一走服务端筛选
watch(
  () => store.filterParams,
  () => refreshAll(),
)
// 粒度切换只影响趋势聚合：单区块刷新，避免其余图表重复请求
watch(
  () => store.granularity,
  () => void trendBlock.load(),
)

// ---------- 播放分布维度切换 ----------

const dimension = ref<PlayDistributionDimension>('platform')
watch(dimension, () => void distBlock.load())

// ---------- 导出：提交 -> 轮询 -> 完成通知下载（后端记录审计日志） ----------

const { exporting, startExport } = useExportTask({
  reportName: '播放趋势报表',
  submit: () => submitPlayExport({ ...store.filterParams, granularity: store.granularity }),
  detail: playExportTaskDetail,
})

function handleExport(): void {
  void startExport('csv')
}
</script>
<style scoped lang="scss">
.play-analytics {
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

  &__row {
    margin-top: 16px;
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

  &__block-state {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 300px;
  }
}
</style>
