<template>
  <el-row :gutter="16">
    <!-- 健康分总览 -->
    <el-col :xs="24" :md="6">
      <div v-loading="loading" class="quality-overview__score">
        <div class="quality-overview__score-label">健康分</div>
        <div class="quality-overview__score-value" :style="{ color: scoreColor }">{{ healthScore }}</div>
        <div class="quality-overview__score-meta">{{ scoreLevel }}</div>
      </div>
    </el-col>
    <!-- 四类问题量 + 环比 -->
    <el-col v-for="item in metrics" :key="item.key" :xs="24" :sm="12" :md="4">
      <div v-loading="loading" class="quality-overview__metric">
        <div class="quality-overview__metric-label">{{ item.label }}</div>
        <div class="quality-overview__metric-value">{{ formatNumber(item.value) }}</div>
        <!-- 环比沿用全站"涨跌"语义（上升=红、下降=绿）：问题量上涨是需要关注的异常 -->
        <div
          v-if="item.changeRatio !== null"
          class="quality-overview__metric-change"
          :style="{ color: changeColor(item.changeRatio) }"
        >
          较前日 {{ item.changeRatio >= 0 ? '▲' : '▼' }} {{ (Math.abs(item.changeRatio) * 100).toFixed(1) }}%
        </div>
        <div v-else class="quality-overview__metric-change">—</div>
      </div>
    </el-col>
  </el-row>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { QualityMetricItem } from '@/api/modules/analytics/quality'
import { CHANGE_COLORS } from '@/views/dashboard/constants'
import { formatNumber } from '@/utils/format'

/**
 * 质量概览：健康分 + 四类问题量卡片
 * 健康分语义色：≥95 绿（健康）、90~95 橙（关注）、<90 红（不健康），口径见 definition
 */
const props = defineProps<{
  healthScore: number
  metrics: QualityMetricItem[]
  loading: boolean
}>()

const scoreColor = computed(() => {
  if (props.healthScore >= 95) return 'var(--el-color-success)'
  if (props.healthScore >= 90) return 'var(--el-color-warning)'
  return 'var(--el-color-danger)'
})

const scoreLevel = computed(() => {
  if (props.healthScore >= 95) return '健康'
  if (props.healthScore >= 90) return '需关注'
  return '不健康（低于 90）'
})

/** 问题量涨跌颜色：上涨=红（异常信号），与数据总览共用语义 */
function changeColor(changeRatio: number): string {
  if (Math.abs(changeRatio) < 0.0001) return CHANGE_COLORS.flat
  return changeRatio > 0 ? CHANGE_COLORS.up : CHANGE_COLORS.down
}
</script>
<style scoped lang="scss">
.quality-overview {
  &__score,
  &__metric {
    height: 100%;
    padding: 14px 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  &__score-label,
  &__metric-label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__score-value {
    margin-top: 6px;
    font-size: 32px;
    font-weight: 700;
    line-height: 1.2;
  }

  &__score-meta {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__metric-value {
    margin-top: 6px;
    font-size: 22px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__metric-change {
    margin-top: 4px;
    font-size: 12px;
  }
}
</style>
