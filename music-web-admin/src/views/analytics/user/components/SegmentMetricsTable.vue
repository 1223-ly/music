<template>
  <el-table v-loading="loading" :data="rows" size="default">
    <el-table-column label="指标" prop="metric" min-width="130" fixed />
    <el-table-column
      v-for="group in groups"
      :key="group.key"
      :label="group.name"
      :prop="group.key"
      min-width="110"
      align="right"
    >
      <template #default="{ row }">{{ row[group.key] }}</template>
    </el-table-column>
  </el-table>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { UserSegmentKey, UserSegmentMetrics } from '@/api/modules/analytics/user'
import { formatNumber, formatPercent } from '@/utils/format'

/**
 * 分群指标对比表：行 = 指标，列 = 群体（新用户 / 活跃用户 / 沉默用户）
 * 数值口径与雷达指数互补：表格给出精确业务值，雷达给出归一化形态对比
 */
const props = defineProps<{
  groups: UserSegmentMetrics[]
  loading: boolean
}>()

/** 表格行结构：指标名 + 每个群体一个动态列（key 为群体编码） */
type MetricRow = { metric: string } & Record<UserSegmentKey, string>

const rows = computed<MetricRow[]>(() => {
  const byKey = (metric: string, pick: (group: UserSegmentMetrics) => string): MetricRow => {
    const row = { metric } as MetricRow
    props.groups.forEach((group) => {
      row[group.key] = pick(group)
    })
    return row
  }

  return [
    byKey('群体规模（人）', (group) => formatNumber(group.size)),
    byKey('人均日播放次数', (group) => group.playPerUser.toFixed(1)),
    byKey('人均日播放时长（分钟）', (group) => group.avgDuration.toFixed(1)),
    byKey('收藏率', (group) => formatPercent(group.collectRate, 1)),
    byKey('7 日留存率', (group) => formatPercent(group.retentionD7, 1)),
  ]
})
</script>
