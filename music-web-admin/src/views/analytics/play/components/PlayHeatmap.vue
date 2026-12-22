<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="320" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { PlayHeatmapData } from '@/api/modules/analytics/play'
import { formatNumber } from '@/utils/format'

/**
 * 时段热力图：纯展示组件，数据经 props 下发，不发请求、不读 store
 * Y 轴为周一~周日、X 轴为 0~23 时，颜色深浅表示播放量
 */
const props = defineProps<{
  data: PlayHeatmapData | null
  loading: boolean
}>()

/** 行标签：weekday 1~7 -> 周一~周日 */
const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

const option = computed<ECOption>(() => {
  const cells = props.data?.cells ?? []
  return {
    tooltip: {
      position: 'top',
      formatter: (params: unknown) => {
        const p = params as { value: [number, number, number] }
        const [hour, weekday, value] = p.value
        return `${WEEKDAY_LABELS[weekday - 1] ?? ''} ${String(hour).padStart(2, '0')}:00<br/>播放量：${formatNumber(value)}`
      },
    },
    grid: { left: 56, right: 16, top: 8, bottom: 56 },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}`),
      splitArea: { show: true },
      axisLabel: { hideOverlap: true },
    },
    yAxis: { type: 'category', data: [...WEEKDAY_LABELS], splitArea: { show: true } },
    visualMap: {
      min: 0,
      max: Math.max(1, ...cells.map((cell) => cell.value)),
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      inRange: { color: ['#eef2ff', '#c7d2fe', '#818cf8', '#4f46e5'] },
    },
    series: [
      {
        type: 'heatmap',
        data: cells.map((cell) => [cell.hour, cell.weekday, cell.value]),
        label: { show: false },
        itemStyle: { borderWidth: 1, borderColor: '#fff' },
      },
    ],
  }
})
</script>
