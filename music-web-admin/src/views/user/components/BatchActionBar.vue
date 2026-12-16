<template>
  <div v-if="selected.length > 0" class="batch-bar">
    <span class="batch-bar__info">已选 {{ selected.length }} 个用户</span>
    <el-button v-if="canOperate" :icon="PriceTag" :disabled="submitting" @click="handleTags">
      批量打标签
    </el-button>
    <el-button v-if="canOperate" :icon="CircleClose" :disabled="submitting" @click="handleDisable">
      批量禁用
    </el-button>
    <el-button v-if="canExport" :icon="Download" :disabled="submitting" @click="handleExport">
      批量导出
    </el-button>
  </div>
</template>
<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { ElNotification } from 'element-plus'
import { PriceTag, CircleClose, Download } from '@element-plus/icons-vue'
import { batchDisable, batchTags, batchTask, exportTask, exportUsers } from '@/api/modules/user'
import { hasPermission } from '@/composables/permission'
import type { BatchTaskStatus, UserExportTaskStatus, UserListItem } from '@/types/user'

/**
 * 批量操作栏：多选后展示。批量打标签 / 批量禁用 / 批量导出。
 * 敏感操作先弹确认（展示影响数量 + 原因输入），提交为异步任务并轮询：
 * 完成后通知成功/失败数，失败可下载失败明细（CSV）。
 */
const props = defineProps<{
  selected: UserListItem[]
}>()

const emit = defineEmits<{
  /** 任务完成后刷新列表 */
  refresh: []
  /** 清空勾选 */
  clearSelection: []
}>()

// 批量任务轮询节奏（与任务中心约定一致）
const POLL_INTERVAL = 1500
const POLL_TIMEOUT = 60_000

const canOperate = hasPermission('user:operate')
const canExport = hasPermission('user:export')

const submitting = ref(false)

// 轮询定时器统一清理，避免离开页面后继续轮询
const timers = new Set<number>()

onUnmounted(() => {
  timers.forEach((timer) => window.clearInterval(timer))
  timers.clear()
})

/** 通用任务轮询：完成回调 / 超时提示到任务中心 */
function poll<T extends { status: string }>(
  taskId: string,
  fetcher: () => Promise<T>,
  onDone: (task: T) => void,
): void {
  const startAt = Date.now()
  const timer = window.setInterval(async () => {
    try {
      const task = await fetcher()
      if (task.status === 'success') {
        stop()
        onDone(task)
      } else if (task.status === 'failed') {
        stop()
        ElMessage.error('任务执行失败，请到任务中心查看原因')
      } else if (Date.now() - startAt > POLL_TIMEOUT) {
        stop()
        ElMessage.info('任务处理时间较长，请稍后在任务中心查看')
      }
    } catch {
      stop()
      ElMessage.error('任务状态查询失败，请到任务中心查看')
    }
  }, POLL_INTERVAL)
  timers.add(timer)

  function stop(): void {
    window.clearInterval(timer)
    timers.delete(timer)
  }
}

function ids(): number[] {
  return props.selected.map((item) => item.id)
}

function clearAndRefresh(): void {
  emit('refresh')
  emit('clearSelection')
}

/** 批量打标签：输入标签（逗号分隔）→ 确认影响数量 → 异步任务 */
async function handleTags(): Promise<void> {
  const { value } = await ElMessageBox.prompt('多个标签用中文或英文逗号分隔', '批量打标签', {
    inputPlaceholder: '如：高活跃, 付费会员',
    inputValidator: (input: string) => (input.trim() ? true : '请输入至少一个标签'),
    confirmButtonText: '下一步',
  })
  const tags = value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
  await ElMessageBox.confirm(
    `将为选中的 ${props.selected.length} 个用户添加标签「${tags.join('、')}」，确定执行吗？`,
    '批量打标签确认',
    { type: 'warning', confirmButtonText: '执行', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    const { taskId } = (await batchTags({ ids: ids(), tags })) as { taskId: string }
    ElMessage.success('批量任务已提交，可在任务中心查看进度')
    poll<BatchTaskStatus>(
      taskId,
      () => batchTask(taskId),
      (task) => {
        notifyBatchResult(task)
        clearAndRefresh()
      },
    )
  } finally {
    submitting.value = false
  }
}

/** 批量禁用：原因必填 → 确认影响数量 → 异步任务 */
async function handleDisable(): Promise<void> {
  const { value } = await ElMessageBox.prompt('操作原因（必填，将记入操作日志）', '批量禁用', {
    inputPlaceholder: '如：涉嫌批量营销',
    inputValidator: (input: string) => (input.trim() ? true : '操作原因必填'),
    confirmButtonText: '下一步',
  })
  await ElMessageBox.confirm(
    `将禁用选中的 ${props.selected.length} 个用户，禁用后无法登录。确定执行吗？`,
    '批量禁用确认',
    { type: 'warning', confirmButtonText: '执行禁用', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    const { taskId } = (await batchDisable({ ids: ids(), reason: value.trim() })) as {
      taskId: string
    }
    ElMessage.success('批量任务已提交，可在任务中心查看进度')
    poll<BatchTaskStatus>(
      taskId,
      () => batchTask(taskId),
      (task) => {
        notifyBatchResult(task)
        clearAndRefresh()
      },
    )
  } finally {
    submitting.value = false
  }
}

/** 批量导出：默认脱敏（明文导出走列表页导出入口，需更高权限） */
async function handleExport(): Promise<void> {
  await ElMessageBox.confirm(
    `将以脱敏方式导出选中的 ${props.selected.length} 个用户，导出行为将记录审计日志。确定执行吗？`,
    '批量导出确认',
    { type: 'warning', confirmButtonText: '导出', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    const { taskId } = (await exportUsers({ query: {}, plain: false, ids: ids() })) as {
      taskId: string
    }
    ElMessage.success('导出任务已提交，可在任务中心查看进度')
    poll<UserExportTaskStatus>(
      taskId,
      () => exportTask(taskId),
      (task) => {
        ElNotification({
          title: '导出完成',
          message: '报表已生成，可在任务中心下载',
          type: 'success',
          duration: 10_000,
        })
        if (task.fileUrl) window.open(task.fileUrl, '_blank')
      },
    )
  } finally {
    submitting.value = false
  }
}

/** 任务完成通知：成功/失败数 + 失败明细下载 */
function notifyBatchResult(task: BatchTaskStatus): void {
  if (task.failCount === 0) {
    ElNotification({
      title: '批量任务完成',
      message: `全部成功，共 ${task.successCount} 个用户`,
      type: 'success',
    })
    return
  }
  ElNotification({
    title: '批量任务完成（部分失败）',
    message: `成功 ${task.successCount}，失败 ${task.failCount}，可下载失败明细`,
    type: 'warning',
    duration: 15_000,
    onClick: () => {
      if (task.failureFileUrl) window.open(task.failureFileUrl, '_blank')
    },
  })
}
</script>
<style scoped lang="scss">
.batch-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  padding: 8px 12px;
  margin-bottom: 12px;
  background: var(--el-color-primary-light-9);
  border-radius: 6px;

  &__info {
    font-size: 13px;
    color: var(--el-color-primary);
  }
}
</style>