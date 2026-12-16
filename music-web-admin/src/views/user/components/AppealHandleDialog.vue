<template>
  <DialogForm
    v-model="visible"
    title="处理申诉"
    :form="form"
    :rules="rules"
    :loading="submitting"
    width="520px"
    label-width="80px"
    confirm-text="提交处理结果"
    @submit="handleSubmit"
  >
    <el-form-item label="申诉用户">
      <el-input :model-value="appeal?.userNickname" disabled />
    </el-form-item>
    <el-form-item label="申诉内容">
      <el-input :model-value="appeal?.content" type="textarea" :rows="2" disabled />
    </el-form-item>
    <el-form-item label="处理结果" prop="result">
      <el-radio-group v-model="form.result">
        <el-radio value="approved">通过</el-radio>
        <el-radio value="rejected">驳回</el-radio>
      </el-radio-group>
    </el-form-item>
    <el-form-item label="处理说明" prop="comment">
      <el-input
        v-model="form.comment"
        type="textarea"
        :rows="3"
        placeholder="必填，将记入操作日志"
      />
    </el-form-item>
    <el-form-item v-if="isApproved" label="联动解封">
      <el-checkbox v-model="form.unban">同时解封该用户的生效封禁</el-checkbox>
      <div class="appeal-dialog__hint">仅当用户当前处于封禁中时生效；解封会写入操作日志。</div>
    </el-form-item>
  </DialogForm>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { handleAppeal } from '@/api/modules/user'
import type { Appeal } from '@/types/user'

/**
 * 申诉处理弹窗：选择处理结果（通过/驳回）+ 处理说明必填；
 * 通过时可勾选"联动解封"（仅对封禁中的用户生效，勾选后需二次确认）。
 */
const props = defineProps<{
  appeal: Appeal | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const submitting = ref(false)

const form = reactive({
  result: 'approved' as 'approved' | 'rejected',
  comment: '',
  unban: false,
})

const rules: FormRules = {
  comment: [{ required: true, message: '请填写处理说明', trigger: 'blur' }],
}

watch(visible, (open) => {
  if (open) Object.assign(form, { result: 'approved', comment: '', unban: false })
})

const isApproved = computed(() => form.result === 'approved')

async function handleSubmit(): Promise<void> {
  if (!props.appeal) return
  if (form.unban) {
    await ElMessageBox.confirm('将通过该申诉并联动解封关联用户，确定继续吗？', '联动解封确认', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
  }
  submitting.value = true
  try {
    await handleAppeal({
      id: props.appeal.id,
      result: form.result,
      comment: form.comment,
      unban: form.unban,
    })
    ElMessage.success('申诉已处理，操作已记录')
    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.appeal-dialog__hint {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
</style>