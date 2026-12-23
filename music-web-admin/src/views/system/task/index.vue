<template>
  <div class="app-container task-center">
    <el-card class="page-card">
      <div class="flex-between mb-12">
        <span class="text-secondary">查看导入、导出、批量审核和数据统计任务的执行状态；失败任务可重试（次数由后端控制）</span>
        <el-button :icon="Refresh" :loading="refreshing" @click="refreshAll">刷新</el-button>
      </div>

      <!-- 进行中任务：登记表驱动，页面统一轮询详情回填进度 -->
      <el-empty
        v-if="tasksStore.entries.length === 0"
        description="暂无进行中任务（新提交的导出/导入任务会出现在这里）"
        :image-size="70"
      />
      <div v-else class="task-center__running">
        <div v-for="entry in tasksStore.entries" :key="entry.taskId" class="task-center__running-item">
          <div class="task-center__running-head">
            <span class="task-center__running-name">{{ entry.name }}</span>
            <span class="task-center__running-id">{{ entry.taskId }}</span>
          </div>
          <el-progress
            :percentage="progressMap[entry.taskId] ?? 0"
            :stroke-width="8"
            :status="progressMap[entry.taskId] === 100 ? 'success' : undefined"
          />
        </div>
      </div>
    </el-card>

    <el-card class="page-card task-center__history">
      <div class="flex-between mb-12">
        <span class="task-center__section-title">任务历史</span>
        <div class="task-center__filters">
          <el-select v-model="status" size="default" style="width: 130px" clearable placeholder="全部状态">
            <el-option v-for="item in STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <el-select v-model="taskType" size="default" style="width: 130px" clearable placeholder="全部类型">
            <el-option v-for="item in TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
      </div>

      <!-- 检索错误提示：DataTable.fetch 内自捕获（其 load 不 catch），错误时返回空页并在卡片头部提示 -->
      <el-alert v-if="listError" :title="listError" type="error" :closable="false" class="mb-12" />

      <DataTable
        :columns="columns"
        :fetch="fetchTasks"
        :params="{ status, type: taskType }"
        :row-class-name="rowClassName"
      >
        <template #type="{ row }">
          <el-tag size="small" effect="plain">{{ TYPE_LABELS[row.type as AsyncTaskType] }}</el-tag>
        </template>
        <template #status="{ row }">
          <el-tag :type="STATUS_TAG_TYPES[row.status as AsyncTaskStatus]" size="small" disable-transitions>
            {{ STATUS_LABELS[row.status as AsyncTaskStatus] }}
          </el-tag>
        </template>
        <template #progress="{ row }">
          <el-progress
            v-if="row.status === 'processing' || row.status === 'pending'"
            :percentage="row.progress"
            :stroke-width="8"
          />
          <span v-else-if="row.status === 'failed'" class="task-center__fail">{{ row.failureReason ?? '-' }}</span>
          <span v-else>-</span>
        </template>
        <template #fileUrl="{ row }">
          <el-link
            v-if="row.fileUrl"
            type="primary"
            :underline="false"
            @click="download(row as AsyncTaskItem)"
          >
            下载
          </el-link>
          <span v-else>-</span>
        </template>
        <template #actions="{ row }">
          <el-button
            v-if="row.status === 'success'"
            link
            type="primary"
            @click="handleRefresh(row as AsyncTaskItem)"
          >
            续期链接
          </el-button>
          <el-button
            v-if="row.status === 'failed' && row.retryLeft > 0"
            v-permission="'system:task:retry'"
            link
            type="warning"
            @click="handleRetry(row as AsyncTaskItem)"
          >
            重试（{{ row.retryLeft }}）
          </el-button>
          <span
            v-if="row.status === 'failed' && row.retryLeft <= 0"
            class="task-center__no-retry"
          >
            无重试次数
          </span>
        </template>
        <template #empty>
          <el-empty description="暂无任务记录" :image-size="60" />
        </template>
      </DataTable>
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElNotification } from 'element-plus'
import {
  taskDetail,
  taskList,
  taskRefresh,
  type AsyncTaskItem,
  type AsyncTaskStatus,
  type AsyncTaskType,
} from '@/api/modules/system/task'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import DataTable from '@/components/DataTable/index.vue'
import { useTasksStore } from '@/stores/modules/tasks'
import { useAsyncTask } from '@/composables/useAsyncTask'
import { confirmAction } from '@/utils/confirm'
import { formatDateTime } from '@/utils/format'

defineOptions({ name: 'SystemTask' })

const tasksStore = useTasksStore()

// ---------- 筛选：状态 + 类型（DataTable.params 深监听，变化自动回第一页） ----------
const status = ref<AsyncTaskStatus | ''>('')
const taskType = ref<AsyncTaskType | ''>('')

const STATUS_OPTIONS: Array<{ label: string; value: AsyncTaskStatus }> = [
  { label: '进行中', value: 'processing' },
  { label: '已成功', value: 'success' },
  { label: '已失败', value: 'failed' },
]

const TYPE_OPTIONS: Array<{ label: string; value: AsyncTaskType }> = [
  { label: '导出', value: 'export' },
  { label: '导入', value: 'import' },
  { label: '批量审核', value: 'audit' },
  { label: '数据统计', value: 'report' },
]

const TYPE_LABELS: Record<AsyncTaskType, string> = {
  export: '导出',
  import: '导入',
  audit: '批量审核',
  report: '数据统计',
}

const STATUS_LABELS: Record<AsyncTaskStatus, string> = {
  pending: '等待中',
  processing: '进行中',
  success: '已成功',
  failed: '已失败',
}

const STATUS_TAG_TYPES: Record<AsyncTaskStatus, 'info' | 'primary' | 'success' | 'danger'> = {
  pending: 'info',
  processing: 'primary',
  success: 'success',
  failed: 'danger',
}

// ---------- 历史列表：DataTable 服务端分页；fetch 内自捕获错误 ----------
const listError = ref('')

async function fetchTasks(query: Record<string, unknown>): Promise<PageResult<AsyncTaskItem>> {
  listError.value = ''
  try {
    return await taskList({
      status: status.value || undefined,
      type: taskType.value || undefined,
      pageNum: Number(query.pageNum ?? 1),
      pageSize: Number(query.pageSize ?? 10),
      sortField: query.sortField as string | undefined,
      sortOrder: query.sortOrder as 'ASC' | 'DESC' | undefined,
    })
  } catch {
    listError.value = '任务列表加载失败，请稍后重试'
    return { list: [], total: 0 }
  }
}

const columns: DataTableColumn[] = [
  { prop: 'name', label: '任务名', minWidth: 200 },
  { prop: 'type', label: '类型', width: 96, slot: 'type' },
  { prop: 'status', label: '状态', width: 92, slot: 'status' },
  { prop: 'progress', label: '进度 / 失败原因', minWidth: 220, slot: 'progress' },
  { prop: 'operator', label: '操作人', width: 100 },
  { prop: 'createdAt', label: '创建时间', width: 160, sortable: true, formatter: (row) => formatDateTime((row as AsyncTaskItem).createdAt) },
  { prop: 'finishedAt', label: '完成时间', width: 160, formatter: (row) => formatDateTime((row as AsyncTaskItem).finishedAt) },
  { prop: 'fileUrl', label: '文件', width: 90, slot: 'fileUrl' },
  { prop: 'actions', label: '操作', width: 130, slot: 'actions' },
]

/** failed 行浅红底提示（样式见底部 :deep） */
function rowClassName({ row }: { row: Record<string, unknown> }): string {
  return row.status === 'failed' ? 'task-failed-row' : ''
}

// ---------- 进行中任务的统一轮询：遍历登记表回填进度，终态移出并通知 ----------

const progressMap = ref<Record<string, number>>({})
let pollTimer: number | null = null

async function pollRunningTasks(): Promise<void> {
  if (tasksStore.entries.length === 0) return
  await Promise.all(
    tasksStore.entries.map(async (entry) => {
      try {
        const task = await taskDetail(entry.taskId)
        progressMap.value[entry.taskId] = task.progress
        tasksStore.update(task)
        if (task.status === 'success') {
          tasksStore.remove(entry.taskId)
          delete progressMap.value[entry.taskId]
          ElNotification({
            title: '任务完成',
            message: `${task.name}已生成，正在打开下载`,
            type: 'success',
            duration: 10_000,
          })
          if (task.fileUrl) window.open(task.fileUrl, '_blank')
        } else if (task.status === 'failed') {
          tasksStore.remove(entry.taskId)
          delete progressMap.value[entry.taskId]
          ElNotification({
            title: '任务失败',
            message: `${task.name}：${task.failureReason ?? '未知原因，可在下方历史列表重试'}`,
            type: 'error',
          })
        }
      } catch {
        // 单个任务查询失败不阻断其余任务轮询，下个周期重试
      }
    }),
  )
}

onMounted(() => {
  pollTimer = window.setInterval(() => void pollRunningTasks(), 2000)
})

onUnmounted(() => {
  if (pollTimer !== null) window.clearInterval(pollTimer)
})

// ---------- 操作：下载 / 续期 / 重试 ----------

function download(task: AsyncTaskItem): void {
  window.open(task.fileUrl ?? '', '_blank')
}

/** 续期：对成功任务换取新签名 URL 并直接打开（旧链接过期时使用） */
async function handleRefresh(task: AsyncTaskItem): Promise<void> {
  try {
    const { fileUrl } = await taskRefresh(task.taskId)
    window.open(fileUrl, '_blank')
  } catch {
    ElMessage.error('下载链接续期失败，请稍后重试')
  }
}

const refreshing = computed(() => tasksStore.entries.length > 0)

function refreshAll(): void {
  void pollRunningTasks()
  // 历史列表由 DataTable params 未变时不自动刷新：通过重新触发 fetch（临时改 params 不优雅，改为直接调用）
  void fetchTasks({ pageNum: 1, pageSize: 10 })
}

/** 重试：二次确认（沿用统一封装，权限前置 + 确认），成功后任务重新进入上方进行中列表 */
const { retry } = useAsyncTask({ name: '任务重试', submit: async () => ({ taskId: '' }) })

async function handleRetry(task: AsyncTaskItem): Promise<void> {
  await confirmAction(
    {
      title: '重试任务',
      message: `确定重试「${task.name}」吗？重试将从断点重新执行，剩余次数 ${task.retryLeft} 次。`,
      confirmButtonText: '确认重试',
      permission: 'system:task:retry',
    },
    () => retry(task),
  )
}

// 状态/类型筛选变化时 DataTable 自动刷新（params 深监听），无需额外 watch
watch([status, taskType], () => {
  listError.value = ''
})
</script>
<style scoped lang="scss">
.task-center {
  &__running {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__running-item {
    padding: 12px 16px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  &__running-head {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 8px;
  }

  &__running-name {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__running-id {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__history {
    margin-top: 16px;
  }

  &__section-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__filters {
    display: flex;
    gap: 12px;
  }

  &__fail {
    font-size: 12px;
    color: var(--el-color-danger);
  }

  &__no-retry {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  :deep(.task-failed-row td.el-table__cell) {
    background: var(--el-color-danger-light-9);
  }
}
</style>
