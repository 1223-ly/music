<template>
  <el-dialog
    v-model="visible"
    title="处理举报"
    width="600px"
    :close-on-click-modal="false"
  >
    <div v-if="report" class="report">
      <!-- 举报信息 -->
      <el-descriptions :column="2" border size="small" class="report__info">
        <el-descriptions-item label="举报歌单" :span="2">
          {{ report.playlistName }}（ID：{{ report.playlistId }}）
        </el-descriptions-item>
        <el-descriptions-item label="举报人">{{ report.reporter }}</el-descriptions-item>
        <el-descriptions-item label="举报时间">
          {{ formatDateTime(report.reportTime) }}
        </el-descriptions-item>
        <el-descriptions-item label="举报原因">
          {{ REPORT_REASON_META[report.reasonCode] ?? report.reasonCode }}
        </el-descriptions-item>
        <el-descriptions-item label="处理状态">
          <el-tag
            :type="report.status === 'pending' ? 'warning' : report.status === 'handled' ? 'success' : 'info'"
            size="small"
          >
            {{ report.status === 'pending' ? '待处理' : report.status === 'handled' ? '已处理' : '已忽略' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="补充说明" :span="2">
          {{ report.reasonText || '—' }}
        </el-descriptions-item>
      </el-descriptions>

      <!-- 处理表单 -->
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px" class="report__form">
        <el-form-item label="处理方式" prop="handleResult">
          <el-radio-group v-model="form.handleResult">
            <el-radio-button
              v-for="option in HANDLE_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <!-- 联动效果说明：帮助管理员确认操作影响 -->
          <div class="report__tip">
            {{ HANDLE_OPTIONS.find((option) => option.value === form.handleResult)?.tip }}
          </div>
        </el-form-item>
        <el-form-item label="处理意见" prop="comment">
          <el-input
            v-model.trim="form.comment"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="请填写处理意见（必填）；联动下架时将作为下架原因记录"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确认处理</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { handleReport } from '@/api/playlist'
import type { ReportRecord } from '@/views/playlist/types'
import { REPORT_REASON_META } from '@/views/playlist/constants'
import { errorText } from '@/views/playlist/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 举报处理弹窗：展示举报人 / 举报原因 / 举报时间，处理方式三选一
 * （联动重新审核 / 联动下架 / 忽略），处理意见必填。
 * 联动效果：linkage_audit 将歌单重置为待审核并隐藏；offline 强制下架歌单。
 */
const props = defineProps<{
  report: ReportRecord | null
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 处理成功（父组件刷新列表 / 详情 / 举报记录） */
  success: []
}>()

const formRef = ref<{ validate: () => Promise<void>; clearValidate: () => void } | null>(null)
const form = ref({
  handleResult: 'linkage_audit' as 'linkage_audit' | 'offline' | 'ignore',
  comment: '',
})

const rules = {
  handleResult: [{ required: true, message: '请选择处理方式', trigger: 'change' }],
  comment: [{ required: true, message: '处理意见必填', trigger: 'blur' }],
}

/** 处理方式选项与联动说明 */
const HANDLE_OPTIONS: Array<{ value: 'linkage_audit' | 'offline' | 'ignore'; label: string; tip: string }> = [
  { value: 'linkage_audit', label: '联动重新审核', tip: '歌单将回到待审核队列并先行隐藏，等待重新确认' },
  { value: 'offline', label: '联动下架', tip: '歌单将强制下架并隐藏，用户端不可见' },
  { value: 'ignore', label: '忽略', tip: '仅记录处理意见，不影响歌单状态' },
]

watch(visible, (open) => {
  if (open) {
    form.value = { handleResult: 'linkage_audit', comment: '' }
    formRef.value?.clearValidate()
  }
})

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  if (!props.report) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  submitting.value = true
  try {
    await handleReport({
      id: props.report.id,
      handleResult: form.value.handleResult,
      comment: form.value.comment,
    })
    ElMessage.success('举报已处理，操作已记录')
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
.report {
  &__info {
    margin-bottom: 16px;
  }

  &__form {
    margin-top: 4px;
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