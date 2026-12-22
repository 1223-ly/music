<template>
  <el-table v-loading="loading" :data="cohorts" size="default" :max-height="420">
    <el-table-column label="cohort 日（新增日期）" prop="date" min-width="150" fixed>
      <template #default="{ row }">
        <span>{{ formatDate(row.date).slice(5) }}</span>
        <span class="retention-matrix__size">{{ formatNumber(row.newSize) }} 人</span>
      </template>
    </el-table-column>
    <el-table-column
      v-for="period in RETENTION_PERIODS"
      :key="period.key"
      :label="period.label"
      :prop="period.key"
      min-width="110"
      align="center"
    >
      <template #default="{ row }">
        <!-- 未成熟 cohort：显示「—」而非 0，避免误读 -->
        <el-tooltip
          v-if="row.retention[period.key] === null"
          :content="`数据未成熟：需等待 ${period.days} 天后（T+1 产出）`"
          placement="top"
        >
          <span class="retention-matrix__na">—</span>
        </el-tooltip>
        <span v-else class="retention-matrix__cell" :style="{ background: cellColor(row.retention[period.key]) }">
          {{ formatPercent(row.retention[period.key], 1) }}
        </span>
      </template>
    </el-table-column>
  </el-table>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { RetentionCohort } from '@/api/modules/analytics/retention'
import { RETENTION_PERIODS } from '@/views/analytics/constants'
import { formatDate, formatNumber, formatPercent } from '@/utils/format'

/**
 * 留存矩阵热力表：行 = cohort 日（含分母"新增人数"），列 = D1/D7/D30
 * 单元格按留存率深浅着色；未成熟显示「—」+ tooltip 说明（口径：不显示 0）
 */
const props = defineProps<{
  cohorts: RetentionCohort[]
  loading: boolean
}>()

/** 色阶两端：低留存浅色 -> 高留存深色 */
const COLOR_LOW = { r: 238, g: 242, b: 255 }
const COLOR_HIGH = { r: 79, g: 70, b: 229 }

/** 留存率 -> 背景色：按 0 ~ 40% 线性插值（超出按满色处理） */
function cellColor(rate: number): string {
  const t = Math.max(0, Math.min(1, rate / 0.4))
  const mix = (low: number, high: number) => Math.round(low + (high - low) * t)
  const r = mix(COLOR_LOW.r, COLOR_HIGH.r)
  const g = mix(COLOR_LOW.g, COLOR_HIGH.g)
  const b = mix(COLOR_LOW.b, COLOR_HIGH.b)
  return `rgb(${r}, ${g}, ${b})`
}

const cohorts = computed(() => props.cohorts)
</script>
<style scoped lang="scss">
.retention-matrix {
  &__size {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__na {
    font-style: italic;
    color: var(--el-text-color-placeholder);
  }

  &__cell {
    display: inline-block;
    min-width: 64px;
    padding: 4px 8px;
    border-radius: 4px;
    font-weight: 600;
    color: #312e81;
  }
}
</style>
