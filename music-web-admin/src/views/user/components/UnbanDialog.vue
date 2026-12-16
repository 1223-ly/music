<template>
  <DialogForm
    v-model="visible"
    title="解封用户"
    :form="form"
    :rules="rules"
    :loading="submitting"
    width="480px"
    confirm-text="提交并确认"
    @submit="handleSubmit"
  >
    <el-form-item label="用户">
      <el-input :model-value="user?.nickname" disabled />
    </el-form-item>
    <el-form-item label="解封原因" prop="reason">
      <el-input
        v-model="form.reason"
        type="textarea"
        :rows="2"
        placeholder="必填，将记入操作日志"
      />
    </el-form-item>
  </DialogForm>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import type { FormRules } from 'element-plus'
import { unban } from '@/api/modules/user'
import type { UserListItem } from '@/types/user'

/**
 * 解封弹窗：解封原因必填，二次确认；操作人与时间由后端记录。
 */
const props = defineProps<{
  user: Pick<UserListItem, 'id' | 'nickname' | 'status'> | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const submitting = ref(false)

const form = reactive({ reason: '' })

const rules: FormRules = {
  reason: [{ required: true, message: '请填写解封原因', trigger: 'blur' }],
}

watch(visible, (open) => {
  if (open) form.reason = ''
})

async function handleSubmit(): Promise<void> {
  if (!props.user) return
  await ElMessageBox.confirm(
    `确定解封用户「${props.user.nickname}」吗？解封后该用户可正常登录使用。`,
    '解封确认',
    { type: 'warning', confirmButtonText: '确定解封', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    await unban({ id: props.user.id, reason: form.reason })
    ElMessage.success('已解封，操作已记录')
    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>