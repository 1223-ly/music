<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="260" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { QualityTrendData } from '@/api/modules/analytics/quality'
import { formatDate } from '@/utils/format'

/**
 * 健康分趋势折线：纯展示组件，数据经 props 下发，不发请求、不读 store
 * 标线 90 分（不健康阈值）与 95 分（关注阈值）
 */
const props = defineProps<{
  data: QualityTrendData | null
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  const points = props.data?.points ?? []
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 48, right: 24, top: 24, bottom: 32 },
    xAxis: {
      type: 'category',
      data: points.map((point) => formatDate(point.date).slice(5)),
      axisLabel: { hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      min: (value: { min: number }) => Math.floor(Math.min(value.min, 88) - 2),
      max: 100,
      axisLabel: { formatter: (value: number) => value.toFixed(0) },
    },
    series: [
      {
        name: '健康分',
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2, color: '#10b981' },
        areaStyle: { opacity: 0.08, color: '#10b981' },
        data: points.map((point) => point.healthScore),
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { type: 'dashed' },
          data: [
            { yAxis: 90, label: { formatter: '不健康阈值 90', fontSize: 10 }, lineStyle: { color: '#ef4444' } },
            { yAxis: 95, label: { formatter: '关注阈值 95', fontSize: 10 }, lineStyle: { color: '#f59e0b' } },
          ],
        },
      },
    ],
  }
})
</script>
