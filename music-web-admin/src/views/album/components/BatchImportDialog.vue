<template>
  <el-dialog
    v-model="visible"
    title="批量导入专辑"
    width="680px"
    :close-on-click-modal="false"
    :before-close="beforeClose"
  >
    <!-- 步骤 1：模板下载 + 文件选择 + 格式校验 -->
    <template v-if="phase !== 'done'">
      <div class="import__step">
        <div class="import__step-title">① 下载模板并填写</div>
        <el-button type="primary" plain size="small" :icon="Download" @click="downloadTemplate">
          下载导入模板（CSV）
        </el-button>
        <div class="import__hint">
          模板列：{{ TEMPLATE_COLUMNS.join('、') }}；带 * 为必填，日期格式 YYYY-MM-DD
        </div>
      </div>

      <div class="import__step">
        <div class="import__step-title">② 上传文件</div>
        <el-upload
          drag
          :auto-upload="false"
          :show-file-list="false"
          :accept="ALLOWED_EXTENSIONS.join(',')"
          :on-change="handleSelect"
          :disabled="running"
        >
          <div class="import__upload-inner">
            <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
            <div class="el-upload__text">
              {{ selectedFile ? '已选择文件，拖拽或点击可重新选择' : '将文件拖到此处，或点击选择' }}
            </div>
            <div class="import__upload-limit">支持 xlsx / xls / csv，不超过 {{ MAX_SIZE_MB }}MB</div>
          </div>
        </el-upload>

        <!-- 已选文件 + 格式校验状态 -->
        <div v-if="selectedFile" class="import__file">
          <div class="import__file-main">
            <span class="import__file-name" :title="selectedFile.name">{{ selectedFile.name }}</span>
            <span class="import__file-size">{{ formatSize(selectedFile.size) }}</span>
            <el-tag :type="fileError ? 'danger' : 'success'" size="small">
              {{ fileError ? '格式校验失败' : '格式校验通过' }}
            </el-tag>
            <el-button link size="small" :icon="Delete" :disabled="running" @click="clearFile">
              移除
            </el-button>
          </div>
          <div v-if="fileError" class="import__file-error">{{ fileError }}</div>
        </div>
      </div>

      <!-- 步骤 2：导入进度 -->
      <div v-if="phase === 'importing'" class="import__progress">
        <div class="import__step-title">③ 导入中</div>
        <el-progress :percentage="progress" :stroke-width="10" />
        <div class="import__hint">正在解析并写入数据，请勿关闭弹窗（{{ progress }}%）</div>
      </div>
    </template>

    <!-- 步骤 3：导入结果 -->
    <template v-else>
      <el-result
        :icon="result.failCount === 0 ? 'success' : 'warning'"
        :title="`导入完成：成功 ${result.successCount} / 失败 ${result.failCount}（共 ${result.total} 行）`"
      >
        <template #sub-title>
          <span>成功的专辑已生成为"草稿"（无曲目，完整性为"缺失必填项"），请补全封面与曲目后提交展示。</span>
        </template>
      </el-result>

      <el-table v-if="result.errors.length > 0" :data="result.errors" border size="small" max-height="220">
        <el-table-column prop="row" label="行号" width="70" />
        <el-table-column prop="name" label="专辑" min-width="140" />
        <el-table-column prop="message" label="失败原因" min-width="260" show-overflow-tooltip />
      </el-table>

      <div class="import__actions">
        <el-button
          v-if="result.failCount > 0"
          size="small"
          type="primary"
          plain
          :icon="RefreshLeft"
          :loading="submitting"
          @click="startImport(result.errors.map((item) => item.row))"
        >
          重试失败行
        </el-button>
        <el-button v-if="result.failCount > 0" size="small" :icon="Download" @click="downloadFailureDetail">
          下载失败明细
        </el-button>
        <el-button size="small" @click="reset">重新导入</el-button>
        <el-button size="small" type="primary" @click="visible = false">完成</el-button>
      </div>
    </template>

    <template #footer>
      <template v-if="phase !== 'done'">
        <el-button :disabled="running" @click="visible = false">取消</el-button>
        <el-button
          type="primary"
          :disabled="!selectedFile || !!fileError"
          :loading="submitting || running"
          @click="startImport()"
        >
          {{ running ? '导入中…' : '开始导入' }}
        </el-button>
      </template>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { Delete, Download, RefreshLeft, UploadFilled } from '@element-plus/icons-vue'
import type { UploadFile } from 'element-plus'
import { importAlbums } from '@/api/album'
import type { ImportResult } from '@/views/album/types'
import { useAlbumTaskPolling } from '@/views/album/composables/useAlbumTaskPolling'
import { errorText } from '@/views/album/utils'

/**
 * 批量导入专辑弹窗：模板下载 → 选择文件（格式校验）→ 异步导入（进度轮询）→
 * 结果展示（成功 / 失败条数 + 错误行明细 + 失败明细下载）→ 失败行重试 / 重新导入。
 *
 * 失败重试说明：仅重新提交上次失败的行号（retryRows），不重复导入已成功的行；
 * 真实环境中由用户修正错误行后再重试，Mock 中重试行视为已修正全部成功。
 * 导入的专辑均为草稿（无曲目 → 完整性"缺失必填项"），需补全后提交展示。
 */
const emit = defineEmits<{
  /** 有成功导入的专辑（已生成为草稿），父组件刷新列表 */
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

// 允许的文件类型与大小上限
const ALLOWED_EXTENSIONS = ['.xlsx', '.xls', '.csv']
const MAX_SIZE_MB = 10

/** 模板列（与 downloadTemplate 生成的 CSV 表头一致；带 * 为必填） */
const TEMPLATE_COLUMNS = [
  '专辑名称*',
  '所属歌手（多个用 | 分隔）',
  '发行日期*（YYYY-MM-DD）',
  '专辑类型',
  '版本类型',
  '语言',
  '唱片公司',
  '版权信息',
  '简介',
]

type Phase = 'select' | 'importing' | 'done'

const phase = ref<Phase>('select')
const selectedFile = ref<File | null>(null)
/** 格式校验结果：null 表示通过，否则为失败原因 */
const fileError = ref<string | null>(null)
const submitting = ref(false)
/** 上次提交的文件名（失败重试时随行号一并提交） */
const lastFileName = ref('')

const result = reactive<ImportResult>({ total: 0, successCount: 0, failCount: 0, errors: [] })

const { progress, running, start, stop } = useAlbumTaskPolling()

watch(visible, (open) => {
  if (open) reset()
})

function reset(): void {
  stop()
  phase.value = 'select'
  selectedFile.value = null
  fileError.value = null
  submitting.value = false
  lastFileName.value = ''
  Object.assign(result, { total: 0, successCount: 0, failCount: 0, errors: [] })
}

/** 格式校验：扩展名 / 大小 / 空文件 */
function validateFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : ''
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `不支持的文件类型「${ext || '无扩展名'}」，请使用 xlsx / xls / csv 模板`
  }
  if (file.size === 0) return '文件内容为空'
  if (file.size > MAX_SIZE_MB * 1024 * 1024) return `文件不能超过 ${MAX_SIZE_MB}MB`
  return null
}

function handleSelect(uploadFile: UploadFile): void {
  const raw = uploadFile.raw as File | undefined
  if (!raw) return
  const error = validateFile(raw)
  fileError.value = error
  selectedFile.value = raw
  if (error) ElMessage.error(`文件校验失败：${error}`)
  else ElMessage.success('文件格式校验通过，可以开始导入')
}

function clearFile(): void {
  selectedFile.value = null
  fileError.value = null
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`
}

/** 客户端生成 CSV 模板（带 BOM 保证 Excel 中文不乱码）；真实环境为对象存储的模板地址 */
function downloadTemplate(): void {
  const header = TEMPLATE_COLUMNS.map((column) => `"${column.replace('*', '')}"`).join(',')
  const sample =
    '"示例专辑","示例歌手|客串歌手","2026-01-15","EP","标准版","国语","月光社","© 月光社 · 含信息网络传播权授权","请补全简介"'
  const csv = `\uFEFF${header}\n${sample}\n`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = '专辑导入模板.csv'
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success('模板已下载，请按模板列填写后上传')
}

/** 失败明细导出为 CSV（行号 / 专辑 / 失败原因），便于修正后重试 */
function downloadFailureDetail(): void {
  if (result.errors.length === 0) return
  const lines = result.errors.map((item) =>
    [item.row, item.name, item.message].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
  )
  const csv = '\uFEFF' + ['行号,专辑,失败原因', ...lines].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `专辑导入失败明细-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

/**
 * 提交导入任务并轮询进度。
 * @param retryRows 传入时为"失败重试"：仅重新导入指定行号，不重复读取文件
 */
async function startImport(retryRows?: number[]): Promise<void> {
  const isRetry = retryRows !== undefined
  if (!isRetry && !selectedFile.value) {
    ElMessage.warning('请先选择导入文件')
    return
  }
  if (!isRetry && fileError.value) {
    ElMessage.error('文件校验未通过，请重新选择文件')
    return
  }
  const fileName = isRetry ? lastFileName.value : (selectedFile.value as File).name
  submitting.value = true
  try {
    const payload = isRetry ? { fileName, retryRows } : { fileName }
    const { taskId } = (await importAlbums(payload)) as { taskId: string }
    lastFileName.value = fileName
    phase.value = 'importing'
    start(taskId, {
      onDone: (task) => {
        if (task.importResult) Object.assign(result, task.importResult)
        phase.value = 'done'
        submitting.value = false
        if (result.failCount === 0) {
          ElMessage.success(`导入完成：成功 ${result.successCount} 张`)
        } else {
          ElMessage.warning(`导入完成：成功 ${result.successCount} 张，失败 ${result.failCount} 张`)
        }
        if (result.successCount > 0) emit('success')
      },
      onTimeout: () => {
        phase.value = 'select'
        submitting.value = false
        ElMessage.info('导入任务处理时间较长，请稍后在任务中心查看结果')
      },
      onError: (message) => {
        phase.value = isRetry ? 'done' : 'select'
        submitting.value = false
        ElMessage.error(message)
      },
    })
  } catch (err) {
    submitting.value = false
    ElMessage.error(errorText(err))
  }
}

/** 导入进行中禁止关闭弹窗（避免轮询悬挂） */
function beforeClose(done: () => void): void {
  if (running.value) {
    ElMessage.warning('导入进行中，请稍候')
    return
  }
  done()
}
</script>
<style scoped lang="scss">
.import {
  &__step {
    margin-bottom: 14px;
  }

  &__step-title {
    margin-bottom: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__hint {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-placeholder);
  }

  &__upload-inner {
    padding: 10px 0;
  }

  &__upload-limit {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__file {
    padding: 8px 10px;
    margin-top: 8px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__file-main {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  &__file-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__file-size,
  &__file-error {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__file-error {
    margin-top: 4px;
    color: var(--el-color-danger);
  }

  &__progress {
    margin-top: 4px;
  }

  &__actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    margin-top: 12px;
  }
}
</style>