<template>
  <div class="chunk-upload">
    <el-upload
      :accept="accept"
      :auto-upload="false"
      :show-file-list="false"
      :disabled="isBusy"
      :on-change="handleFileChange"
    >
      <el-button type="primary" :disabled="isBusy">选择音频文件</el-button>
    </el-upload>

    <div v-if="file" class="chunk-upload__file">
      <span class="chunk-upload__name">{{ file.name }}</span>
      <span class="text-secondary">{{ formatSize(file.size) }}</span>
    </div>

    <div v-if="progress" class="chunk-upload__progress">
      <el-progress
        :percentage="progress.percent"
        :status="
          progress.status === 'success'
            ? 'success'
            : progress.status === 'error' || progress.status === 'cancelled'
              ? 'exception'
              : undefined
        "
      />
      <div class="chunk-upload__status">
        {{ statusText }}
        <span v-if="progress.hash" class="text-secondary">指纹：{{ progress.hash }}</span>
      </div>
      <el-alert
        v-if="errorMessage"
        :title="errorMessage"
        type="error"
        show-icon
        :closable="false"
      />
      <div v-if="progress.status === 'success'" class="chunk-upload__url">
        文件地址：<el-link type="primary" :href="resultUrl" target="_blank">{{
          resultUrl
        }}</el-link>
      </div>
    </div>

    <div v-if="file" class="chunk-upload__actions">
      <el-button v-if="canPause" @click="handlePause">暂停</el-button>
      <el-button v-if="canResume" type="primary" @click="handleResume">继续</el-button>
      <el-button v-if="canRetry" type="primary" @click="handleRetry">重试</el-button>
      <el-button v-if="canCancel" @click="handleCancel">取消</el-button>
      <el-button v-if="!isBusy" @click="reset">重新选择</el-button>
    </div>

    <el-divider content-position="left">本次会话上传记录</el-divider>

    <el-empty v-if="history.length === 0" description="暂无上传记录" :image-size="60" />
    <el-table v-else :data="history" size="small">
      <el-table-column prop="name" label="文件名" min-width="180" show-overflow-tooltip />
      <el-table-column label="大小" width="100">
        <template #default="{ row }">{{ formatSize(row.size) }}</template>
      </el-table-column>
      <el-table-column label="时间" width="160">
        <template #default="{ row }">{{ formatDateTime(row.time) }}</template>
      </el-table-column>
      <el-table-column label="地址" min-width="200">
        <template #default="{ row }">
          <el-link type="primary" :href="row.url" target="_blank" class="ellipsis">{{
            row.url
          }}</el-link>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { UploadFile } from 'element-plus'
import { ChunkUploader, type UploadProgress } from '@/utils/chunk-uploader'
import { createChunkApi } from '@/api/modules/file'
import { formatSize, formatDateTime } from '@/utils/format'

/**
 * ChunkUpload：大文件分片上传（音乐音频等）
 *
 * 基于ChunkUploader：计算指纹 -> 秒传检查 -> 并发分片 -> 合并；
 * 支持暂停/继续、取消、失败重试、断点续传（重试时服务端返回已上传分片）。
 */
const props = withDefaults(
  defineProps<{
    /** 接受的文件类型，默认音频 */
    accept?: string
    /** 分片大小（MB） */
    chunkSizeMB?: number
    /** 并发分片数 */
    concurrency?: number
  }>(),
  {
    accept: 'audio/*',
    chunkSizeMB: 5,
    concurrency: 3,
  },
)

const file = ref<File | null>(null)
const progress = ref<UploadProgress | null>(null)
const resultUrl = ref('')
const errorMessage = ref('')
let uploader: ChunkUploader | null = null

const STATUS_TEXTS: Record<UploadProgress['status'], string> = {
  pending: '等待上传',
  hashing: '正在计算文件指纹（用于秒传与断点续传）',
  checking: '正在查询上传进度...',
  uploading: '正在上传分片',
  paused: '已暂停',
  merging: '分片上传完成，正在合并...',
  success: '上传成功',
  error: '上传失败',
  cancelled: '已取消',
}

const statusText = computed(() =>
  progress.value
    ? `${STATUS_TEXTS[progress.value.status]}${
        progress.value.status === 'uploading'
          ? `（${progress.value.uploadedChunks}/${progress.value.totalChunks} 片）`
          : ''
      }`
    : '',
)

const isBusy = computed(
  () =>
    !!progress.value &&
    ['hashing', 'checking', 'uploading', 'merging'].includes(progress.value.status),
)

const canPause = computed(() => progress.value?.status === 'uploading')
const canResume = computed(() => progress.value?.status === 'paused')
const canRetry = computed(() => progress.value?.status === 'error')
const canCancel = computed(
  () =>
    !!progress.value &&
    ['hashing', 'checking', 'uploading', 'merging', 'paused', 'error'].includes(
      progress.value.status,
    ),
)

/** 选择文件后自动开始上传 */
function handleFileChange(uploadFile: UploadFile): void {
  const raw = uploadFile.raw
  if (!raw) return
  reset()
  file.value = raw
  start()
}

function reset(): void {
  uploader = null
  file.value = null
  progress.value = null
  resultUrl.value = ''
  errorMessage.value = ''
}

function start(): void {
  const target = file.value
  if (!target) return
  uploader = new ChunkUploader({
    file: target,
    api: createChunkApi(),
    chunkSize: props.chunkSizeMB * 1024 * 1024,
    concurrency: props.concurrency,
    onProgress: (value) => {
      progress.value = value
    },
  })
  attach(uploader)
}

/** 发起上传；成功/失败都通过 start() 返回的 Promise 回传给组件状态 */
function attach(instance: ChunkUploader): void {
  void instance.start().then(
    (url) => {
      resultUrl.value = url
      history.value.unshift({
        name: instance.file.name,
        size: instance.file.size,
        url,
        time: Date.now(),
      })
    },
    (error: unknown) => {
      errorMessage.value =
        error instanceof Error && error.message ? error.message : '上传失败，请重试'
    },
  )
}

function handlePause() {
  uploader?.pause()
}

function handleResume() {
  uploader?.resume()
}

function handleRetry() {
  errorMessage.value = ''
  void uploader?.retry()
}

function handleCancel() {
  uploader?.cancel()
}

interface UploadHistoryItem {
  name: string
  size: number
  url: string
  time: number
}

const history = ref<UploadHistoryItem[]>([])

onBeforeUnmount(() => {
  uploader?.cancel()
})
</script>
<style scoped lang="scss">
.chunk-upload {
  &__file {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 12px;
  }

  &__name {
    font-weight: 600;
  }

  &__progress {
    margin-top: 12px;
  }

  &__status {
    margin: 6px 0 10px;
    font-size: 13px;
  }

  &__url {
    margin-top: 8px;
    font-size: 13px;
  }

  &__actions {
    margin-top: 4px;

    .el-button + .el-button {
      margin-left: 8px;
    }
  }
}
</style>