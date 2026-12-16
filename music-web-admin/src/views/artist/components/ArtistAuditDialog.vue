<template>
  <el-dialog v-model="visible" title="资料审核" width="680px" :close-on-click-modal="false">
    <!-- 待审核资料预览 -->
    <el-descriptions v-if="artist" :column="2" border size="small" class="audit__info">
      <el-descriptions-item label="歌手 ID">{{ artist.id }}</el-descriptions-item>
      <el-descriptions-item label="当前状态">
        <el-tag
          :type="AUDIT_STATUS_META[artist.auditStatus]?.tagType ?? 'info'"
          size="small"
        >
          {{ AUDIT_STATUS_META[artist.auditStatus]?.label ?? artist.auditStatus }}
        </el-tag>
      </el-descriptions-item>
      <el-descriptions-item label="姓名">{{ artist.name }}</el-descriptions-item>
      <el-descriptions-item label="艺名">{{ artist.stageName }}</el-descriptions-item>
      <el-descriptions-item label="地区">{{ artist.region }}</el-descriptions-item>
      <el-descriptions-item label="性别">{{ genderLabel(artist.gender) }}</el-descriptions-item>
      <el-descriptions-item label="出生日期">{{ artist.birthday || '—' }}</el-descriptions-item>
      <el-descriptions-item label="出道时间">{{ artist.debutDate || '—' }}</el-descriptions-item>
      <el-descriptions-item label="所属公司">{{ artist.company || '—' }}</el-descriptions-item>
      <el-descriptions-item label="分类">
        <el-tag v-for="tag in artist.categoryNames" :key="tag" size="small" class="audit__tag">
          {{ tag }}
        </el-tag>
        <span v-if="artist.categoryNames.length === 0">—</span>
      </el-descriptions-item>
      <el-descriptions-item label="头像">
        <el-image
          v-if="artist.avatar"
          :src="artist.avatar"
          fit="cover"
          :preview-src-list="[artist.avatar]"
          preview-teleported
          style="width: 48px; height: 48px; border-radius: 50%"
        />
        <span v-else>未上传</span>
      </el-descriptions-item>
      <el-descriptions-item label="风格标签">
        <el-tag v-for="tag in artist.tags" :key="tag" size="small" effect="plain" class="audit__tag">
          {{ tag }}
        </el-tag>
        <span v-if="artist.tags.length === 0">—</span>
      </el-descriptions-item>
      <el-descriptions-item label="简介" :span="2">{{ artist.description || '—' }}</el-descriptions-item>
    </el-descriptions>

    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="92px"
      class="audit__form"
      @submit.prevent
    >
      <el-form-item label="审核结论">
        <el-radio-group v-model="form.action">
          <el-radio value="approve">通过</el-radio>
          <el-radio value="reject">驳回</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="审核意见" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="200"
          show-word-limit
          :placeholder="form.action === 'reject' ? '驳回原因（必填，将同步给资料维护人）' : '选填，可通过时附加说明'"
        />
      </el-form-item>
      <div class="audit__tip">
        审核通过后歌手将自动进入「展示中」状态；驳回后资料维护人可修改并重新提交审核。
      </div>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button
        :type="form.action === 'approve' ? 'success' : 'danger'"
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ form.action === 'approve' ? '确认通过' : '确认驳回' }}
      </el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { audit } from '@/api/artist'
import type { Artist } from '@/views/artist/types'
import { AUDIT_STATUS_META, GENDER_OPTIONS } from '@/views/artist/constants'
import { confirmed, errorText } from '@/views/artist/utils'

/**
 * 资料审核弹窗：展示待审核的歌手资料，审核通过 / 驳回（驳回原因必填）。
 * 仅"待审核"状态的歌手可进入（入口处已按状态机禁用，此处再兜底校验）；
 * 提交前二次确认，避免误点通过 / 驳回。
 */
const props = defineProps<{
  artist: Artist | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const formRef = ref<FormInstance | null>(null)
const submitting = ref(false)

const form = reactive({
  action: 'approve' as 'approve' | 'reject',
  reason: '',
})

const rules: FormRules = {
  // 驳回原因必填（服务端同样校验）
  reason: [
    {
      validator: (_rule, value: string, callback) => {
        if (form.action === 'reject' && !value?.trim()) {
          callback(new Error('驳回时必须填写驳回原因'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
}

watch(visible, (open) => {
  if (open) {
    form.action = 'approve'
    form.reason = ''
    formRef.value?.clearValidate()
  }
})

async function handleSubmit(): Promise<void> {
  await formRef.value?.validate()
  if (!props.artist) return
  if (props.artist.auditStatus !== 'pending') {
    // 兜底：状态已流转（如他人已审核）时禁止重复审核
    ElMessage.warning('该歌手资料不在"待审核"状态，无法审核')
    visible.value = false
    return
  }
  const approving = form.action === 'approve'
  // 敏感操作二次确认
  const ok = await confirmed(
    approving
      ? `确定通过歌手「${props.artist.name}」的资料审核吗？通过后将自动进入「展示中」状态。`
      : `确定驳回歌手「${props.artist.name}」的资料审核吗？驳回原因将同步给资料维护人。`,
    '审核确认',
    approving ? '确认通过' : '确认驳回',
  )
  if (!ok) return
  submitting.value = true
  try {
    await audit(props.artist.id, { action: form.action, reason: form.reason.trim() })
    ElMessage.success(
      approving ? '审核通过，歌手已自动进入展示状态' : '已驳回，驳回原因将同步给资料维护人',
    )
    visible.value = false
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}

function genderLabel(gender: Artist['gender']): string {
  return GENDER_OPTIONS.find((item) => item.value === gender)?.label ?? '-'
}
</script>
<style scoped lang="scss">
.audit {
  &__info {
    margin-bottom: 14px;
  }

  &__tag {
    margin-right: 4px;
  }

  &__tip {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>