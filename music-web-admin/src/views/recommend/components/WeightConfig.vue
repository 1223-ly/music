<template>
  <div class="weight-config">
    <div v-for="def in WEIGHT_FEATURE_DEFS" :key="def.key" class="weight-config__row">
      <span class="weight-config__label">{{ def.label }}</span>
      <el-slider
        v-model="values[def.key]"
        :min="0"
        :max="100"
        :disabled="disabled"
        class="weight-config__slider"
        @input="handleChange"
      />
      <el-input-number
        v-model="values[def.key]"
        :min="0"
        :max="100"
        :disabled="disabled"
        class="weight-config__number"
        @change="handleChange"
      />
      <span class="weight-config__ratio">{{ ratioText(def.key) }}</span>
    </div>

    <div class="weight-config__summary">
      权重总和：<b :class="{ 'weight-config__total--over': total > WEIGHT_TOTAL_LIMIT }">{{
        total
      }}</b>
      / {{ WEIGHT_TOTAL_LIMIT }}
      <span class="weight-config__hint">（全部为 0 或总和超过上限时禁止保存/发布）</span>
    </div>

    <el-alert
      v-if="invalid"
      type="error"
      :closable="false"
      :title="invalidReason"
      class="weight-config__alert"
    />
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { WEIGHT_FEATURE_DEFS, WEIGHT_TOTAL_LIMIT } from '@/views/recommend/constants'
import type { WeightConfig } from '@/views/recommend/types'

/**
 * 权重配置编辑器（v-model:weight 语义）：
 * - 每个特征一行：滑杆 + 数字输入双向同步（同一数据源）
 * - 底部实时展示权重总和与各项占比（总和为 0 时占比显示 -）
 * - 校验：全部为 0 或总和超过 WEIGHT_TOTAL_LIMIT 视为异常，
 *   异常时展示 el-alert 并 emit('valid-change', false) 供父组件禁用提交
 */
defineOptions({ name: 'WeightConfig' })

const props = defineProps<{
  /** 权重配置数据（v-model:weight） */
  weight: WeightConfig
  /** 只读模式（详情查看时禁用编辑） */
  disabled?: boolean
}>()

const emit = defineEmits<{
  'update:weight': [WeightConfig]
  'valid-change': [valid: boolean]
}>()

/** 本地编辑态：key 为特征标识，value 为 0~100 的权重 */
const values = reactive<Record<string, number>>({})

/** 从 props 回读（初始回显 / 外部整体重置时同步本地编辑态） */
function readFromProps(): void {
  for (const def of WEIGHT_FEATURE_DEFS) {
    const item = props.weight?.items?.find((entry) => entry.key === def.key)
    values[def.key] = typeof item?.weight === 'number' ? item.weight : 0
  }
}

watch(() => props.weight, readFromProps, { immediate: true, deep: true })

/** slider / 数字输入任一变化后，把本地编辑态整包回传（不直接改 props） */
function handleChange(): void {
  emit('update:weight', {
    items: WEIGHT_FEATURE_DEFS.map((def) => ({
      key: def.key,
      label: def.label,
      weight: values[def.key] ?? 0,
    })),
  })
}

const total = computed(() =>
  WEIGHT_FEATURE_DEFS.reduce((sum, def) => sum + (values[def.key] ?? 0), 0),
)

const allZero = computed(() => WEIGHT_FEATURE_DEFS.every((def) => (values[def.key] ?? 0) === 0))

/** 异常条件：全部为 0（无有效特征）或总和超过上限 */
const invalid = computed(() => allZero.value || total.value > WEIGHT_TOTAL_LIMIT)

const invalidReason = computed(() =>
  allZero.value
    ? '所有特征权重均为 0，无有效打分特征，请至少为一项特征配置权重'
    : `权重总和 ${total.value} 超过上限 ${WEIGHT_TOTAL_LIMIT}，请调整各项权重后重试`,
)

/** 单项占比文案：总和为 0 时显示 -（避免除零） */
function ratioText(key: string): string {
  const weight = values[key] ?? 0
  if (total.value <= 0) return '-'
  return `${((weight / total.value) * 100).toFixed(1)}%`
}

watch(
  invalid,
  (value) => {
    emit('valid-change', !value)
  },
  { immediate: true },
)

defineExpose({ total, invalid })
</script>
<style scoped lang="scss">
.weight-config {
  width: 100%;

  &__row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0;
  }

  &__label {
    flex: 0 0 72px;
    font-size: 13px;
    color: var(--el-text-color-regular);
    text-align: right;
  }

  &__slider {
    flex: 1;
  }

  &__number {
    flex: 0 0 120px;
  }

  &__ratio {
    flex: 0 0 52px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-align: right;
  }

  &__summary {
    margin-top: 8px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  &__total--over {
    color: var(--el-color-danger);
  }

  &__hint {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__alert {
    margin-top: 8px;
  }
}
</style>
