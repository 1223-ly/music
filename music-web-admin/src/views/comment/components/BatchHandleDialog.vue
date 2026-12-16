<template>
  <el-dialog
    v-model="visible"
    :title="action === 'delete' ? '批量删除' : '批量隐藏'"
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
    <div class="batch-handle">
      <!-- 影响条数与异常项预览 -->
      <el-alert
        :type="abnormalRows.length > 0 ? 'warning' : 'info'"
        :closable="false"
        show-icon
        class="batch-handle__summary"
        :title="`影响 ${rows.length} 条评论${abnormalRows.length > 0 ? `，其中 ${abnormalRows.length} 条不满足条件将被跳过` : ''}${action === 'delete' ? '（删除不可恢复）' : ''}`"
      />
      <el-table
        v-if="abnormalRows.length > 0"
        :data="abnormalRows"
        size="small"
        border
        class="batch-handle__abnormal"
      >
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="content" label="评论摘要" min-width="180" show-overflow-tooltip />
        <el-table-column label="当前状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag
              :type="COMMENT_STATUS_META[(row as Comment).commentStatus]?.tagType ?? 'info'"
              size="small"
            >
              {{ COMMENT_STATUS_META[(row as Comment).commentStatus]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="将被跳过的原因" min-width="180">
          <template #default="{ row }">{{ abnormalReason(row as Comment) }}</template>
        </el-table-column>
      </el-table>

      <!-- 原因填写模式 -->
      <el-form label-width="90px" class="batch-handle__reason">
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
            :placeholder="action === 'delete' ? '请填写统一删除原因（必填）' : '请填写统一隐藏原因（必填）'"
          />
        </el-form-item>
      </el-form>
      <el-table v-if="reasonMode === 'perItem'" :data="rows" size="small" border v-loading="running">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="content" label="评论摘要" min-width="180" show-overflow-tooltip />
        <el-table-column label="原因（必填）" min-width="220">
          <template #default="{ row }">
            <el-input
              v-model.trim="perItemReasons[(row as Comment).id]"
              size="small"
              maxlength="200"
              :disabled="running"
              :placeholder="action === 'delete' ? '该条的删除原因' : '该条的隐藏原因'"
            />
          </template>
        </el-table-column>
      </el-table>

      <!-- 任务执行进度 -->
      <div v-if="running" class="batch-handle__progress">
        <el-progress :percentage="progress" :stroke-width="10" />
        <div class="batch-handle__progress-text">任务执行中，请勿关闭弹窗…</div>
      </div>

      <!-- 任务结果：成功 / 失败条数与失败原因 -->
      <div v-if="taskResult" class="batch-handle__result">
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
          class="batch-handle__failures"
        >
          <el-table-column prop="id" label="ID" width="80" />
          <el-table-column prop="name" label="关联歌曲" min-width="140" />
          <el-table-column prop="reason" label="失败原因" min-width="220" />
        </el-table>
        <div v-if="taskResult.failureFileUrl" class="batch-handle__hint">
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
        :type="action === 'delete' ? 'danger' : 'primary'"
        :loading="running"
        :disabled="reasonIncomplete || rows.length === 0 || !!taskResult"
        @click="handleSubmit"
      >
        {{ taskResult ? '已完成' : action === 'delete' ? '确认删除' : '确认隐藏' }}
      </el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
// ElMessage 在模板的 before-close 闭包中使用，auto-import 不覆盖模板作用域，需显式导入
import { ElMessage, ElMessageBox } from 'element-plus'
import { batchDelete, batchHide } from '@/api/comment'
import type { Comment, CommentTaskStatus } from '@/views/comment/types'
import { COMMENT_STATUS_META, handleDenyReason } from '@/views/comment/constants'
import { useCommentTaskPolling } from '@/views/comment/composables/useCommentTaskPolling'
import { errorText } from '@/views/comment/utils'

/**
 * 批量处理确认弹窗：展示影响条数与异常项预览；支持"统一原因 / 按条填写原因"
 * 两种模式（原因必填）；提交前二次确认（删除模式明确提示不可恢复）；
 * 异步任务执行中展示进度，完成后展示成功 / 失败条数与失败原因。
 */
const props = defineProps<{
  /** 勾选的评论行 */
  rows: Comment[]
  /** hide 批量隐藏 / delete 批量删除（不可恢复） */
  action: 'hide' | 'delete'
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 任务完成（无论部分失败），父组件刷新列表与队列数量 */
  success: []
}>()

// ---------- 异常项预览 ----------

/** 将被跳过的异常项：状态机不允许该操作 */
const abnormalRows = computed(() =>
  props.rows.filter((row) => handleDenyReason({ commentStatus: row.commentStatus }, props.action) !== null),
)

const abnormalReason = (row: Comment): string =>
  handleDenyReason({ commentStatus: row.commentStatus }, props.action) ?? ''

// ---------- 原因填写模式 ----------

const reasonMode = ref<'uniform' | 'perItem'>('uniform')
const uniformReason = ref('')
/** 按条填写：id -> 原因 */
const perItemReasons = ref<Record<number, string>>({})

/** 组装提交明细 */
function buildItems(): Array<{ id: number; reason: string }> {
  return props.rows.map((row) => ({
    id: row.id,
    reason: reasonMode.value === 'uniform' ? uniformReason.value : (perItemReasons.value[row.id] ?? ''),
  }))
}

/** 原因完整性校验（统一模式校验统一原因；按条模式校验每行） */
const reasonIncomplete = computed(() => {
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

const { progress, running, start } = useCommentTaskPolling()
const taskResult = ref<CommentTaskStatus | null>(null)

async function handleSubmit(): Promise<void> {
  if (props.rows.length === 0) return
  // 二次确认：说明影响条数与将被跳过的异常项；删除模式明确提示不可恢复
  try {
    await ElMessageBox.confirm(
      `将批量${props.action === 'delete' ? '删除（不可恢复！）' : '隐藏'}选中的 ${props.rows.length} 条评论${
        abnormalRows.value.length > 0
          ? `，其中 ${abnormalRows.value.length} 条不满足条件将被跳过`
          : ''
      }。确定执行吗？`,
      '批量处理二次确认',
      {
        type: props.action === 'delete' ? 'error' : 'warning',
        confirmButtonText: props.action === 'delete' ? '确定删除' : '确定隐藏',
        cancelButtonText: '再想想',
      },
    )
  } catch {
    return
  }
  try {
    const payload = { action: props.action, items: buildItems() }
    const { taskId } = (
      props.action === 'delete' ? await batchDelete(payload) : await batchHide(payload)
    ) as { taskId: string }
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
.batch-handle {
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