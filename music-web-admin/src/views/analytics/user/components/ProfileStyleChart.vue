<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="280" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { UserNamedValue } from '@/api/modules/analytics/user'
import { formatNumber, formatPercent } from '@/utils/format'

/** 常听风格分布环形图：纯展示组件，数据经 props 下发，不发请求、不读 store */
const props = defineProps<{
  items: UserNamedValue[]
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  return {
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { name: string; value: number; percent: number }
        return `${p.name}<br/>用户数：${formatNumber(p.value)}（${p.percent}%）`
      },
    },
    legend: { bottom: 0, type: 'scroll' },
    series: [
      {
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        itemStyle: { borderRadius: 4, borderWidth: 1, borderColor: '#fff' },
        label: {
          formatter: (params: unknown) => {
            const p = params as { name: string; percent: number }
            return `${p.name} ${formatPercent(p.percent / 100, 1)}`
          },
        },
        data: props.items.map((item) => ({ name: item.name, value: item.value })),
      },
    ],
  }
})
</script>
