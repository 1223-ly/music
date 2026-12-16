<template>
  <div class="app-container">
    <el-card class="page-card">
      <SearchForm :model="filters">
        <el-form-item label="用户 ID">
          <el-input
            v-model.trim="filters.id"
            placeholder="精确或模糊匹配"
            clearable
            style="width: 140px"
            @keyup.enter="tableRef?.refresh(true)"
          />
        </el-form-item>
        <el-form-item label="昵称">
          <el-input
            v-model.trim="filters.nickname"
            placeholder="昵称模糊搜索"
            clearable
            style="width: 160px"
            @keyup.enter="tableRef?.refresh(true)"
          />
        </el-form-item>
        <el-form-item label="手机号">
          <el-input
            v-model.trim="filters.mobileLast4"
            placeholder="后四位精确匹配"
            clearable
            maxlength="4"
            style="width: 140px"
            @keyup.enter="tableRef?.refresh(true)"
          />
        </el-form-item>
        <el-form-item label="注册时间">
          <el-date-picker
            v-model="filters.registerRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 250px"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 110px">
            <el-option
              v-for="(meta, status) in USER_STATUS_META"
              :key="status"
              :label="meta.label"
              :value="Number(status)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="分群">
          <el-select
            v-model="filters.segment"
            placeholder="全部分群"
            clearable
            style="width: 130px"
          >
            <el-option
              v-for="item in SEGMENTS"
              :key="item.key"
              :label="item.label"
              :value="item.key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="风险标记">
          <el-select v-model="filters.riskType" placeholder="全部" clearable style="width: 130px">
            <el-option
              v-for="item in RISK_RULES"
              :key="item.type"
              :label="item.label"
              :value="item.type"
            />
          </el-select>
        </el-form-item>
      </SearchForm>

      <!-- 数据范围权限标注 -->
      <div v-if="partialData" class="user-list__scope">
        <el-tag type="warning" size="small">当前为部分数据视图</el-tag>
        <span>仅显示当前账号数据范围内可见的用户</span>
      </div>

      <BatchActionBar
        :selected="selectedRows"
        @refresh="tableRef?.refresh(false)"
        @clear-selection="tableRef?.clearSelection()"
      />

      <DataTable
        ref="tableRef"
        :columns="columns"
        :fetch="fetchPage"
        :params="{ ...filters }"
        selection
        @selection-change="selectedRows = $event as UserListItem[]"
      >
        <template #toolbar>
          <!-- 导出：权限控制，默认脱敏；明文需单独高权限 -->
          <el-dropdown v-if="canExport" trigger="click" @command="handleExport">
            <el-button type="primary" :loading="exporting">导出数据</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="masked">脱敏导出</el-dropdown-item>
                <el-dropdown-item v-if="canExportPlain" command="plain"
                  >明文导出（高权限）</el-dropdown-item
                >
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>

        <!-- 手机号默认脱敏；有权限者可查看明文（后端记录审计） -->
        <template #mobile="{ row }">
          <span>{{ row.mobile }}</span>
        </template>

        <template #status="{ row }">
          <StatusTag :status="row.status" />
        </template>

        <template #risks="{ row }">
          <RiskTag :risks="row.risks" />
        </template>

        <template #registerTime="{ row }">{{ formatDateTime(row.registerTime) }}</template>
        <template #lastLoginTime="{ row }">{{ formatDateTime(row.lastLoginTime) }}</template>

        <!-- 行操作按状态机动态渲染：正常⇄禁用；正常/禁用→封禁；封禁→解封；注销仅可查看 -->
        <template #actions="{ row }">
          <el-button link type="primary" @click="goDetail(row as UserListItem)">详情</el-button>
          <el-button
            v-if="row.status === 1 || row.status === 2"
            link
            :type="row.status === 1 ? 'warning' : 'success'"
            @click="toggleStatus(row as UserListItem)"
          >
            {{ row.status === 1 ? '禁用' : '启用' }}
          </el-button>
          <el-button
            v-if="row.status === 1 || row.status === 2"
            link
            type="danger"
            @click="openBan(row as UserListItem)"
          >
            封禁
          </el-button>
          <el-button
            v-if="row.status === 3"
            link
            type="success"
            @click="openUnban(row as UserListItem)"
          >
            解封
          </el-button>
        </template>

        <!-- 空状态：提供"重置筛选"引导 -->
        <template #empty>
          <el-empty description="没有符合条件的用户" :image-size="80">
            <el-button type="primary" @click="handleResetFilters">重置筛选</el-button>
          </el-empty>
        </template>
      </DataTable>
    </el-card>

    <BanDialog v-model="banDialogVisible" :user="banTarget" @success="onBanSuccess" />
    <UnbanDialog v-model="unbanDialogVisible" :user="unbanTarget" @success="onUnbanSuccess" />
  </div>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElNotification } from 'element-plus'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import { exportTask, exportUsers, retrieve, updateStatus } from '@/api/modules/user'
import type { UserExportTaskStatus, UserListItem, UserStatusType } from '@/types/user'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'
import BatchActionBar from '@/views/user/components/BatchActionBar.vue'
import BanDialog from '@/views/user/components/BanDialog.vue'
import RiskTag from '@/views/user/components/RiskTag.vue'
import StatusTag from '@/views/user/components/StatusTag.vue'
import UnbanDialog from '@/views/user/components/UnbanDialog.vue'
import { RISK_RULES, SEGMENTS, USER_STATUS_META } from '@/views/user/constants'

defineOptions({ name: 'UserList' })

const route = useRoute()
const router = useRouter()

// ---------- 下钻 query 预填（分群页/外部入口）：setup 阶段执行，避免表格二次加载 ----------

const filters = reactive({
  id: '',
  nickname: '',
  mobileLast4: '',
  registerRange: undefined as [string, string] | undefined,
  status: undefined as UserStatusType | undefined,
  segment: '',
  riskType: '',
})

if (typeof route.query.id === 'string') filters.id = route.query.id
if (typeof route.query.segment === 'string') filters.segment = route.query.segment
if (typeof route.query.riskType === 'string') filters.riskType = route.query.riskType
if (typeof route.query.status === 'string' && route.query.status) {
  filters.status = Number(route.query.status) as UserStatusType
}

// ---------- 表格 ----------

/** 数据范围权限标注（取最近一次请求的响应） */
const partialData = ref(false)

const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)

const columns = ref<DataTableColumn[]>([
  { prop: 'id', label: '用户 ID', width: 90 },
  { prop: 'nickname', label: '昵称', minWidth: 110 },
  { prop: 'mobile', label: '手机号', minWidth: 130, slot: 'mobile' },
  { prop: 'status', label: '账号状态', width: 90, slot: 'status' },
  { prop: 'risks', label: '风险标记', width: 90, slot: 'risks' },
  { prop: 'registerTime', label: '注册时间', sortable: true, minWidth: 160, slot: 'registerTime' },
  {
    prop: 'lastLoginTime',
    label: '最近登录',
    sortable: true,
    minWidth: 160,
    slot: 'lastLoginTime',
  },
  { label: '操作', width: 190, fixed: 'right', slot: 'actions' },
])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<UserListItem>> {
  const { registerRange, ...rest } = query as { registerRange?: [string, string] } & Record<
    string,
    unknown
  >
  const result = (await retrieve({
    ...rest,
    ...(registerRange ? { registerStart: registerRange[0], registerEnd: registerRange[1] } : {}),
  })) as PageResult<UserListItem> & { partialData: boolean }
  partialData.value = result.partialData
  return result
}

// ---------- 导出（异步任务 + 轮询） ----------

const canExport = hasPermission('user:export')
const canExportPlain = hasPermission('user:mobile:plain')

const exportTimers = new Set<number>()
const exporting = ref(false)

function pollExport(taskId: string): void {
  const startAt = Date.now()
  const timer = window.setInterval(async () => {
    try {
      const task: UserExportTaskStatus = await exportTask(taskId)
      if (task.status === 'success') {
        stop()
        ElNotification({
          title: '导出完成',
          message: '报表已生成，可在任务中心下载',
          type: 'success',
          duration: 10_000,
        })
        if (task.fileUrl) window.open(task.fileUrl, '_blank')
      } else if (task.status === 'failed') {
        stop()
        ElNotification({
          title: '导出失败',
          message: task.failureReason ?? '未知原因',
          type: 'error',
        })
      } else if (Date.now() - startAt > 60_000) {
        stop()
        ElMessage.info('导出任务处理时间较长，请稍后在任务中心查看')
      }
    } catch {
      stop()
      ElMessage.error('导出任务状态查询失败，请到任务中心查看')
    }
  }, 1500)
  exportTimers.add(timer)

  function stop(): void {
    window.clearInterval(timer)
    exportTimers.delete(timer)
  }
}

/** 当前筛选条件（导出审计记录数据范围用） */
function exportQuery(): Record<string, unknown> {
  const { registerRange, ...rest } = filters
  return {
    ...rest,
    ...(registerRange ? { registerStart: registerRange[0], registerEnd: registerRange[1] } : {}),
  }
}

async function handleExport(command: string | number | object): Promise<void> {
  if (exporting.value) return
  const plain = command === 'plain'
  await ElMessageBox.confirm(
    plain
      ? '将以明文方式导出当前筛选的用户数据（含完整手机号）。该操作需要高权限并记录审计日志，确定继续吗？'
      : '将以脱敏方式导出当前筛选的用户数据，导出行为将记录审计日志。确定执行吗？',
    plain ? '明文导出确认' : '导出确认',
    { type: 'warning', confirmButtonText: '导出', cancelButtonText: '取消' },
  )
  exporting.value = true
  try {
    const { taskId } = (await exportUsers({
      query: exportQuery(),
      plain,
    })) as { taskId: string }
    ElMessage.success('导出任务已提交，可在任务中心查看进度')
    pollExport(taskId)
  } finally {
    // 提交失败时静默请求的报错由 ElMessage 兜底提示（BizError 已带后端文案）
    exporting.value = false
  }
}

// ---------- 状态操作（状态机：根据当前状态动态渲染） ----------

const banTarget = ref<UserListItem | null>(null)
const unbanTarget = ref<UserListItem | null>(null)
const banDialogVisible = ref(false)
const unbanDialogVisible = ref(false)

function goDetail(row: UserListItem): void {
  void router.push({ path: '/user/detail', query: { id: row.id } })
}

/** 重复封禁前置校验：封禁中的用户提示到期时间，不再打开弹窗 */
function openBan(row: UserListItem): void {
  if (row.status === 3) {
    ElMessage.warning(`该用户已在封禁中，到期时间 ${row.banEndTime ?? '永久'}`)
    return
  }
  banTarget.value = row
  banDialogVisible.value = true
}

function openUnban(row: UserListItem): void {
  unbanTarget.value = row
  unbanDialogVisible.value = true
}

/** 启用/禁用：原因必填 + 二次确认 */
async function toggleStatus(row: UserListItem): Promise<void> {
  const action = row.status === 1 ? '禁用' : '启用'
  const { value } = await ElMessageBox.prompt(
    `将${action}用户「${row.nickname}」，操作原因（必填，记入操作日志）：`,
    `${action}确认`,
    {
      inputValidator: (input: string) => (input.trim() ? true : '操作原因必填'),
      confirmButtonText: `确定${action}`,
      cancelButtonText: '取消',
      type: 'warning',
    },
  )
  const next: UserStatusType = row.status === 1 ? 2 : 1
  await updateStatus({ id: row.id, status: next, reason: value.trim() })
  ElMessage.success(`已${action}，操作已记录`)
  tableRef.value?.refresh(false)
}

function onBanSuccess(): void {
  tableRef.value?.refresh(false)
}

function onUnbanSuccess(): void {
  tableRef.value?.refresh(false)
}

const selectedRows = ref<UserListItem[]>([])

/** 空状态引导：清空全部筛选并重新查询 */
function handleResetFilters(): void {
  Object.assign(filters, {
    id: '',
    nickname: '',
    mobileLast4: '',
    registerRange: undefined,
    status: undefined,
    segment: '',
    riskType: '',
  })
  tableRef.value?.refresh(true)
}
</script>
<style scoped lang="scss">
.user-list__scope {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>