<template>
  <el-dialog
    v-model="visible"
    :title="`审核歌单 - ${playlist?.name ?? ''}`"
    width="680px"
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="audit">
      <!-- 质量检查结果：通过的前置条件 -->
      <div v-if="quality" class="audit__quality" :class="{ 'audit__quality--error': qualityError }">
        <div class="audit__quality-head">
          <el-tag :type="QUALITY_STATUS_META[quality.status]?.tagType ?? 'info'" size="small">
            质量检查：{{ QUALITY_STATUS_META[quality.status]?.label ?? quality.status }}
          </el-tag>
          <span class="audit__quality-time">检查时间 {{ formatDateTime(quality.checkedAt) }}</span>
        </div>
        <el-alert
          v-if="qualityError"
          type="error"
          title="质量检查存在错误项，禁止审核通过；如需处理请先驳回并通知创建者修正"
          :closable="false"
          show-icon
          class="audit__alert"
        />
        <ul class="audit__quality-list">
          <li
            v-for="item in quality.items"
            :key="item.key"
            :class="`audit__quality-item--${item.status}`"
          >
            【{{ QUALITY_STATUS_META[item.status]?.label }}】{{ item.label }}：{{ item.detail }}
          </li>
        </ul>
      </div>

      <!-- 审核表单 -->
      <el-form
        ref="formRef"
        label-width="90px"
        :rules="rules"
        class="audit__form"
      >
        <el-form-item label="审核结果">
          <el-radio-group v-model="result">
            <el-radio-button value="approved" :disabled="qualityError">通过</el-radio-button>
            <el-radio-button value="rejected">驳回</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item
          v-if="result === 'rejected'"
          label="驳回原因"
          prop="reason"
        >
          <el-input
            v-model.trim="reason"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="请填写驳回原因（必填），将通知创建者修改后重新提交"
          />
        </el-form-item>
        <el-form-item v-else label="审核意见">
          <el-input
            v-model.trim="reason"
            type="textarea"
            :rows="2"
            maxlength="200"
            show-word-limit
            placeholder="选填，通过说明将记入审核历史"
          />
        </el-form-item>
      </el-form>

      <!-- 审核历史 -->
      <div class="audit__history">
        <div class="audit__section-title">审核历史</div>
        <el-timeline v-if="history.length > 0">
          <el-timeline-item
            v-for="record in [...history].sort((a, b) => b.time.localeCompare(a.time))"
            :key="record.id"
            :timestamp="formatDateTime(record.time)"
            :type="
              record.result === 'approved'
                ? 'success'
                : record.result === 'rejected'
                  ? 'danger'
                  : record.result === 'offline'
                    ? 'info'
                    : 'warning'
            "
          >
            <span class="audit__history-result">
              {{ AUDIT_STATUS_META[record.result as AuditStatus]?.label ?? record.result }}
            </span>
            <span class="audit__history-reason">{{ record.reason }}</span>
            <span class="audit__history-auditor">审核人：{{ record.auditor }}</span>
          </el-timeline-item>
        </el-timeline>
        <div v-else class="audit__empty">暂无审核记录</div>
      </div>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button
        type="primary"
        :loading="submitting"
        :disabled="loading"
        @click="handleSubmit"
      >
        {{ result === 'approved' ? '确认通过' : '确认驳回' }}
      </el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { checkQuality, getPlaylistDetail, auditPlaylist, rejectPlaylist } from '@/api/playlist'
import type {
  AuditRecord,
  AuditStatus,
  Playlist,
  QualityCheckResult,
} from '@/views/playlist/types'
import { AUDIT_STATUS_META, QUALITY_STATUS_META } from '@/views/playlist/constants'
import { errorText } from '@/views/playlist/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 审核弹窗：顶部展示质量检查结果（存在"错误"时禁止通过，仅可驳回）、
 * 通过 / 驳回选择（驳回原因必填）、审核历史。
 */
const props = defineProps<{
  playlist: Playlist | null
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 审核成功（父组件刷新列表与详情） */
  success: []
}>()

// ---------- 数据加载 ----------

const loading = ref(false)
/** 质量检查结果（决定"通过"是否可用） */
const quality = ref<QualityCheckResult | null>(null)
/** 审核历史（来自详情接口的 auditRecords） */
const history = ref<AuditRecord[]>([])

async function load(): Promise<void> {
  if (!props.playlist) return
  loading.value = true
  try {
    const [qualityResult, detail] = await Promise.all([
      checkQuality(props.playlist.id) as Promise<QualityCheckResult>,
      getPlaylistDetail(props.playlist.id) as Promise<{ auditRecords: AuditRecord[] }>,
    ])
    quality.value = qualityResult
    history.value = detail.auditRecords ?? []
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    loading.value = false
  }
}

watch(
  () => [visible.value, props.playlist?.id],
  ([open]) => {
    if (open) {
      result.value = 'approved'
      reason.value = ''
      formRef.value?.clearValidate()
      void load()
    }
  },
)

// ---------- 表单 ----------

const formRef = ref<{ clearValidate: () => void; validate: () => Promise<void> } | null>(null)
const result = ref<'approved' | 'rejected'>('approved')
const reason = ref('')

/** 质量检查存在"错误"时禁止通过（业务规则：驳回不受限） */
const qualityError = computed(() => quality.value?.status === 'error')

const rules = computed(() => ({
  reason:
    result.value === 'rejected'
      ? [{ required: true, message: '驳回原因必填', trigger: 'blur' }]
      : [],
}))

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  if (!props.playlist) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  submitting.value = true
  try {
    if (result.value === 'approved') {
      await auditPlaylist({ id: props.playlist.id, comment: reason.value })
      ElMessage.success('已审核通过')
    } else {
      await rejectPlaylist({ id: props.playlist.id, reason: reason.value })
      ElMessage.success('已驳回，原因已记录')
    }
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
.audit {
  min-height: 200px;

  &__quality {
    padding: 10px 12px;
    margin-bottom: 14px;
    background: var(--el-fill-color-light);
    border-radius: 6px;

    &--error {
      background: var(--el-color-danger-light-9);
    }

    &-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    &-time {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    &-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    &-item--pass {
      font-size: 12px;
      line-height: 1.8;
      color: var(--el-text-color-secondary);
    }

    &-item--warning {
      font-size: 12px;
      line-height: 1.8;
      color: var(--el-color-warning);
    }

    &-item--error {
      font-size: 12px;
      font-weight: 600;
      line-height: 1.8;
      color: var(--el-color-danger);
    }
  }

  &__alert {
    margin-bottom: 8px;
  }

  &__form {
    margin-bottom: 8px;
  }

  &__section-title {
    margin-bottom: 10px;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__history {
    &-result {
      font-weight: 600;
      margin-right: 8px;
      color: var(--el-text-color-primary);
    }

    &-reason {
      font-size: 12px;
      margin-right: 8px;
      color: var(--el-text-color-regular);
    }

    &-auditor {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  &__empty {
    padding: 12px 0;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>