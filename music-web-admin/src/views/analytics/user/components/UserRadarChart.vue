<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="300" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import { USER_RADAR_DIMS } from '@/views/analytics/constants'

/**
 * 用户活跃程度雷达图：画像（单群体）与分群对比（多群体并列）共用
 * 纯展示组件，数据经 props 下发，不发请求、不读 store；
 * series.values 的顺序必须与 USER_RADAR_DIMS 一致（指数 0~100，全体均值 = 50）
 */
const props = defineProps<{
  /** 多系列并列：每个系列的 values 与 USER_RADAR_DIMS 一一对应 */
  series: Array<{ name: string; values: number[] }>
  /** 系列配色，缺省使用 ECharts 默认色板（顺序与 series 对应） */
  colors?: string[]
  loading: boolean
}>()

const option = computed<ECOption>(() => {
  return {
    legend: { bottom: 0 },
    tooltip: { trigger: 'item' },
    radar: {
      indicator: USER_RADAR_DIMS.map((dim) => ({ name: dim.label, max: 100 })),
      radius: '62%',
      center: ['50%', '46%'],
      splitNumber: 4,
      axisName: { color: 'var(--el-text-color-secondary)', fontSize: 11 },
    },
    series: [
      {
        type: 'radar',
        // 群体间的量级差异靠形状对比，面积填充用低透明度避免互相遮挡
        data: props.series.map((item, index) => ({
          name: item.name,
          value: item.values,
          areaStyle: { opacity: 0.12 },
          lineStyle: { width: 2 },
          itemStyle: props.colors?.[index] ? { color: props.colors[index] } : undefined,
        })),
      },
    ],
  }
})
</script>
