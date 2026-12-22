<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="320" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { RetentionCurveData } from '@/api/modules/analytics/retention'
import { RETENTION_PERIOD_COLORS } from '@/views/analytics/constants'
import { formatPercent } from '@/utils/format'

/**
 * 留存曲线：各周期留存率随 cohort 日期的变化
 * 未成熟 cohort 的 rate 为 null，connectNulls=false 使曲线在断点处断开（不臆造数据）
 */
const props = defineProps<{
  data: RetentionCurveData | null
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  const series = props.data?.series ?? []
  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: unknown) => (value === null || value === undefined ? '—' : formatPercent(Number(value), 1)),
    },
    legend: { bottom: 0 },
    grid: { left: 56, right: 24, top: 24, bottom: 40 },
    xAxis: {
      type: 'category',
      data: series[0]?.points.map((point) => point.date.slice(5)) ?? [],
      axisLabel: { hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      axisLabel: { formatter: (value: number) => `${(value * 100).toFixed(0)}%` },
    },
    series: series.map((item) => ({
      type: 'line' as const,
      name: item.label,
      smooth: true,
      // 断点不连线：未成熟 cohort 不做插值，避免误读为真实留存
      connectNulls: false,
      showSymbol: true,
      symbolSize: 4,
      lineStyle: { width: 2, color: RETENTION_PERIOD_COLORS[item.key] },
      itemStyle: { color: RETENTION_PERIOD_COLORS[item.key] },
      data: item.points.map((point) => point.rate),
    })),
  }
})
</script>
