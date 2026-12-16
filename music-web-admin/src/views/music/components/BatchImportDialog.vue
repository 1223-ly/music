<template>
  <el-dialog v-model="visible" title="批量导入歌曲" width="640px" :close-on-click-modal="false">
    <!-- 步骤 1：模板下载 + 文件选择 -->
    <template v-if="phase !== 'done'">
      <div class="import__step">
        <el-button link type="primary" @click="downloadTemplate">① 下载导入模板（CSV）</el-button>
        <div class="import__hint">
          模板列：歌曲名称、歌手、专辑、时长（秒）、分类、语言、发行日期、简介
        </div>
      </div>

      <div class="import__step">
        <el-upload
          drag
          :auto-upload="false"
          :show-file-list="false"
          accept=".xlsx,.csv"
          :on-change="handleSelect"
        >
          <div class="import__upload-inner">
            <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
            <div class="el-upload__text">
              {{ selectedFile ? selectedFile.name : '将文件拖到此处，或点击选择' }}
            </div>
          </div>
        </el-upload>
      </div>

      <!-- 步骤 2：进度 -->
      <el-progress
        v-if="phase === 'importing'"
        :percentage="progress"
        :stroke-width="10"
        style="margin-top: 8px"
      />
    </template>

    <!-- 步骤 3：导入结果 -->
    <template v-else>
      <el-result
        :icon="result.failCount === 0 ? 'success' : 'warning'"
        :title="`导入完成：成功 ${result.successCount} / 失败 ${result.failCount}（共 ${result.total} 行）`"
      >
        <template #sub-title>
          <span>成功的歌曲已生成为"草稿"，请补全资料后提交审核。</span>
        </template>
      </el-result>

      <el-table
        v-if="result.errors.length > 0"
        :data="result.errors"
        border
        size="small"
        max-height="220"
      >
        <el-table-column prop="row" label="行号" width="70" />
        <el-table-column prop="name" label="歌曲" min-width="140" />
        <el-table-column prop="message" label="失败原因" min-width="220" />
      </el-table>

      <div class="import__actions">
        <el-button
          v-if="result.failCount > 0 && failureFileUrl"
          size="small"
          @click="downloadFailureDetail"
        >
          下载失败明细
        </el-button>
        <el-button size="small" @click="reset">重新导入</el-button>
        <el-button size="small" type="primary" @click="visible = false">完成</el-button>
      </div>
    </template>

    <template #footer>
      <el-button
        v-if="phase !== 'done'"
        :disabled="!selectedFile || importing"
        type="primary"
        :loading="importing"
        @click="startImport"
      >
        {{ importing ? '导入中…' : '开始导入' }}
      </el-button>
      <el-button v-if="phase !== 'done'" @click="visible = false">取消</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { UploadFilled } from '@element-plus/icons-vue'
import type { UploadFile } from 'element-plus'
import { getTaskStatus, importSongs } from '@/api/music'
import type { ImportResult } from '@/views/music/types'

/**
 * 批量导入弹窗：模板下载 → 选择文件 → 异步导入（进度轮询）→
 * 结果展示（成功/失败条数 + 错误行明细 + 失败明细下载）+ 重新导入。
 */
const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

// 轮询节奏与超时
const POLL_INTERVAL = 1200
const POLL_TIMEOUT = 30_000

const selectedFile = ref<File | null>(null)
const importing = ref(false)
const progress = ref(0)
const phase = ref<'idle' | 'importing' | 'done'>('idle')
const result = reactive<ImportResult>({ total: 0, successCount: 0, failCount: 0, errors: [] })
const failureFileUrl = ref<string | null>(null)

watch(visible, (open) => {
  if (open) reset()
})

function reset(): void {
  selectedFile.value = null
  importing.value = false
  progress.value = 0
  phase.value = 'idle'
  Object.assign(result, { total: 0, successCount: 0, failCount: 0, errors: [] })
  failureFileUrl.value = null
}

function handleSelect(uploadFile: UploadFile): void {
  selectedFile.value = (uploadFile.raw as File) ?? null
}

async function startImport(): Promise<void> {
  if (!selectedFile.value) {
    ElMessage.warning('请先选择导入文件')
    return
  }
  importing.value = true
  phase.value = 'importing'
  progress.value = 0
  try {
    const { taskId } = (await importSongs({ fileName: selectedFile.value.name })) as {
      taskId: string
    }
    const startAt = Date.now()
    const timer = window.setInterval(async () => {
      try {
        const task = await getTaskStatus(taskId)
        progress.value = task.progress
        if (task.status === 'success') {
          window.clearInterval(timer)
          Object.assign(result, task.importResult ?? result)
          failureFileUrl.value = task.failureFileUrl
          phase.value = 'done'
          importing.value = false
          emit('success')
          ElMessage.success(`导入完成：成功 ${result.successCount}，失败 ${result.failCount}`)
        } else if (Date.now() - startAt > POLL_TIMEOUT) {
          window.clearInterval(timer)
          importing.value = false
          ElMessage.info('导入任务处理时间较长，请稍后在任务中心查看')
        }
      } catch {
        window.clearInterval(timer)
        importing.value = false
        ElMessage.error('导入任务状态查询失败')
      }
    }, POLL_INTERVAL)
  } catch {
    importing.value = false
    phase.value = 'idle'
    ElMessage.error('导入任务提交失败，请稍后重试')
  }
}

function downloadTemplate(): void {
  // Mock 环境为占位文件；真实环境为对象存储的模板地址
  window.open('/mock-files/song-import-template.csv', '_blank')
}

function downloadFailureDetail(): void {
  if (failureFileUrl.value) window.open(failureFileUrl.value, '_blank')
}
</script>
<style scoped lang="scss">
.import {
  &__step {
    margin-bottom: 14px;
  }

  &__hint {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__upload-inner {
    padding: 12px 0;
  }

  &__actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    margin-top: 12px;
  }
}
</style>