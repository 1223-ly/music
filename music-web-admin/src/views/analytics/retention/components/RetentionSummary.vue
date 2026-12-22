<template>
  <el-row :gutter="16">
    <el-col v-for="item in metrics" :key="item.key" :xs="24" :md="8">
      <div v-loading="loading" class="retention-summary__card">
        <div class="retention-summary__label">
          <span class="retention-summary__dot" :style="{ background: RETENTION_PERIOD_COLORS[item.key] }" />
          {{ item.label }}
        </div>
        <div class="retention-summary__value">{{ formatPercent(item.value, 1) }}</div>
        <div class="retention-summary__meta">
          <!-- 环比沿用全站"涨跌"语义（上升=红、下降=绿），表达涨跌而非好坏 -->
          <span
            v-if="item.changeRatio !== null"
            class="retention-summary__change"
            :style="{ color: changeColor(item.changeRatio) }"
          >
            {{ item.changeRatio >= 0 ? '▲' : '▼' }}
            {{ (Math.abs(item.changeRatio) * 100).toFixed(1) }}pp
          </span>
          <span class="retention-summary__cohort">cohort：{{ formatDate(item.cohortDate) }}</span>
        </div>
      </div>
    </el-col>
  </el-row>
</template>
<script setup lang="ts">
import type { RetentionSummaryItem } from '@/api/modules/analytics/retention'
import { RETENTION_PERIOD_COLORS } from '@/views/analytics/constants'
import { CHANGE_COLORS } from '@/views/dashboard/constants'
import { formatDate, formatPercent } from '@/utils/format'

/**
 * 留存概览指标卡：次日 / 7 日 / 30 日留存 + 环比 + cohort 日期
 * 口径透明：卡片标注数据来自哪一批 cohort（见 definition）
 */
defineProps<{
  metrics: RetentionSummaryItem[]
  loading: boolean
}>()

/** 环比颜色：与数据总览共用同一套涨跌语义 */
function changeColor(changeRatio: number): string {
  if (Math.abs(changeRatio) < 0.0001) return CHANGE_COLORS.flat
  return changeRatio > 0 ? CHANGE_COLORS.up : CHANGE_COLORS.down
}
</script>
<style scoped lang="scss">
.retention-summary {
  &__card {
    padding: 14px 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  &__label {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  &__value {
    margin-top: 6px;
    font-size: 24px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__meta {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__change {
    font-weight: 600;
  }
}
</style>
