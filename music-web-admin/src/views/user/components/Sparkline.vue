<template>
  <svg
    class="sparkline"
    :viewBox="`0 0 ${width} ${height}`"
    :style="{ width: `${width}px`, height: `${height}px` }"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <polyline
      :points="points"
      fill="none"
      :stroke="color"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
<script setup lang="ts">
import { computed } from 'vue'

/**
 * 迷你趋势线：纯 SVG polyline（不挂 ECharts 实例，多卡片场景开销低）
 */
const props = withDefaults(
  defineProps<{
    values: number[]
    color?: string
    width?: number
    height?: number
  }>(),
  { color: 'var(--el-color-primary)', width: 100, height: 32 },
)

const VIEW_PADDING = 2

const points = computed<string>(() => {
  const values = props.values
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1 // 全相等时固定中线，避免除以 0
  const { width, height } = props
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width
      const y = height - VIEW_PADDING - ((value - min) / span) * (height - VIEW_PADDING * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
})
</script>
<style scoped lang="scss">
.sparkline {
  display: block;
}
</style>