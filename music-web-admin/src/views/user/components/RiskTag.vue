<template>
  <span v-if="risks.length === 0" class="risk-tag__empty">—</span>
  <el-tooltip v-else placement="top" effect="light">
    <template #content>
      <div class="risk-tag__detail">
        <div v-for="risk in risks" :key="risk.type" class="risk-tag__item">
          <b>{{ RISK_LABELS[risk.type] ?? risk.type }}</b>
          <span>触发 {{ risk.count }} 次</span>
          <span class="risk-tag__time">最近：{{ risk.lastTime }}</span>
          <div class="risk-tag__rule">
            {{ RISK_RULES.find((rule) => rule.type === risk.type)?.description ?? '' }}
            （阈值：{{ RISK_RULES.find((rule) => rule.type === risk.type)?.threshold ?? '' }}）
          </div>
        </div>
        <div class="risk-tag__hint">风险标记仅辅助提示，请人工核实后处理</div>
      </div>
    </template>
    <span class="risk-tag" :class="{ 'risk-tag--warn': isWarn }">
      <el-icon><Warning /></el-icon>
      {{ totalCount }}
    </span>
  </el-tooltip>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { Warning } from '@element-plus/icons-vue'
import type { UserRiskMark } from '@/types/user'
import { RISK_COUNT_WARN, RISK_LABELS, RISK_RULES } from '@/views/user/constants'

/**
 * 风险标记：图标 + 数量，hover 展示各规则的说明、触发次数与最近触发时间。
 * 风险标记仅辅助提示，处理动作需人工确认（本组件不提供处理入口）。
 */
const props = withDefaults(
  defineProps<{
    /** 表格首帧渲染时可能为 undefined，给默认值避免渲染期抛错 */
    risks?: UserRiskMark[]
  }>(),
  { risks: () => [] },
)

const totalCount = computed(() => props.risks.reduce((sum, risk) => sum + risk.count, 0))

/** 标记数超过阈值显示红色，提示人工关注 */
const isWarn = computed(() => totalCount.value >= RISK_COUNT_WARN)
</script>
<style scoped lang="scss">
.risk-tag {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  padding: 0 6px;
  font-size: 13px;
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
  border-radius: 4px;
  cursor: default;

  &--warn {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
  }

  &__empty {
    color: var(--el-text-color-placeholder);
  }

  &__detail {
    max-width: 320px;
    font-size: 12px;
    line-height: 1.7;
  }

  &__item {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    margin-bottom: 4px;
  }

  &__time {
    color: var(--el-text-color-secondary);
  }

  &__rule {
    width: 100%;
    color: var(--el-text-color-secondary);
  }

  &__hint {
    margin-top: 4px;
    color: var(--el-text-color-placeholder);
  }
}
</style>