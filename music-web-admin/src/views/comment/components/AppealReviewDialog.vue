<template>
  <el-dialog
    v-model="visible"
    :title="`申诉复核 - #${appeal?.id ?? ''}`"
    width="620px"
    :close-on-click-modal="false"
  >
    <div v-if="appeal" class="review">
      <!-- 申诉信息 -->
      <el-descriptions :column="2" border size="small" class="review__info">
        <el-descriptions-item label="申诉人">{{ appeal.userNickname }}</el-descriptions-item>
        <el-descriptions-item label="申诉时间">
          {{ formatDateTime(appeal.appealTime) }}
        </el-descriptions-item>
        <el-descriptions-item label="申诉评论" :span="2">
          {{ appeal.commentExcerpt }}（评论 #{{ appeal.commentId }}）
        </el-descriptions-item>
        <el-descriptions-item label="原处理结果" :span="2">
          {{ appeal.originalResult }}
        </el-descriptions-item>
        <el-descriptions-item label="申诉原因" :span="2">
          {{ appeal.reason }}
        </el-descriptions-item>
      </el-descriptions>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="复核方式" prop="result">
          <el-radio-group v-model="form.result">
            <el-radio-button
              v-for="option in REVIEW_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <div class="review__tip">
            {{ REVIEW_OPTIONS.find((option) => option.value === form.result)?.tip }}
          </div>
        </el-form-item>
        <el-form-item label="复核意见" prop="comment">
          <el-input
            v-model.trim="form.comment"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="请填写复核意见（必填），将通知申诉人并记入留痕"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确认复核</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { reviewAppeal } from '@/api/comment'
import type { AppealRecord } from '@/views/comment/types'
import { errorText } from '@/views/comment/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 申诉复核弹窗：展示申诉人 / 申诉原因 / 原处理结果；复核方式
 * （维持 / 恢复评论 / 撤销处罚）+ 复核意见（必填）。
 * 业务规则："恢复评论"是删除不可恢复规则的唯一管理端救济通道；
 * "撤销处罚"将该用户生效中的限制评论 / 提交封禁全部置为已撤销。
 */
const props = defineProps<{
  appeal: AppealRecord | null
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 复核成功（父组件刷新列表 / 详情 / 队列数量） */
  success: []
}>()

const formRef = ref<{ validate: () => Promise<void>; clearValidate: () => void } | null>(null)
const form = ref({
  result: 'maintain' as 'maintain' | 'restore' | 'revoke',
  comment: '',
})

const rules = {
  result: [{ required: true, message: '请选择复核方式', trigger: 'change' }],
  comment: [{ required: true, message: '复核意见必填', trigger: 'blur' }],
}

/** 复核方式与联动说明 */
const REVIEW_OPTIONS: Array<{
  value: 'maintain' | 'restore' | 'revoke'
  label: string
  tip: string
}> = [
  { value: 'maintain', label: '维持原处理', tip: '评论保持当前状态，仅记录复核结论' },
  { value: 'restore', label: '恢复评论', tip: '误判救济：评论恢复为正常状态（含已删除评论的例外恢复）' },
  { value: 'revoke', label: '撤销处罚', tip: '该用户生效中的限制评论 / 提交封禁全部撤销，评论状态不变' },
]

watch(visible, (open) => {
  if (open) {
    form.value = { result: 'maintain', comment: '' }
    formRef.value?.clearValidate()
  }
})

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  if (!props.appeal) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  // 复核为敏感操作（可能推翻原处理结论）：二次确认
  const actionLabel =
    REVIEW_OPTIONS.find((option) => option.value === form.value.result)?.label ?? ''
  try {
    await ElMessageBox.confirm(
      `确定对申诉 #${props.appeal.id} 执行「${actionLabel}」吗？复核结论将通知申诉人并记入留痕。`,
      '复核二次确认',
      { type: 'warning', confirmButtonText: '确定复核', cancelButtonText: '再想想' },
    )
  } catch {
    return
  }
  submitting.value = true
  try {
    await reviewAppeal({
      id: props.appeal.id,
      result: form.value.result,
      comment: form.value.comment,
    })
    ElMessage.success('申诉已复核，结论已记录')
    visible.value = false
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.review {
  &__info {
    margin-bottom: 16px;
  }

  &__tip {
    width: 100%;
    padding: 8px 10px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border-radius: 4px;
  }
}
</style>