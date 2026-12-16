<template>
  <el-dialog
    v-model="visible"
    :title="`举报处理${reports.length > 1 ? `（合并处理 ${reports.length} 条）` : ''}`"
    width="640px"
    :close-on-click-modal="false"
  >
    <div class="report">
      <!-- 举报列表（合并处理时可逐条核对） -->
      <el-table :data="reports" size="small" border class="report__list">
        <el-table-column prop="reporter" label="举报人" width="100" />
        <el-table-column label="举报原因" width="100">
          <template #default="{ row }">
            {{ REPORT_REASON_META[(row as ReportRecord).reasonCode] ?? (row as ReportRecord).reasonCode }}
          </template>
        </el-table-column>
        <el-table-column prop="reasonText" label="补充说明" min-width="150" show-overflow-tooltip />
        <el-table-column label="举报时间" width="160">
          <template #default="{ row }">{{ formatDateTime((row as ReportRecord).reportTime) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="86" align="center">
          <template #default="{ row }">
            <el-tag
              :type="(row as ReportRecord).status === 'pending' ? 'warning' : 'info'"
              size="small"
            >
              {{ (row as ReportRecord).status === 'pending' ? '待处理' : '已处理' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>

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
            placeholder="请填写处理意见（必填）；联动隐藏 / 删除时将作为处置原因记入留痕"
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
import { computed, ref, watch } from 'vue'
import { handleReport } from '@/api/comment'
import type { ReportRecord } from '@/views/comment/types'
import { REPORT_REASON_META } from '@/views/comment/constants'
import { errorText } from '@/views/comment/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 举报处理弹窗：支持同一评论多条举报的合并处理。
 * 处理方式（隐藏 / 删除 / 恢复 / 忽略）：联动处置评论 + 批量关闭所选举报；
 * 处理意见必填（联动隐藏 / 删除时作为处置原因记入留痕）。
 */
const props = defineProps<{
  /** 待处理的举报记录（可由"处理"按钮传入单条，或由页面入口合并传入多条） */
  reports: ReportRecord[]
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 处理成功（父组件刷新列表 / 详情 / 队列数量） */
  success: []
}>()

const formRef = ref<{ validate: () => Promise<void>; clearValidate: () => void } | null>(null)
const form = ref({
  handleResult: 'hide' as 'hide' | 'delete' | 'restore' | 'ignore',
  comment: '',
})

const rules = {
  handleResult: [{ required: true, message: '请选择处理方式', trigger: 'change' }],
  comment: [{ required: true, message: '处理意见必填', trigger: 'blur' }],
}

/** 处理方式与联动说明 */
const HANDLE_OPTIONS: Array<{
  value: 'hide' | 'delete' | 'restore' | 'ignore'
  label: string
  tip: string
}> = [
  { value: 'hide', label: '联动隐藏', tip: '评论对其他用户不可见，可随时恢复' },
  { value: 'delete', label: '联动删除', tip: '不可恢复操作！仅管理端留有审计留痕' },
  { value: 'restore', label: '联动恢复', tip: '恢复为正常状态，仅对"已隐藏"的评论生效' },
  { value: 'ignore', label: '忽略', tip: '仅关闭举报并记录意见，不影响评论状态' },
]

watch(visible, (open) => {
  if (open) {
    form.value = { handleResult: 'hide', comment: '' }
    formRef.value?.clearValidate()
  }
})

/** 涉及的评论（合并处理的举报可能跨评论） */
const involvedComments = computed(() => [
  ...new Set(props.reports.map((item) => item.commentId)),
])

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const ids = props.reports.filter((item) => item.status === 'pending').map((item) => item.id)
  if (ids.length === 0) {
    ElMessage.warning('所选举报均已处理')
    return
  }
  // 联动删除为不可恢复操作：明确的二次确认
  if (form.value.handleResult === 'delete') {
    const ok = await ElMessageBox.confirm(
      `确定删除举报涉及的 ${involvedComments.value.length} 条评论吗？删除为不可恢复操作。`,
      '联动删除二次确认',
      { type: 'error', confirmButtonText: '确定删除', cancelButtonText: '再想想' },
    )
    if (!ok) return
  }
  submitting.value = true
  try {
    await handleReport({
      ids,
      handleResult: form.value.handleResult,
      comment: form.value.comment,
    })
    ElMessage.success(
      `已处理 ${ids.length} 条举报${form.value.handleResult === 'ignore' ? '' : '，评论状态已联动更新'}`,
    )
    visible.value = false
    emit('success')
  } catch (err) {
    // 状态机拦截（如对已删除评论联动恢复）：silent 接口由调用方展示完整原因
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.report {
  &__list {
    margin-bottom: 14px;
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