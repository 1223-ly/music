<template>
  <el-dialog
    v-model="visible"
    :title="`用户处罚 - ${userNickname}`"
    width="680px"
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="punish">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="处罚方式" prop="type">
          <el-radio-group v-model="form.type">
            <el-radio-button
              v-for="(meta, key) in PUNISH_TYPE_META"
              :key="key"
              :value="key"
            >
              {{ meta.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <div class="punish__hint">{{ PUNISH_DURATION_HINT[form.type] }}</div>
        </el-form-item>
        <el-form-item v-if="form.type !== 'warning'" label="处罚期限">
          <el-select v-model="form.durationDays" style="width: 160px">
            <el-option
              v-for="day in form.type === 'comment_ban' ? COMMENT_BAN_DAYS : BAN_SUBMIT_DAYS"
              :key="day"
              :label="`${day} 天`"
              :value="day"
            />
            <el-option v-if="form.type === 'ban_submit'" label="永久" :value="0" />
          </el-select>
        </el-form-item>
        <el-form-item label="处罚原因" prop="reason">
          <el-input
            v-model.trim="form.reason"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="请填写处罚原因（必填），将通知用户并记入违规历史"
          />
        </el-form-item>
      </el-form>

      <!-- 历史违规记录 -->
      <div class="punish__section-title">历史违规记录（{{ history.length }}）</div>
      <el-table :data="history" size="small" border>
        <el-table-column label="处罚方式" width="110">
          <template #default="{ row }">
            <el-tag :type="PUNISH_TYPE_META[(row as PunishRecord).type]?.tagType" size="small">
              {{ PUNISH_TYPE_META[(row as PunishRecord).type]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="reason" label="原因" min-width="200" show-overflow-tooltip />
        <el-table-column label="期限" width="90" align="center">
          <template #default="{ row }">
            {{ (row as PunishRecord).durationDays
              ? `${(row as PunishRecord).durationDays} 天`
              : (row as PunishRecord).type === 'warning'
                ? '—'
                : '永久' }}
          </template>
        </el-table-column>
        <el-table-column label="开始时间" width="160">
          <template #default="{ row }">{{ formatDateTime((row as PunishRecord).startTime) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag
              :type="(row as PunishRecord).status === 'active' ? 'danger' : 'info'"
              size="small"
            >
              {{ (row as PunishRecord).status === 'active'
                ? '生效中'
                : (row as PunishRecord).status === 'revoked'
                  ? '已撤销'
                  : '已到期' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="operator" label="操作人" width="90" />
      </el-table>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="danger" :loading="submitting" @click="handleSubmit">确认处罚</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { getPunishRecords, punishUser } from '@/api/comment'
import type { PunishPayload, PunishRecord, PunishType } from '@/views/comment/types'
import {
  BAN_SUBMIT_DAYS,
  COMMENT_BAN_DAYS,
  PUNISH_DURATION_HINT,
  PUNISH_TYPE_META,
} from '@/views/comment/constants'
import { errorText } from '@/views/comment/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 用户处罚弹窗：处罚方式（警告 / 限制评论 / 提交封禁）+ 处罚原因（必填）+
 * 处罚期限（按方式区分）；展示该用户的历史违规记录辅助判断。
 * 提交前二次确认；提交封禁仅进入审批流程（mock 直接落记录）。
 */
const props = defineProps<{
  userId: number | null
  userNickname: string
  /** 触发处罚的评论 ID（可选，操作留痕关联） */
  commentId?: number
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 处罚成功（父组件刷新列表 / 详情） */
  success: []
}>()

const formRef = ref<{ validate: () => Promise<void>; clearValidate: () => void } | null>(null)
const form = ref({
  type: 'warning' as PunishType,
  reason: '',
  durationDays: 7,
})

const rules = {
  type: [{ required: true, message: '请选择处罚方式', trigger: 'change' }],
  reason: [{ required: true, message: '处罚原因必填', trigger: 'blur' }],
}

// ---------- 历史违规记录 ----------

const loading = ref(false)
const history = ref<PunishRecord[]>([])

async function loadHistory(): Promise<void> {
  if (!props.userId) return
  loading.value = true
  try {
    history.value = (await getPunishRecords({ userId: props.userId })) as PunishRecord[]
  } catch (err) {
    ElMessage.error(errorText(err))
    history.value = []
  } finally {
    loading.value = false
  }
}

watch(
  () => [visible.value, props.userId],
  ([open]) => {
    if (open) {
      form.value = { type: 'warning', reason: '', durationDays: 7 }
      formRef.value?.clearValidate()
      void loadHistory()
    }
  },
)

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  if (!props.userId) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  // 处罚为敏感操作：二次确认（说明方式与期限）
  const durationText =
    form.value.type === 'warning'
      ? ''
      : form.value.durationDays === 0
        ? '（永久）'
        : ` ${form.value.durationDays} 天`
  try {
    await ElMessageBox.confirm(
      `确定对用户「${props.userNickname}」执行${
        PUNISH_TYPE_META[form.value.type]?.label
      }${durationText}处罚吗？`,
      '处罚二次确认',
      { type: 'warning', confirmButtonText: '确定处罚', cancelButtonText: '再想想' },
    )
  } catch {
    return
  }
  const payload: { userId: number; commentId?: number } & PunishPayload = {
    userId: props.userId,
    type: form.value.type,
    reason: form.value.reason,
    durationDays:
      form.value.type === 'warning'
        ? 0
        : form.value.type === 'ban_submit' && form.value.durationDays === 0
          ? 0
          : form.value.durationDays,
  }
  if (props.commentId) payload.commentId = props.commentId
  submitting.value = true
  try {
    await punishUser(payload)
    ElMessage.success('处罚已执行，已记入用户违规历史')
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
.punish {
  min-height: 200px;

  &__hint {
    width: 100%;
    padding: 8px 10px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border-radius: 4px;
  }

  &__section-title {
    margin: 6px 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}
</style>