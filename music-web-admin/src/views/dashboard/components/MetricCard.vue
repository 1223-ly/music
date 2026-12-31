<template>
  <el-card
    class="metric-card page-card"
    shadow="hover"
    :class="{ 'is-loading': loading }"
    role="button"
    tabindex="0"
    @click="emit('drill', metric.key)"
    @keydown.enter="emit('drill', metric.key)"
  >
    <!-- 骨架屏：占位高度与内容一致，避免加载完成前后布局跳动 -->
    <el-skeleton v-if="loading" :rows="2" animated style="padding: 4px 0" />

    <template v-else>
      <div class="metric-card__header">
        <span class="metric-card__title">
          {{ dict?.name ?? metric.key }}
          <!-- 口径说明：来自指标字典（系统管理维护），hover 弹出完整口径 -->
          <el-tooltip v-if="dict" placement="top" effect="light" :show-after="200">
            <template #content>
              <div class="metric-card__dict">
                <p><b>统计定义：</b>{{ dict.definition }}</p>
                <p><b>计算公式：</b>{{ dict.formula }}</p>
                <p><b>数据来源：</b>{{ dict.source }}</p>
                <p><b>更新频率：</b>{{ dict.updateFrequency }}</p>
                <p><b>是否去重：</b>{{ dict.dedup }}</p>
                <p><b>异常过滤：</b>{{ dict.anomalyFilter }}</p>
              </div>
            </template>
            <el-icon class="metric-card__question"><QuestionFilled /></el-icon>
          </el-tooltip>
        </span>
        <!-- 区块级更新频率标识 -->
        <el-tag :type="freshness.tagType" size="small" effect="plain">{{ freshness.label }}</el-tag>
      </div>

      <div class="metric-card__value">
        {{ formatNumber(metric.value) }}
        <!-- 副值：如歌曲卡片"总数 / 上架数"中的上架数 -->
        <span v-if="metric.subValue !== null && metric.subLabel" class="metric-card__sub">
          {{ metric.subLabel }} {{ formatNumber(metric.subValue) }}
        </span>
      </div>

      <div class="metric-card__footer">
        <span
          v-if="metric.changeRatio !== null"
          class="metric-card__change"
          :style="{ color: changeColor }"
        >
          <el-icon v-if="direction === ChangeDirection.UP"><CaretTop /></el-icon>
          <el-icon v-else-if="direction === ChangeDirection.DOWN"><CaretBottom /></el-icon>
          {{ changeText }}
        </span>
        <span v-else class="metric-card__change metric-card__change--muted">—</span>

        <svg
          v-if="sparkPoints"
          class="metric-card__spark"
          :viewBox="`0 0 ${SPARK_VIEWBOX.width} ${SPARK_VIEWBOX.height}`"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            :points="sparkPoints"
            fill="none"
            :stroke="sparkColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
    </template>
  </el-card>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { CaretTop, CaretBottom, QuestionFilled } from '@element-plus/icons-vue'
import type { MetricCardData, MetricDictItem } from '@/api/modules/dashboard'
import { formatNumber } from '@/utils/format'
import {
  CHANGE_COLORS,
  CHANGE_EPSILON,
  FRESHNESS_META,
} from '@/views/dashboard/constants'

/**
 * 核心指标卡片：指标名 + 口径 tooltip + 当前值/副值 + 环比 + 近 7 天 sparkline
 * 整卡可点，点击由父组件统一做下钻（目标不存在时有兜底提示）
 */
const props = defineProps<{
  metric: MetricCardData
  /** 指标字典中该指标的口径说明，接口未返回前不显示 ? 图标 */
  dict?: MetricDictItem | null
  loading: boolean
}>()

const emit = defineEmits<{
  drill: [key: string]
}>()

const freshness = computed(() => FRESHNESS_META[props.metric.freshness])

// ---------- 环比展示（颜色语义约定见 constants.ts 的 CHANGE_COLORS 注释） ----------

enum ChangeDirection {
  UP = 'up',
  DOWN = 'down',
  FLAT = 'flat',
}

const direction = computed<ChangeDirection>(() => {
  const ratio = props.metric.changeRatio
  if (ratio === null || Math.abs(ratio) < CHANGE_EPSILON) return ChangeDirection.FLAT
  return ratio > 0 ? ChangeDirection.UP : ChangeDirection.DOWN
})

const changeColor = computed(
  () =>
    ({
      [ChangeDirection.UP]: CHANGE_COLORS.up,
      [ChangeDirection.DOWN]: CHANGE_COLORS.down,
      [ChangeDirection.FLAT]: CHANGE_COLORS.flat,
    })[direction.value],
)

const changeText = computed(() => {
  const ratio = props.metric.changeRatio
  if (ratio === null) return ''
  const sign = ratio > 0 ? '+' : ''
  return `${props.metric.changeLabel ?? '环比'} ${sign}${(ratio * 100).toFixed(1)}%`
})

// ---------- sparkline：纯 SVG 实现 ----------
// 6 张卡片若各挂一个 ECharts 实例开销偏大，迷你趋势线用 SVG polyline 足够。

const SPARK_VIEWBOX = { width: 100, height: 28, padding: 2 }

const sparkPoints = computed<string>(() => {
  const values = props.metric.spark
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  // max === min（水平线）时把 y 固定在中线，避免除以 0
  const span = max - min || 1
  const { width, height, padding } = SPARK_VIEWBOX
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width
      const y = height - padding - ((value - min) / span) * (height - padding * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
})

/** sparkline 颜色跟随环比方向，与上方数字语义一致 */
const sparkColor = computed(() => changeColor.value)
</script>
<style scoped lang="scss">
.metric-card {
  cursor: pointer;
  transition: transform 0.2s;

  &:hover,
  &:focus-visible {
    transform: translateY(-2px);
    outline: none;
  }

  &.is-loading {
    cursor: default;
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__title {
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

  &__sub {
    margin-left: 8px;
    font-size: 13px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    margin-top: 10px;
  }

  &__change {
    display: inline-flex;
    gap: 2px;
    align-items: center;
    font-size: 13px;

    &--muted {
      color: var(--el-text-color-placeholder);
    }
  }

  &__spark {
    width: 100px;
    height: 28px;
    flex-shrink: 0;
  }

  &__dict {
    max-width: 320px;
    font-size: 12px;
    line-height: 1.8;

    p {
      margin: 0;
    }
  }
}
</style>
