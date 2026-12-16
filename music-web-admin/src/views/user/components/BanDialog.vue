<template>
  <DialogForm
    v-model="visible"
    title="封禁用户"
    :form="form"
    :rules="rules"
    :loading="submitting"
    width="520px"
    confirm-text="提交并确认"
    @submit="handleSubmit"
  >
    <el-form-item label="用户" prop="nickname">
      <el-input :model-value="user?.nickname" disabled />
    </el-form-item>
    <el-form-item label="封禁原因" prop="reasonCode">
      <el-select v-model="form.reasonCode" placeholder="请选择原因" style="width: 100%">
        <el-option
          v-for="item in BAN_REASONS"
          :key="item.code"
          :label="item.label"
          :value="item.code"
        />
      </el-select>
    </el-form-item>
    <el-form-item label="封禁期限" prop="durationType">
      <el-radio-group v-model="form.durationType">
        <el-radio-button v-for="item in BAN_DURATIONS" :key="item.key" :value="item.key">
          {{ item.label }}
        </el-radio-button>
      </el-radio-group>
    </el-form-item>
    <el-form-item v-if="form.durationType === 'custom'" label="到期时间" prop="endTime">
      <el-date-picker
        v-model="form.endTime"
        type="datetime"
        value-format="YYYY-MM-DD HH:mm:ss"
        placeholder="选择到期时间"
        :disabled-date="disablePast"
        style="width: 100%"
      />
    </el-form-item>
    <el-form-item label="备注" prop="remark">
      <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="选填" />
    </el-form-item>
    <div class="ban-dialog__hint">
      封禁到期后系统将自动解封并记录；操作人、时间与原因会写入操作日志。
    </div>
  </DialogForm>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import type { FormRules } from 'element-plus'
import dayjs from 'dayjs'
import { ban } from '@/api/modules/user'
import type { BanDurationType, UserListItem } from '@/types/user'
import { BAN_DURATIONS, BAN_REASONS } from '@/views/user/constants'

/**
 * 封禁弹窗：原因（字典）+ 期限（7/30/90/永久/自定义）+ 备注
 * DialogForm 负责校验，提交前二次确认；操作人/开始/到期时间由后端记录。
 */
const props = defineProps<{
  user: Pick<UserListItem, 'id' | 'nickname' | 'status'> | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const submitting = ref(false)

const form = reactive({
  reasonCode: '',
  durationType: '7d' as BanDurationType,
  endTime: '',
  remark: '',
})

const rules: FormRules = {
  reasonCode: [{ required: true, message: '请选择封禁原因', trigger: 'change' }],
  durationType: [{ required: true, message: '请选择封禁期限', trigger: 'change' }],
  endTime: [
    {
      validator: (_rule, value: string, callback) =>
        callback(
          form.durationType !== 'custom' || value
            ? undefined
            : new Error('自定义期限必须选择到期时间'),
        ),
      trigger: 'change',
    },
  ],
}

watch(visible, (open) => {
  if (open) {
    Object.assign(form, { reasonCode: '', durationType: '7d', endTime: '', remark: '' })
  }
})

/** 自定义到期时间不允许早于当前 */
function disablePast(date: Date): boolean {
  return dayjs(date).isBefore(dayjs(), 'day')
}

/** 展示用的到期描述（确认弹窗与提示共用） */
function endText(): string {
  const option = BAN_DURATIONS.find((item) => item.key === form.durationType)
  if (form.durationType === 'custom') return form.endTime || '（未选择时间）'
  if (form.durationType === 'permanent') return '永久'
  return dayjs()
    .add(option?.days ?? 0, 'day')
    .format('YYYY-MM-DD HH:mm:ss')
}

async function handleSubmit(): Promise<void> {
  if (!props.user) return
  await ElMessageBox.confirm(
    `确定封禁用户「${props.user.nickname}」至 ${endText()} 吗？封禁期间该用户将无法登录和使用。`,
    '封禁确认',
    { type: 'warning', confirmButtonText: '确定封禁', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    await ban({
      id: props.user.id,
      reasonCode: form.reasonCode,
      durationType: form.durationType,
      // 自定义期限传具体时间，固定期限由后端按天数推算
      endTime:
        form.durationType === 'custom' ? dayjs(form.endTime).format('YYYY-MM-DD HH:mm:ss') : null,
      remark: form.remark,
    })
    ElMessage.success('已封禁，操作已记录')
    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.ban-dialog__hint {
  margin: 0 0 8px 12px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
</style>