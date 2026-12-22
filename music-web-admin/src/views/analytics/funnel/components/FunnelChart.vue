<template>
  <!-- BaseChart 负责 ECharts 初始化/销毁与 ResizeObserver 自动 resize，本组件只产出 option -->
  <BaseChart :option="option" :height="360" :loading="loading" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { ECOption } from '@/plugins/echarts'
import type { FunnelOverviewData, FunnelStep } from '@/api/modules/analytics/funnel'
import { FUNNEL_STEP_COLORS } from '@/views/analytics/constants'
import { formatNumber, formatPercent } from '@/utils/format'

/**
 * 转化漏斗图：纯展示组件，数据经 props 下发，不发请求、不读 store
 * 环节按 曝光 → 收藏 自上而下排列，label 展示绝对量与累计转化率
 */
const props = defineProps<{
  data: FunnelOverviewData | null
  loading: boolean
}>()

/** ECharts 漏斗 data 项 */
interface FunnelDataItem {
  name: string
  value: number
  itemStyle: { color: string }
  /** 自定义字段：tooltip 渲染使用 */
  stepRatio: number
  overallRatio: number
  lostUsers: number | null
}

const option = computed<ECOption>(() => {
  const steps: FunnelStep[] = props.data?.steps ?? []
  const items: FunnelDataItem[] = steps.map((step) => ({
    name: step.name,
    value: step.users,
    itemStyle: { color: FUNNEL_STEP_COLORS[step.key] },
    stepRatio: step.stepRatio,
    overallRatio: step.overallRatio,
    lostUsers: step.lostUsers,
  }))

  // ECharts 回调的 params 是联合类型，这里统一收窄为漏斗数据项后取值
  const asFunnelParams = (params: unknown): { name: string; data: FunnelDataItem } =>
    params as { name: string; data: FunnelDataItem }

  return {
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => {
        const item = asFunnelParams(params).data
        const lines = [`用户数：${formatNumber(item.value)}`]
        if (item.lostUsers !== null) {
          lines.push(`环节转化率：${formatPercent(item.stepRatio, 1)}`)
          lines.push(`较上环节流失：${formatNumber(item.lostUsers)}`)
        }
        lines.push(`累计转化率（相对曝光）：${formatPercent(item.overallRatio, 1)}`)
        return `${asFunnelParams(params).name}<br/>${lines.join('<br/>')}`
      },
    },
    legend: { bottom: 0, icon: 'rect', itemHeight: 10 },
    series: [
      {
        type: 'funnel',
        // 固定 曝光 → 收藏 的展示顺序，不按数值重排
        sort: 'none',
        left: '8%',
        right: '8%',
        top: 8,
        bottom: 40,
        minSize: '12%',
        gap: 4,
        label: {
          show: true,
          position: 'inside',
          formatter: (params: unknown) => {
            const funnel = asFunnelParams(params)
            return `${funnel.name}\n${formatNumber(funnel.data.value)}（${formatPercent(funnel.data.overallRatio, 1)}）`
          },
          fontSize: 12,
          color: '#fff',
        },
        emphasis: { label: { fontSize: 13 } },
        data: items,
      },
    ],
  }
})
</script>
