<template>
  <el-table v-loading="loading" :data="steps" size="default">
    <el-table-column label="环节" prop="name" min-width="110" />
    <el-table-column label="用户数" prop="users" min-width="110" align="right" sortable>
      <template #default="{ row }">{{ formatNumber(row.users) }}</template>
    </el-table-column>
    <el-table-column label="环节转化率" prop="stepRatio" min-width="170" sortable>
      <template #default="{ row }">
        <!-- 首环节没有"上一环节"，转化率不适用 -->
        <template v-if="row.lostUsers !== null">
          <el-progress
            :percentage="row.stepRatio * 100"
            :stroke-width="8"
            :show-text="false"
            :color="PROGRESS_COLOR"
            class="step-table__progress"
          />
          <span class="step-table__ratio">{{ formatPercent(row.stepRatio, 1) }}</span>
        </template>
        <span v-else class="step-table__na">—</span>
      </template>
    </el-table-column>
    <el-table-column label="累计转化率" prop="overallRatio" min-width="100" align="right" sortable>
      <template #default="{ row }">{{ formatPercent(row.overallRatio, 1) }}</template>
    </el-table-column>
    <el-table-column label="较上环节流失" prop="lostUsers" min-width="110" align="right" sortable>
      <template #default="{ row }">
        <span v-if="row.lostUsers !== null" :class="{ 'step-table__lost': row.lostRatio > LOST_WARN_RATIO }">
          {{ formatNumber(row.lostUsers) }}
        </span>
        <span v-else class="step-table__na">—</span>
      </template>
    </el-table-column>
  </el-table>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { FunnelStep } from '@/api/modules/analytics/funnel'
import { formatNumber, formatPercent } from '@/utils/format'

/**
 * 漏斗环节明细表：环节用户数 / 环节转化率 / 累计转化率 / 流失
 * 数据行数固定为五个环节，分页无意义，排序仅在当前数据内进行
 */
const props = defineProps<{
  steps: FunnelStep[]
  loading: boolean
}>()

/** 流失进度条统一色（语义：流失是关注信号，用主题色而非红绿涨跌色） */
const PROGRESS_COLOR = '#6366f1'

/** 流失比例超过该阈值时红色高亮流失数（80%） */
const LOST_WARN_RATIO = 0.8

/** 为每行补充 lostRatio（流失数 / 上环节人数）用于高亮判断 */
const steps = computed(() =>
  props.steps.map((step, index) => {
    const prev = props.steps[index - 1]
    const lostRatio = prev && prev.users > 0 ? (step.lostUsers ?? 0) / prev.users : 0
    return { ...step, lostRatio }
  }),
)
</script>
<style scoped lang="scss">
.step-table {
  &__progress {
    display: inline-flex;
    width: 100px;
    margin-right: 8px;
    vertical-align: middle;
  }

  &__ratio {
    vertical-align: middle;
  }

  &__na {
    color: var(--el-text-color-placeholder);
  }

  &__lost {
    color: var(--el-color-danger);
    font-weight: 600;
  }
}
</style>
