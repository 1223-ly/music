<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    :width="width"
    :close-on-click-modal="closeOnClickModal && !loading"
    @update:model-value="handleVisibleChange"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      :label-width="labelWidth"
      :disabled="disabled"
      @submit.prevent
    >
      <slot />
    </el-form>

    <template #footer>
      <slot name="footer">
        <el-button :disabled="loading" @click="handleCancel">取消</el-button>
        <el-button
          v-if="showConfirm"
          type="primary"
          :loading="loading"
          :disabled="disabled"
          @click="handleConfirm"
        >
          {{ confirmText }}
        </el-button>
      </slot>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'

/**
 * DialogForm：编辑弹窗（el-dialog + el-form 校验 + 提交按钮状态）
 *
 * - 默认插槽里放 el-form-item（prop/rules 写在 form-item 上）；
 * - 点击确定：先校验，通过后 emit('submit')，提交期间由父组件把 loading 置为 true；
 * - 提交成功后父组件将 v-model 置为 false 关闭弹窗；loading 期间不允许关闭。
 */
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    title: string
    /** 表单数据对象，供 el-form 校验上下文使用 */
    form: object
    rules?: FormRules
    width?: string | number
    labelWidth?: string
    loading?: boolean
    /** 详情态：禁用提交按钮 */
    disabled?: boolean
    confirmText?: string
    showConfirm?: boolean
    closeOnClickModal?: boolean
  }>(),
  {
    rules: undefined,
    width: '560px',
    labelWidth: '90px',
    loading: false,
    disabled: false,
    confirmText: '确定',
    showConfirm: true,
    closeOnClickModal: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** 校验通过后触发 */
  submit: []
}>()

const formRef = ref<FormInstance | null>(null)

/** 打开时清空上一次的校验状态 */
watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      void nextTick(() => formRef.value?.clearValidate())
    }
  },
)

/** loading 期间拦截关闭（点遮罩 / 按 ESC / 点右上角叉） */
function handleVisibleChange(value: boolean) {
  if (!value && props.loading) return
  emit('update:modelValue', value)
}

function handleCancel() {
  if (props.loading) return
  emit('update:modelValue', false)
}

async function handleConfirm(): Promise<void> {
  if (!formRef.value) {
    emit('submit')
    return
  }
  try {
    await formRef.value.validate()
    emit('submit')
  } catch {
    // 校验不通过：错误提示已由表单展示
  }
}

defineExpose({
  /** 手动触发校验 */
  validate: () => formRef.value?.validate(),
  clearValidate: (props?: string | string[]) => formRef.value?.clearValidate(props),
})
</script>