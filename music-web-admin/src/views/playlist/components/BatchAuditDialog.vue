<template>
  <el-dialog
    v-model="visible"
    :title="result === 'approved' ? '批量审核通过' : '批量审核驳回'"
    width="760px"
    :close-on-click-modal="false"
    :before-close="
      (done) => {
        // 任务执行中禁止关闭，避免误触中断观感（轮询本身有看门狗兜底）
        if (running) {
          ElMessage.warning('任务执行中，请等待完成')
          return
        }
        done()
      }
    "
  >
    <div class="batch-audit">
      <!-- 影响条数与异常项预览 -->
      <el-alert
        :type="abnormalRows.length > 0 ? 'warning' : 'info'"
        :closable="false"
        show-icon
        class="batch-audit__summary"
        :title="`影响 ${rows.length} 个歌单${abnormalRows.length > 0 ? `，其中 ${abnormalRows.length} 个不满足条件将被跳过` : ''}`"
      />
      <el-table
        v-if="abnormalRows.length > 0"
        :data="abnormalRows"
        size="small"
        border
        class="batch-audit__abnormal"
      >
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="name" label="歌单名称" min-width="160" />
        <el-table-column label="质量状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag
              :type="QUALITY_STATUS_META[row.qualityStatus as 'pass' | 'warning' | 'error']?.tagType ?? 'info'"
              size="small"
            >
              {{ QUALITY_STATUS_META[row.qualityStatus as 'pass' | 'warning' | 'error']?.label ?? row.qualityStatus }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="将被跳过的原因" min-width="180">
          <template #default="{ row }">{{ abnormalReason(row as Playlist) }}</template>
        </el-table-column>
      </el-table>

      <!-- 原因填写：驳回时必填，支持统一 / 按条两种模式 -->
      <template v-if="result === 'rejected'">
        <el-form label-width="90px" class="batch-audit__reason">
          <el-form-item label="原因模式">
            <el-radio-group v-model="reasonMode" :disabled="running">
              <el-radio-button value="uniform">统一原因</el-radio-button>
              <el-radio-button value="perItem">按条填写</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="reasonMode === 'uniform'" label="统一原因" required>
            <el-input
              v-model.trim="uniformReason"
              type="textarea"
              :rows="2"
              maxlength="200"
              show-word-limit
              :disabled="running"
              placeholder="请填写统一驳回原因（必填）"
            />
          </el-form-item>
        </el-form>
        <el-table
          v-if="reasonMode === 'perItem'"
          :data="rows"
          size="small"
          border
          v-loading="running"
        >
          <el-table-column prop="id" label="ID" width="80" />
          <el-table-column prop="name" label="歌单名称" min-width="160" />
          <el-table-column label="驳回原因（必填）" min-width="240">
            <template #default="{ row }">
              <el-input
                v-model.trim="perItemReasons[(row as Playlist).id]"
                size="small"
                maxlength="200"
                :disabled="running"
                placeholder="该条的驳回原因"
              />
            </template>
          </el-table-column>
        </el-table>
      </template>

      <!-- 任务执行进度 -->
      <div v-if="running" class="batch-audit__progress">
        <el-progress :percentage="progress" :stroke-width="10" />
        <div class="batch-audit__progress-text">任务执行中，请勿关闭弹窗…</div>
      </div>

      <!-- 任务结果：成功 / 失败条数与失败原因 -->
      <div v-if="taskResult" class="batch-audit__result">
        <el-alert
          :type="taskResult.failCount > 0 ? 'warning' : 'success'"
          :closable="false"
          show-icon
          :title="`执行完成：成功 ${taskResult.successCount} 条，失败 ${taskResult.failCount} 条`"
        />
        <el-table
          v-if="taskResult.failures.length > 0"
          :data="taskResult.failures"
          size="small"
          border
          class="batch-audit__failures"
        >
          <el-table-column prop="id" label="ID" width="80" />
          <el-table-column prop="name" label="歌单名称" min-width="160" />
          <el-table-column prop="reason" label="失败原因" min-width="220" />
        </el-table>
        <div v-if="taskResult.failureFileUrl" class="batch-audit__hint">
          失败明细可下载：
          <el-link type="primary" :href="taskResult.failureFileUrl" target="_blank">
            失败明细.csv
          </el-link>
        </div>
      </div>
    </div>

    <template #footer>
      <el-button :disabled="running" @click="visible = false">
        {{ taskResult ? '关闭' : '取消' }}
      </el-button>
      <el-button
        type="primary"
        :loading="running"
        :disabled="reasonIncomplete || rows.length === 0 || !!taskResult"
        @click="handleSubmit"
      >
        {{ taskResult ? '已完成' : result === 'approved' ? '确认通过' : '确认驳回' }}
      </el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
// ElMessage 在模板的 before-close 闭包中使用，auto-import 不覆盖模板作用域，需显式导入
import { ElMessage, ElMessageBox } from 'element-plus'
import { batchAudit } from '@/api/playlist'
import type { BatchAuditItem, Playlist, PlaylistTaskStatus } from '@/views/playlist/types'
import { QUALITY_STATUS_META } from '@/views/playlist/constants'
import { usePlaylistTaskPolling } from '@/views/playlist/composables/usePlaylistTaskPolling'
import { errorText } from '@/views/playlist/utils'

/**
 * 批量审核弹窗：展示影响条数与异常项预览；支持"统一原因 / 按条填写原因"
 * 两种模式（驳回时原因必填）；提交前二次确认；异步任务执行中展示进度，
 * 完成后展示成功 / 失败条数与失败原因。
 */
const props = defineProps<{
  /** 勾选的歌单行 */
  rows: Playlist[]
  /** approved 批量通过 / rejected 批量驳回 */
  result: 'approved' | 'rejected'
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 任务完成（无论部分失败），父组件刷新列表 */
  success: []
}>()

// ---------- 异常项预览 ----------

/** 将被跳过的异常项：非待审核状态；批量通过时质量检查存在"错误"的歌单 */
const abnormalRows = computed(() =>
  props.rows.filter(
    (row) =>
      row.auditStatus !== 'pending' ||
      (props.result === 'approved' && row.qualityStatus === 'error'),
  ),
)

const abnormalReason = (row: Playlist): string => {
  if (row.auditStatus !== 'pending') return '非"待审核"状态'
  if (props.result === 'approved' && row.qualityStatus === 'error') {
    return '质量检查存在错误，无法通过'
  }
  return ''
}

// ---------- 原因填写模式 ----------

const reasonMode = ref<'uniform' | 'perItem'>('uniform')
const uniformReason = ref('')
/** 按条填写：id -> 原因 */
const perItemReasons = ref<Record<number, string>>({})

/** 组装提交明细 */
function buildItems(): BatchAuditItem[] {
  return props.rows.map((row) => ({
    id: row.id,
    name: row.name,
    reason:
      reasonMode.value === 'uniform' ? uniformReason.value : (perItemReasons.value[row.id] ?? ''),
  }))
}

/** 驳回时校验原因完整性（统一模式校验统一原因；按条模式校验每行） */
const reasonIncomplete = computed(() => {
  if (props.result === 'approved') return false
  if (reasonMode.value === 'uniform') return uniformReason.value.trim() === ''
  return props.rows.some((row) => (perItemReasons.value[row.id] ?? '').trim() === '')
})

watch(visible, (open) => {
  if (open) {
    reasonMode.value = 'uniform'
    uniformReason.value = ''
    perItemReasons.value = {}
    taskResult.value = null
  }
})

// ---------- 异步任务执行 ----------

const { progress, running, start } = usePlaylistTaskPolling()
const taskResult = ref<PlaylistTaskStatus | null>(null)

async function handleSubmit(): Promise<void> {
  if (props.rows.length === 0) return
  // 二次确认：说明影响条数与将被跳过的异常项
  try {
    await ElMessageBox.confirm(
      `将对选中的 ${props.rows.length} 个歌单执行${props.result === 'approved' ? '批量通过' : '批量驳回'}${
        abnormalRows.value.length > 0
          ? `，其中 ${abnormalRows.value.length} 个不满足条件将被跳过`
          : ''
      }。确定执行吗？`,
      '批量审核二次确认',
      { type: 'warning', confirmButtonText: '确定执行', cancelButtonText: '再想想' },
    )
  } catch {
    return
  }
  try {
    const { taskId } = (await batchAudit({ result: props.result, items: buildItems() })) as {
      taskId: string
    }
    // 异步执行：弹窗保持打开，展示进度条；完成后展示成功 / 失败明细
    start(taskId, {
      onDone: (task) => {
        taskResult.value = task
        emit('success')
      },
      onTimeout: () => {
        ElMessage.info('任务处理时间较长，请稍后在任务中心查看结果')
        visible.value = false
        emit('success')
      },
      onError: (message) => {
        ElMessage.error(message)
      },
    })
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}
</script>
<style scoped lang="scss">
.batch-audit {
  &__summary {
    margin-bottom: 10px;
  }

  &__abnormal {
    margin-bottom: 12px;
  }

  &__reason {
    margin-bottom: 10px;
  }

  &__progress {
    margin: 16px 0 4px;

    &-text {
      margin-top: 6px;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  &__result {
    margin-top: 14px;
  }

  &__failures {
    margin-top: 10px;
  }

  &__hint {
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>