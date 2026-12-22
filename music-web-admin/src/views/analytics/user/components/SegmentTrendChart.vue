<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="300" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { SegmentTrendPoint, UserSegmentKey } from '@/api/modules/analytics/user'
import { USER_SEGMENT_COLORS, USER_SEGMENT_GROUPS } from '@/views/analytics/constants'
import { formatDate } from '@/utils/format'

/** 分群规模趋势折线图：纯展示组件，数据经 props 下发，不发请求、不读 store */
const props = defineProps<{
  points: SegmentTrendPoint[]
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  const points = props.points
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: 64, right: 24, top: 24, bottom: 40 },
    xAxis: {
      type: 'category',
      data: points.map((point) => formatDate(point.date).slice(5)),
      axisLabel: { hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      axisLabel: { formatter: (value: number) => formatNumberShort(value) },
    },
    series: USER_SEGMENT_GROUPS.map((key: UserSegmentKey) => ({
      type: 'line' as const,
      name: SEGMENT_NAME_LABELS[key],
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2, color: USER_SEGMENT_COLORS[key] },
      itemStyle: { color: USER_SEGMENT_COLORS[key] },
      data: points.map((point) => point.perGroup[key] ?? 0),
    })),
  }
})

/** 群体编码 -> 展示名（与 SegmentMetricsTable 列名一致） */
const SEGMENT_NAME_LABELS: Record<UserSegmentKey, string> = {
  new: '新用户',
  active: '活跃用户',
  silent: '沉默用户',
}

/** 万级缩写：12000 -> 1.2w */
function formatNumberShort(value: number): string {
  return value >= 10000 ? `${(value / 10000).toFixed(1)}w` : String(value)
}
</script>
