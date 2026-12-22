<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="360" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { PlayTrendData } from '@/api/modules/analytics/play'
import { formatNumber } from '@/utils/format'

/**
 * 播放趋势图：纯展示组件，数据经 props 下发，不发请求、不读 store
 * 双 Y 轴：左轴播放量（柱）、右轴活跃用户（线），量级差异大避免互相压缩
 */
const props = defineProps<{
  data: PlayTrendData | null
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  const points = props.data?.points ?? []
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value: unknown) => formatNumber(Number(value)),
    },
    legend: { bottom: 0 },
    grid: { left: 64, right: 64, top: 24, bottom: 40 },
    xAxis: {
      type: 'category',
      data: points.map((point) => point.label),
      axisLabel: { hideOverlap: true },
    },
    yAxis: [
      {
        type: 'value',
        name: '播放量',
        axisLabel: { formatter: (value: number) => formatNumber(value) },
        splitLine: { show: true },
      },
      {
        type: 'value',
        name: '活跃用户',
        axisLabel: { formatter: (value: number) => formatNumber(value) },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '播放量',
        type: 'bar',
        yAxisIndex: 0,
        barMaxWidth: 18,
        itemStyle: { color: '#6366f1' },
        data: points.map((point) => point.playCount),
      },
      {
        name: '活跃用户',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        itemStyle: { color: '#f59e0b' },
        data: points.map((point) => point.activeUsers),
      },
    ],
  }
})
</script>
