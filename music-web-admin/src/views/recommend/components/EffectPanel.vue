<template>
  <div class="effect-panel">
    <!-- 顶部筛选条：策略 / 场景 / 时间范围 / 用户分群 + 查询重置 + 导出 -->
    <el-card class="page-card" shadow="never">
      <div class="effect-filter">
        <el-form inline class="effect-filter__form" @submit.prevent>
          <el-form-item label="策略">
            <el-select
              v-model="filters.strategyId"
              placeholder="全部策略"
              clearable
              filterable
              :loading="strategyLoading"
              style="width: 220px"
            >
              <el-option
                v-for="strategy in strategyOptions"
                :key="strategy.id"
                :label="strategy.name"
                :value="strategy.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="场景">
            <el-select
              v-model="filters.scene"
              placeholder="全部场景"
              clearable
              style="width: 180px"
            >
              <el-option
                v-for="scene in RECOMMEND_SCENES"
                :key="scene"
                :label="scene"
                :value="scene"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="时间范围">
            <el-date-picker
              v-model="filters.range"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              style="width: 260px"
            />
          </el-form-item>
          <el-form-item label="用户分群">
            <el-select v-model="filters.segment" style="width: 200px">
              <el-option
                v-for="segment in USER_SEGMENT_OPTIONS"
                :key="segment"
                :label="segment"
                :value="segment"
              />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :icon="Search" @click="applyFilters">查询</el-button>
            <el-button :icon="Refresh" @click="resetFilters">重置</el-button>
          </el-form-item>
        </el-form>
        <div class="effect-filter__actions">
          <el-button
            v-if="canExport"
            type="primary"
            plain
            :icon="Download"
            :loading="exporting"
            @click="handleExport"
          >
            导出评估报告
          </el-button>
        </div>
      </div>
    </el-card>

    <!-- 指标卡片区块：单区块失败不影响趋势 / 对比 -->
    <el-card class="page-card" shadow="never">
      <template #header>
        <div class="effect-section__header">
          <span>核心指标</span>
          <span v-if="!metricsError && overview" class="effect-section__meta">
            数据更新时间：{{ overview.updateTime }}
          </span>
        </div>
      </template>
      <el-alert
        v-if="metricsError"
        type="error"
        title="指标数据加载失败，点击重试"
        :closable="false"
      >
        <el-button size="small" :icon="RefreshRight" @click="loadMetrics">重试</el-button>
      </el-alert>
      <el-empty v-else-if="metricsEmpty" description="当前筛选条件下暂无指标数据" />
      <template v-else>
        <!-- 口径汇总：保证每个数字都能回答统计口径 -->
        <el-alert type="info" :title="caliberSummary" :closable="false" class="effect-caliber" />
        <div class="effect-metrics">
          <el-card v-for="item in metricItems" :key="item.key" shadow="hover" class="effect-metric">
            <el-skeleton v-if="metricsLoading" :rows="2" animated style="padding: 4px 0" />
            <template v-else>
              <div class="effect-metric__label">
                {{ item.label }}
                <el-tooltip placement="top" effect="light" :show-after="200">
                  <template #content>
                    <span>口径：{{ item.caliber }}</span>
                  </template>
                  <el-icon class="effect-metric__question"><QuestionFilled /></el-icon>
                </el-tooltip>
              </div>
              <div class="effect-metric__value">
                {{ formatNumber(item.value) }}
                <span class="effect-metric__unit">{{ item.unit }}</span>
              </div>
              <div class="effect-metric__footer">
                <!-- 统一语义：正数绿色 ↑ / 负数红色 ↓ -->
                <span class="effect-metric__change" :class="changeClass(item.changeRatio)">
                  <el-icon v-if="item.changeRatio > 0"><CaretTop /></el-icon>
                  <el-icon v-else-if="item.changeRatio < 0"><CaretBottom /></el-icon>
                  环比 {{ changeText(item.changeRatio) }}
                </span>
              </div>
            </template>
          </el-card>
        </div>
      </template>
    </el-card>

    <!-- 趋势图区块 -->
    <el-card class="page-card" shadow="never">
      <template #header>
        <div class="effect-section__header">
          <span>指标趋势</span>
          <span class="effect-section__meta">按天展示，点击图例可切换指标</span>
        </div>
      </template>
      <el-alert v-if="trendError" type="error" title="趋势数据加载失败，点击重试" :closable="false">
        <el-button size="small" :icon="RefreshRight" @click="loadTrend">重试</el-button>
      </el-alert>
      <el-empty v-else-if="trendEmpty" description="该时间段暂无趋势数据" />
      <BaseChart v-else :option="trendOption" :height="340" :loading="trendLoading" />
    </el-card>

    <!-- 策略对比区块：图表画百分比指标，曝光/点击量量纲差异大用表格补充 -->
    <el-card class="page-card" shadow="never">
      <template #header>
        <div class="effect-section__header">
          <span>策略间效果对比</span>
          <span class="effect-section__meta">图表展示百分比指标，曝光 / 点击量见下方表格</span>
        </div>
      </template>
      <el-alert
        v-if="compareError"
        type="error"
        title="对比数据加载失败，点击重试"
        :closable="false"
      >
        <el-button size="small" :icon="RefreshRight" @click="loadCompare">重试</el-button>
      </el-alert>
      <el-empty v-else-if="compareEmpty" description="暂无策略对比数据" />
      <template v-else>
        <BaseChart :option="compareOption" :height="340" :loading="compareLoading" />
        <el-divider content-position="left">曝光 / 点击量明细</el-divider>
        <el-table :data="compareRows" v-loading="compareLoading" border stripe>
          <el-table-column label="策略" prop="strategyName" min-width="180" show-overflow-tooltip />
          <el-table-column label="曝光量（次）" min-width="140" align="right">
            <template #default="{ row }">{{ formatNumber(row.values.exposure) }}</template>
          </el-table-column>
          <el-table-column label="点击量（次）" min-width="140" align="right">
            <template #default="{ row }">{{ formatNumber(row.values.click) }}</template>
          </el-table-column>
        </el-table>
      </template>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  CaretBottom,
  CaretTop,
  Download,
  QuestionFilled,
  Refresh,
  RefreshRight,
  Search,
} from '@element-plus/icons-vue'
import BaseChart from '@/components/BaseChart/index.vue'
import type { ECOption } from '@/plugins/echarts'
import { BizError } from '@/api/request'
import {
  exportReport,
  getEffectCompare,
  getEffectMetrics,
  getEffectTrend,
  getStrategies,
} from '@/api/recommend'
import type {
  EffectCompareRow,
  EffectMetricItem,
  EffectMetricKey,
  EffectOverview,
  EffectQuery,
  EffectTrendPoint,
  Strategy,
} from '@/views/recommend/types'
import {
  EFFECT_METRIC_KEYS,
  EFFECT_METRIC_META,
  RECOMMEND_PERMS,
  RECOMMEND_SCENES,
  USER_SEGMENT_OPTIONS,
} from '@/views/recommend/constants'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'
import { formatNumber } from '@/utils/format'

/**
 * 效果评估面板：指标卡片 / 趋势图 / 策略对比三个区块
 *
 * - 各区块独立 useBlock，单区块失败不影响其他，错误在区块内展示并可重试
 * - 筛选条件点击「查询」后统一应用到三个区块（重置后同样重新拉取）
 * - 曝光/点击与其他百分比指标量纲差异大：对比图表只画百分比指标，
 *   曝光/点击量用表格补充展示
 */

defineOptions({ name: 'EffectPanel' })

// ---------- 筛选条件 ----------

/** 「全部用户」不作为过滤值传给后端，等价于不筛选 */
const ALL_SEGMENT = USER_SEGMENT_OPTIONS[0]

const filters = reactive({
  strategyId: '' as number | '',
  scene: '',
  range: null as [string, string] | null,
  segment: ALL_SEGMENT,
})

function buildQuery(): EffectQuery {
  return {
    strategyId: filters.strategyId,
    scene: filters.scene,
    startTime: filters.range?.[0] ?? '',
    endTime: filters.range?.[1] ?? '',
    segment: filters.segment === ALL_SEGMENT ? '' : filters.segment,
  }
}

/** 已应用的筛选条件：点「查询」后生效，三个区块统一按它拉取 */
const appliedQuery = ref<EffectQuery>(buildQuery())

function applyFilters(): void {
  appliedQuery.value = buildQuery()
  reload()
}

function resetFilters(): void {
  filters.strategyId = ''
  filters.scene = ''
  filters.range = null
  filters.segment = ALL_SEGMENT
  applyFilters()
}

// ---------- 策略下拉选项 ----------

const strategyOptions = ref<Strategy[]>([])
const strategyLoading = ref(false)

async function loadStrategyOptions(): Promise<void> {
  strategyLoading.value = true
  try {
    const result = await getStrategies({ page: 1, pageSize: 100 })
    strategyOptions.value = result.list
  } catch {
    // 选项加载失败不阻塞三个数据区块，仅下拉为空
    strategyOptions.value = []
  } finally {
    strategyLoading.value = false
  }
}

// ---------- 三个数据区块（单区块错误隔离） ----------

const metricsBlock = useBlock<EffectOverview>(() => getEffectMetrics(appliedQuery.value), {
  updateTime: '',
  items: [],
})
const trendBlock = useBlock<EffectTrendPoint[]>(() => getEffectTrend(appliedQuery.value), [])
const compareBlock = useBlock<EffectCompareRow[]>(() => getEffectCompare(appliedQuery.value), [])

const {
  data: overview,
  loading: metricsLoading,
  error: metricsError,
  load: loadMetrics,
} = metricsBlock
const { data: trendPoints, loading: trendLoading, error: trendError, load: loadTrend } = trendBlock
const {
  data: compareRows,
  loading: compareLoading,
  error: compareError,
  load: loadCompare,
} = compareBlock

/** 刷新全部区块（供父组件「刷新」按钮调用） */
function reload(): void {
  loadMetrics()
  loadTrend()
  loadCompare()
}

defineExpose({ reload })

// ---------- 指标卡片 ----------

/** 按 EFFECT_METRIC_KEYS 固定顺序输出 5 张卡片，缺项时用常量口径兜底 */
const metricItems = computed<EffectMetricItem[]>(() =>
  EFFECT_METRIC_KEYS.map((key) => {
    const found = overview.value.items.find((item) => item.key === key)
    if (found) return found
    const meta = EFFECT_METRIC_META[key]
    return {
      key,
      label: meta.label,
      value: 0,
      unit: meta.unit,
      changeRatio: 0,
      caliber: meta.caliber,
    }
  }),
)

const metricsEmpty = computed(
  () => !metricsLoading.value && !metricsError.value && overview.value.items.length === 0,
)

/** 口径汇总：每项 label: caliber 拼接成一行 info 提示 */
const caliberSummary = computed(() =>
  metricItems.value.map((item) => `${item.label}：${item.caliber}`).join('；'),
)

function changeText(ratio: number): string {
  const sign = ratio > 0 ? '+' : ''
  return `${sign}${ratio.toFixed(2)}%`
}

function changeClass(ratio: number): string {
  if (ratio > 0) return 'is-up'
  if (ratio < 0) return 'is-down'
  return 'is-flat'
}

// ---------- 趋势图：5 个指标 5 条线，图例点击切换 ----------

const trendEmpty = computed(
  () => !trendLoading.value && !trendError.value && trendPoints.value.length === 0,
)

const trendOption = computed<ECOption>(() => ({
  tooltip: {
    trigger: 'axis',
    valueFormatter: (value) => formatNumber(Number(value)),
  },
  legend: { top: 0 },
  grid: { left: 56, right: 32, top: 40, bottom: 32 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: trendPoints.value.map((point) => point.date),
  },
  yAxis: { type: 'value' },
  series: EFFECT_METRIC_KEYS.map((key) => ({
    name: EFFECT_METRIC_META[key].label,
    type: 'line' as const,
    smooth: true,
    emphasis: { focus: 'series' },
    data: trendPoints.value.map((point) => point.values[key]),
  })),
}))

// ---------- 策略对比：图表画百分比指标 + 表格补充曝光/点击量 ----------

/** 百分比类指标（对比图系列）；exposure/click 量纲差异大，只进表格 */
const COMPARE_PERCENT_KEYS: EffectMetricKey[] = ['playComplete', 'favorite', 'negative']

const compareEmpty = computed(
  () => !compareLoading.value && !compareError.value && compareRows.value.length === 0,
)

const compareOption = computed<ECOption>(() => ({
  tooltip: {
    trigger: 'axis',
    valueFormatter: (value) => `${formatNumber(Number(value))}%`,
  },
  legend: { top: 0 },
  grid: { left: 56, right: 24, top: 40, bottom: 32 },
  xAxis: {
    type: 'category',
    data: compareRows.value.map((row) => row.strategyName),
  },
  yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
  series: COMPARE_PERCENT_KEYS.map((key) => ({
    name: EFFECT_METRIC_META[key].label,
    type: 'bar' as const,
    emphasis: { focus: 'series' },
    data: compareRows.value.map((row) => row.values[key]),
  })),
}))

// ---------- 导出评估报告（recommend:export） ----------

const canExport = hasPermission(RECOMMEND_PERMS.export)
const exporting = ref(false)

async function handleExport(): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  try {
    const blob = await exportReport(appliedQuery.value)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'recommend-effect-report.csv'
    link.click()
    URL.revokeObjectURL(link.href)
    ElMessage.success('评估报告已导出')
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '导出失败，请稍后重试')
  } finally {
    exporting.value = false
  }
}

// ---------- 初始化 ----------

onMounted(() => {
  loadStrategyOptions()
  reload()
})
</script>

<style scoped lang="scss">
.effect-filter {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  justify-content: space-between;

  &__form {
    flex: 1;
    min-width: 0;

    :deep(.el-form-item) {
      margin-bottom: 0;
      margin-right: 16px;
    }
  }

  &__actions {
    flex-shrink: 0;
  }
}

.effect-section {
  &__header {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
  }

  &__meta {
    font-size: 13px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }
}

.effect-caliber {
  margin-bottom: 12px;

  :deep(.el-alert__title) {
    font-size: 12px;
    font-weight: 400;
    line-height: 1.8;
    color: var(--el-text-color-secondary);
  }
}

.effect-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 1280px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (max-width: 768px) {
    grid-template-columns: repeat(1, minmax(0, 1fr));
  }
}

.effect-metric {
  &__label {
    display: inline-flex;
    gap: 2px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__question {
    color: var(--el-text-color-placeholder);
    cursor: help;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  &__value {
    margin-top: 8px;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.2;
    color: var(--el-text-color-primary);
  }

  &__unit {
    margin-left: 2px;
    font-size: 13px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__footer {
    margin-top: 10px;
  }

  &__change {
    display: inline-flex;
    gap: 2px;
    align-items: center;
    font-size: 13px;

    &.is-up {
      color: var(--el-color-success);
    }

    &.is-down {
      color: var(--el-color-danger);
    }

    &.is-flat {
      color: var(--el-text-color-placeholder);
    }
  }
}
</style>
