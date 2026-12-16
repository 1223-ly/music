<template>
  <div
    ref="containerRef"
    class="base-chart"
    :style="{ height: typeof height === 'number' ? `${height}px` : height }"
  />
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { echarts, type ECOption } from '@/plugins/echarts'
import type { EChartsType } from 'echarts/core'

/**
 * BaseChart：ECharts 通用封装（按需注册的实例来自 plugins/echarts）
 * option 深监听，变化后整体替换；容器尺寸变化时自动 resize
 */
const props = withDefaults(
  defineProps<{
    option: ECOption
    height?: number | string
    loading?: boolean
    /** 是否随容器尺寸自动缩放 */
    autoResize?: boolean
  }>(),
  {
    height: 320,
    loading: false,
    autoResize: true,
  },
)

const containerRef = ref<HTMLDivElement | null>(null)
let chart: EChartsType | null = null
let resizeObserver: ResizeObserver | null = null

function getInstance(): EChartsType | null {
  return chart
}
defineExpose({ getInstance })

onMounted(() => {
  if (!containerRef.value) return
  chart = echarts.init(containerRef.value)
  chart.setOption(props.option)

  if (props.autoResize) {
    resizeObserver = new ResizeObserver(() => chart?.resize())
    resizeObserver.observe(containerRef.value)
  }
})

watch(
  () => props.option,
  (option) => {
    // notMerge：整体替换配置，避免系列数量变化（如清空数据）时残留旧系列
    chart?.setOption(option, { notMerge: true })
  },
  { deep: true },
)

watch(
  () => props.loading,
  (loading) => {
    if (!chart) return
    if (loading) {
      chart.showLoading({ text: '加载中...', color: '#6366f1' })
    } else {
      chart.hideLoading()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  chart?.dispose()
  chart = null
})
</script>