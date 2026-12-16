<template>
  <div class="file-upload">
    <el-upload
      :accept="accept"
      list-type="picture-card"
      :auto-upload="true"
      :disabled="disabled || uploading"
      :file-list="fileList"
      :limit="1"
      :http-request="handleRequest"
      :on-remove="handleRemove"
      :on-preview="handlePreview"
    >
      <template #default>
        <div v-if="!uploading" class="file-upload__trigger">
          <el-icon><Plus /></el-icon>
          <span>上传</span>
        </div>
        <el-progress v-else type="circle" :percentage="percent" :width="72" />
      </template>
    </el-upload>
    <div class="file-upload__tip">单个文件不超过 {{ formatSize(maxSizeMB * 1024 * 1024) }}</div>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import type { UploadFile, UploadRequestOptions } from 'element-plus'
import { upload } from '@/api/modules/file'
import { formatSize } from '@/utils/format'

/**
 * FileUpload：小文件（图片/头像等）普通上传
 *
 * - v-model 为上传完成后的文件 URL；再次上传会覆盖，点击删除清空；
 * - 上传中显示进度，支持取消；失败不写回 v-model。
 */
const props = withDefaults(
  defineProps<{
    /** 已上传文件的访问地址（v-model） */
    modelValue: string
    /** 接受的文件类型，如 image/* */
    accept?: string
    /** 大小限制（MB） */
    maxSizeMB?: number
    /** 是否禁用 */
    disabled?: boolean
  }>(),
  {
    accept: 'image/*',
    maxSizeMB: 5,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const uploading = ref(false)
const percent = ref(0)
let controller: AbortController | null = null

const fileList = computed(() =>
  props.modelValue
    ? [{ name: props.modelValue.split('/').pop() ?? 'file', url: props.modelValue }]
    : [],
)

function validateSize(size: number): boolean {
  return size <= props.maxSizeMB * 1024 * 1024
}

async function handleRequest(options: UploadRequestOptions): Promise<void> {
  const raw = options.file
  if (!validateSize(raw.size)) {
    ElMessage.error(`文件大小不能超过 ${props.maxSizeMB}MB`)
    return
  }

  uploading.value = true
  percent.value = 0
  controller = new AbortController()
  try {
    const formData = new FormData()
    formData.append('file', raw)
    const { url } = await upload(
      formData,
      (value) => {
        percent.value = value
      },
      controller.signal,
    )
    emit('update:modelValue', url)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      ElMessage.error('上传失败，请重试')
    }
  } finally {
    uploading.value = false
    controller = null
  }
}

function handleRemove(): void {
  if (uploading.value) {
    controller?.abort()
    uploading.value = false
  }
  emit('update:modelValue', '')
}

function handlePreview(file: UploadFile): void {
  if (file.url) window.open(file.url)
}
</script>
<style scoped lang="scss">
.file-upload {
  &__trigger {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--app-text-secondary);
  }

  &__tip {
    font-size: 12px;
    color: var(--app-text-secondary);
    line-height: 1.5;
  }
}

:deep(.el-upload--picture-card) {
  width: 96px;
  height: 96px;
}

:deep(.el-upload-list--picture-card .el-upload-list__item) {
  width: 96px;
  height: 96px;
}
</style>