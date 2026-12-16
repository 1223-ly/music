<template>
  <DialogForm
    v-model="visible"
    :title="`替换资源：${props.song?.name ?? ''}`"
    :form="form"
    :loading="submitting"
    width="560px"
    label-width="90px"
    confirm-text="提交替换"
    @submit="handleSubmit"
  >
    <!-- 旧资源信息 -->
    <el-form-item label="当前资源">
      <div class="replace__old">
        <template v-if="oldFile">
          <div>
            {{ oldFile.name }}（{{ oldFile.format.toUpperCase() }}，{{
              (oldFile.sizeBytes / 1024 / 1024).toFixed(2)
            }}
            MB）
          </div>
          <div class="replace__old-meta">
            更新时间：{{ formatDateTime(props.song?.updateTime) }}
          </div>
        </template>
        <span v-else>无音频资源</span>
      </div>
    </el-form-item>
    <el-form-item label="新音频" required>
      <el-upload
        :show-file-list="false"
        accept=".mp3,.flac,.wav"
        :auto-upload="false"
        :on-change="handleSelect"
      >
        <el-button :loading="uploading">{{ uploaded ? '重新选择' : '选择文件' }}</el-button>
      </el-upload>
      <div v-if="uploaded" class="replace__new">
        {{ uploaded.name }}（{{ (uploaded.sizeBytes / 1024 / 1024).toFixed(2) }} MB）上传成功
      </div>
    </el-form-item>
    <el-form-item label="替换原因" required>
      <el-input
        v-model="form.reason"
        type="textarea"
        :rows="2"
        placeholder="必填，将记入操作记录"
      />
    </el-form-item>
  </DialogForm>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { UploadFile } from 'element-plus'
import { replaceResource } from '@/api/music'
import { upload } from '@/api/modules/file'
import type { Song, SongFile } from '@/views/music/types'
import { formatDateTime } from '@/utils/format'

/**
 * 资源替换弹窗：展示旧音频资源信息 → 上传新音频 → 填写替换原因（必填）→
 * 二次确认后提交，提交后触发文件校验（校验状态见歌曲详情-资源信息）。
 */
const props = defineProps<{
  song: Song | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const oldFile = computed(() => props.song?.files.find((file) => file.type === 'audio') ?? null)

const selectedFile = ref<File | null>(null)
const uploading = ref(false)
const uploaded = ref<SongFile | null>(null)
const submitting = ref(false)

const form = reactive({ reason: '' })

watch(visible, (open) => {
  if (!open) {
    selectedFile.value = null
    uploaded.value = null
    form.reason = ''
  }
})

async function handleSelect(uploadFile: UploadFile): Promise<void> {
  const raw = uploadFile.raw as File | undefined
  if (!raw) return
  if (!/\.(mp3|flac|wav)$/i.test(raw.name)) {
    ElMessage.error('仅支持 mp3 / flac / wav 格式')
    return
  }
  selectedFile.value = raw
  // 立即上传（复用文件上传接口），成功后生成新文件信息
  uploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', raw)
    formData.append('fileName', raw.name)
    const { url } = await upload(formData)
    uploaded.value = {
      type: 'audio',
      name: raw.name,
      url,
      format: raw.name.split('.').pop() ?? 'bin',
      sizeBytes: raw.size,
      checkStatus: 'pending',
      checkMessage: '待校验：替换提交后触发校验',
    }
    ElMessage.success('新音频上传成功，提交后将触发校验')
  } catch {
    ElMessage.error('上传失败，请重试')
  } finally {
    uploading.value = false
  }
}

async function handleSubmit(): Promise<void> {
  if (!props.song) return
  if (!uploaded.value) {
    ElMessage.warning('请上传新的音频文件')
    return
  }
  if (!form.reason.trim()) {
    ElMessage.warning('替换原因必填')
    return
  }
  await ElMessageBox.confirm(
    `确定替换歌曲「${props.song.name}」的音频资源吗？替换后立即生效并记录操作日志。`,
    '资源替换确认',
    { type: 'warning', confirmButtonText: '确定替换', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    await replaceResource(props.song.id, {
      id: props.song.id,
      newFile: uploaded.value,
      reason: form.reason.trim(),
    })
    ElMessage.success('资源替换已提交，校验进行中')
    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.replace {
  &__old {
    width: 100%;
    padding: 8px 10px;
    font-size: 13px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }

  &__old-meta {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__new {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-color-success);
  }
}
</style>