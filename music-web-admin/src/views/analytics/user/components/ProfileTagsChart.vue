<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="280" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { UserNamedValue } from '@/api/modules/analytics/user'
import { formatNumber } from '@/utils/format'

/** 兴趣标签 Top10 横向柱状图：纯展示组件，数据经 props 下发，不发请求、不读 store */
const props = defineProps<{
  items: UserNamedValue[]
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  const items = props.items
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value: unknown) => formatNumber(Number(value)),
    },
    grid: { left: 90, right: 40, top: 8, bottom: 24 },
    xAxis: {
      type: 'value',
      axisLabel: { formatter: (value: number) => formatNumber(value) },
    },
    // 倒序渲染：数组首位（关联度最高）显示在顶部
    yAxis: {
      type: 'category',
      data: [...items].reverse().map((item) => item.name),
      axisLabel: { width: 72, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 12,
        itemStyle: { color: '#8b5cf6', borderRadius: [0, 4, 4, 0] },
        data: [...items].reverse().map((item) => item.value),
      },
    ],
  }
})
</script>
