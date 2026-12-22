<template>
  <div class="app-container user-analytics">
    <!-- 顶部：标题 + 口径说明 + 数据更新时间（口径可见性验收项） -->
    <div class="user-analytics__header">
      <div class="user-analytics__title-row">
        <span class="user-analytics__title">用户分析</span>
        <el-popover placement="bottom-start" :width="480" trigger="click">
          <template #reference>
            <el-button link type="primary" :icon="InfoFilled">统计口径</el-button>
          </template>
          <div class="user-analytics__scope">
            <p class="user-analytics__scope-text">{{ definition }}</p>
            <el-divider style="margin: 8px 0" />
            <div
              v-for="(text, key) in USER_SEGMENT_DEFINITIONS"
              :key="key"
              class="user-analytics__scope-step"
            >
              <b>{{ SEGMENT_NAME_LABELS[key] }}</b>
              <span>{{ text }}</span>
            </div>
          </div>
        </el-popover>
        <el-tag v-if="profileBlock.data.value?.delayed" type="warning" size="small" effect="light">
          T+1 数据未产出，最近一天暂不可查
        </el-tag>
      </div>
      <span class="user-analytics__update-time">
        数据更新时间：{{ formatDateTime(profileBlock.data.value?.updateTime ?? '', 'YYYY-MM-DD HH:mm') }}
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
      :partial-data="profileBlock.data.value?.partialData ?? false"
      @change-range="store.setRange"
      @change-category="store.setCategory"
      @change-user-group="store.setUserGroup"
      @change-source-page="store.setSourcePage"
      @refresh="refreshAll"
      @export="handleExport"
    />

    <!-- 用户画像：一次接口返回三个维度（风格/标签/活跃雷达），区块级加载与错误隔离 -->
    <el-card shadow="never" class="user-analytics__card">
      <template #header>
        <div class="user-analytics__card-header">
          <span>用户画像</span>
          <span class="user-analytics__card-sub">{{ profileLabel }}</span>
        </div>
      </template>
      <div v-if="profileBlock.error.value" class="user-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="profileBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="profileBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!profileBlock.loading.value && isProfileEmpty" class="user-analytics__block-state">
        <el-empty description="当前筛选条件下暂无画像数据，请调整时间范围或筛选条件" />
      </div>
      <el-row v-else :gutter="16">
        <el-col :xs="24" :md="8">
          <div class="user-analytics__chart-title">常听风格分布</div>
          <ProfileStyleChart :items="profileBlock.data.value?.style ?? []" :loading="profileBlock.loading.value" />
        </el-col>
        <el-col :xs="24" :md="8">
          <div class="user-analytics__chart-title">兴趣标签 Top10</div>
          <ProfileTagsChart :items="profileBlock.data.value?.interestTags ?? []" :loading="profileBlock.loading.value" />
        </el-col>
        <el-col :xs="24" :md="8">
          <div class="user-analytics__chart-title">活跃程度（指数，全体均值 50）</div>
          <UserRadarChart
            :series="profileRadarSeries"
            :loading="profileBlock.loading.value"
          />
        </el-col>
      </el-row>
    </el-card>

    <!-- 分群对比：雷达并列 + 指标表格，同一接口的两个视角 -->
    <el-card shadow="never" class="user-analytics__card">
      <template #header>
        <div class="user-analytics__card-header">
          <span>分群对比</span>
          <span class="user-analytics__card-sub">新用户 / 活跃用户 / 沉默用户</span>
        </div>
      </template>
      <div v-if="compareBlock.error.value" class="user-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="compareBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="compareBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!compareBlock.loading.value && (compareBlock.data.value?.groups.length ?? 0) === 0" class="user-analytics__block-state">
        <el-empty description="当前筛选条件下暂无分群数据" />
      </div>
      <el-row v-else :gutter="16">
        <el-col :xs="24" :lg="12">
          <div class="user-analytics__chart-title">活跃程度对比</div>
          <UserRadarChart
            :series="compareRadarSeries"
            :colors="compareRadarColors"
            :loading="compareBlock.loading.value"
          />
        </el-col>
        <el-col :xs="24" :lg="12">
          <div class="user-analytics__chart-title">关键指标对比</div>
          <SegmentMetricsTable :groups="compareBlock.data.value?.groups ?? []" :loading="compareBlock.loading.value" />
        </el-col>
      </el-row>
    </el-card>

    <!-- 分群规模趋势 -->
    <el-card shadow="never" class="user-analytics__card">
      <template #header>
        <div class="user-analytics__card-header">
          <span>分群规模趋势</span>
        </div>
      </template>
      <div v-if="trendBlock.error.value" class="user-analytics__block-state">
        <el-result icon="error" title="加载失败" :sub-title="trendBlock.error.value">
          <template #extra>
            <el-button type="primary" @click="trendBlock.load">重试</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="!trendBlock.loading.value && (trendBlock.data.value?.points.length ?? 0) === 0" class="user-analytics__block-state">
        <el-empty description="当前筛选条件下暂无趋势数据" />
      </div>
      <SegmentTrendChart v-else :points="trendBlock.data.value?.points ?? []" :loading="trendBlock.loading.value" />
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, onActivated, onMounted, watch } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import {
  segmentCompare,
  segmentTrend,
  submitUserExport,
  userExportTaskDetail,
  userProfile,
  type SegmentCompareData,
  type SegmentTrendData,
  type UserProfileData,
  type UserSegmentKey,
} from '@/api/modules/analytics/user'
import { useAnalyticsStore } from '@/stores/modules/analytics'
import { useBlock } from '@/composables/useBlock'
import { useExportTask } from '@/composables/useExportTask'
import { formatDateTime } from '@/utils/format'
import {
  SONG_CATEGORY_OPTIONS,
  USER_GROUP_LABELS,
  USER_PROFILE_DEFINITION,
  USER_SEGMENT_COLORS,
  USER_SEGMENT_DEFINITIONS,
} from '@/views/analytics/constants'
import AnalyticsFilterBar from '@/views/analytics/components/AnalyticsFilterBar.vue'
import ProfileStyleChart from './components/ProfileStyleChart.vue'
import ProfileTagsChart from './components/ProfileTagsChart.vue'
import UserRadarChart from './components/UserRadarChart.vue'
import SegmentMetricsTable from './components/SegmentMetricsTable.vue'
import SegmentTrendChart from './components/SegmentTrendChart.vue'

defineOptions({ name: 'AnalyticsUser' })

const store = useAnalyticsStore()

/** 群体编码 -> 展示名（口径弹窗与表格/图表列名共用） */
const SEGMENT_NAME_LABELS: Record<UserSegmentKey, string> = {
  new: '新用户',
  active: '活跃用户',
  silent: '沉默用户',
}

// ---------- 数据：区块级 loading / error，失败不弹全局提示、互相隔离 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，在调用处显式标注响应类型，保留类型检查
const profileBlock = useBlock<UserProfileData | null>(() => userProfile(store.filterParams), null)
const compareBlock = useBlock<SegmentCompareData | null>(() => segmentCompare(store.filterParams), null)
const trendBlock = useBlock<SegmentTrendData | null>(() => segmentTrend(store.filterParams), null)

const definition = computed(() => profileBlock.data.value?.definition ?? USER_PROFILE_DEFINITION)

/** 画像卡副标题：标注当前画像对应的群体与分类（证明图表与筛选联动） */
const profileLabel = computed(() => {
  const categoryLabel = SONG_CATEGORY_OPTIONS.find((item) => item.value === store.category)?.label
  return `${categoryLabel ?? '全部分类'} · ${USER_GROUP_LABELS[store.userGroup]}`
})

/** 画像正常返回但三个维度全为空：视为空数据而非错误 */
const isProfileEmpty = computed(() => {
  const data = profileBlock.data.value
  return (data?.style.length ?? 0) === 0 && (data?.interestTags.length ?? 0) === 0
})

/** 任一区块加载中即视为刷新中：刷新按钮 loading，防止重复点击 */
const refreshing = computed(() =>
  [profileBlock.loading, compareBlock.loading, trendBlock.loading].some(Boolean),
)

// ---------- 雷达系列：画像（单群体）与分群对比（三群体并列） ----------

const profileRadarSeries = computed(() => {
  const radar = profileBlock.data.value?.activityRadar ?? []
  return [{ name: USER_GROUP_LABELS[store.userGroup], values: radar.map((point) => point.value) }]
})

const compareRadarSeries = computed(() =>
  (compareBlock.data.value?.groups ?? []).map((group) => ({
    name: group.name,
    values: group.radar.map((point) => point.value),
  })),
)

const compareRadarColors = computed(() =>
  (compareBlock.data.value?.groups ?? []).map((group) => USER_SEGMENT_COLORS[group.key]),
)

// ---------- 加载调度：筛选变化 -> 全量刷新 ----------

function refreshAll(): void {
  void profileBlock.load()
  void compareBlock.load()
  void trendBlock.load()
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

// ---------- 导出：提交 -> 轮询 -> 完成通知下载（后端记录审计日志） ----------

const { exporting, startExport } = useExportTask({
  reportName: '用户画像报表',
  submit: () => submitUserExport(store.filterParams),
  detail: userExportTaskDetail,
})

function handleExport(): void {
  void startExport('csv')
}
</script>
<style scoped lang="scss">
.user-analytics {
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

  &__chart-title {
    margin-bottom: 4px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }

  &__block-state {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 280px;
  }
}
</style>
