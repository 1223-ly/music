<template>
  <div class="app-container">
    <!-- 页面头部：标题 + 说明 + 主操作 -->
    <el-card class="page-card playlist-header">
      <div class="playlist-header__row">
        <div>
          <h2 class="playlist-header__title">歌单管理</h2>
          <div class="playlist-header__desc">
            歌单全生命周期管理：列表查询、审核、精选推荐与排期、质量检查、批量审核、举报处理、运营统计
          </div>
        </div>
        <div class="playlist-header__actions">
          <el-button v-if="canOperate" type="primary" :icon="Plus" @click="openCreate">
            新增平台歌单
          </el-button>
          <el-button v-if="canFeature" :icon="Promotion" @click="scheduleVisible = true">
            精选位排期管理
          </el-button>
        </div>
      </div>
    </el-card>

    <el-card class="page-card mt-12">
      <PlaylistFilter :model="filters" @search="onSearch" />

      <!-- 操作栏：批量操作 + 已选条数 -->
      <div class="playlist-toolbar">
        <template v-if="selectedRows.length > 0">
          <span class="playlist-toolbar__count">已选 {{ selectedRows.length }} 个歌单</span>
          <template v-if="canOperate && !taskRunning">
            <el-button size="small" type="success" plain :icon="Promotion" @click="openBatchAudit('approved')">
              批量通过
            </el-button>
            <el-button size="small" type="danger" plain @click="openBatchAudit('rejected')">
              批量驳回
            </el-button>
            <el-button size="small" type="warning" plain @click="handleBatchOffline">
              批量下架
            </el-button>
          </template>
        </template>
        <span v-else class="playlist-toolbar__tip">勾选歌单后可进行批量操作</span>
        <div class="playlist-toolbar__right">
          <el-button
            size="small"
            :icon="Refresh"
            disabled
            title="批量操作执行中"
            v-if="taskRunning && selectedRows.length > 0"
          >
            任务执行中…
          </el-button>
          <el-button size="small" :icon="Download" @click="handleExport">导出</el-button>
          <el-button size="small" :icon="Refresh" @click="refresh(false)">刷新</el-button>
        </div>
      </div>

      <PlaylistTable
        ref="tableRef"
        :fetch="fetchPage"
        :params="{ ...filters }"
        @action="onRowAction"
        @selection-change="selectedRows = $event"
      />
    </el-card>

    <!-- 详情抽屉 -->
    <PlaylistDetailDrawer
      ref="detailRef"
      v-model="detailVisible"
      :playlist-id="detailId"
      :initial-tab="detailTab"
      @handle-report="
        (report) => {
          reportRecord = report
          reportVisible = true
        }
      "
      @action="
        (action, playlist) => {
          if (action === 'audit') {
            auditPlaylist = playlist
            auditVisible = true
          } else if (action === 'feature') {
            featurePlaylist = playlist
            featureVisible = true
          }
        }
      "
    />

    <!-- 业务弹窗 -->
    <AuditDialog v-model="auditVisible" :playlist="auditPlaylist" @success="onMutateSuccess" />
    <FeatureDialog v-model="featureVisible" :playlist="featurePlaylist" @success="onMutateSuccess" />
    <QualityCheckDialog v-model="qualityVisible" :playlist="qualityPlaylist" />
    <BatchAuditDialog
      v-model="batchAuditVisible"
      :rows="selectedRows"
      :result="batchAuditResult"
      @success="refresh(false)"
    />
    <ReportHandleDialog v-model="reportVisible" :report="reportRecord" @success="onMutateSuccess" />
    <ScheduleManageDialog v-model="scheduleVisible" @changed="onScheduleChanged" />

    <!-- 新增平台歌单 -->
    <el-dialog
      v-model="createVisible"
      title="新增平台歌单"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="90px">
        <el-form-item label="歌单名称" prop="name">
          <el-input v-model.trim="createForm.name" maxlength="30" placeholder="请输入歌单名称" />
        </el-form-item>
        <el-form-item label="歌单类型" prop="playlistType">
          <el-select v-model="createForm.playlistType" style="width: 200px">
            <el-option v-for="item in PLAYLIST_TYPE_OPTIONS" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="简介" prop="description">
          <el-input
            v-model.trim="createForm.description"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="歌单简介（质量检查要求不少于 10 字）"
          />
        </el-form-item>
      </el-form>
      <div class="playlist-toolbar__tip playlist-create__tip">
        平台歌单创建后进入待审核流程，初始预置 5 首上架歌曲，可在详情中维护。
      </div>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreate">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Plus, Refresh, Download, Promotion } from '@element-plus/icons-vue'
import { ElNotification } from 'element-plus'
import {
  cancelFeature,
  createPlaylist,
  getPlaylistList,
  offlinePlaylist,
  batchOffline,
  removePlaylist,
  updateDisplay,
} from '@/api/playlist'
import type { Paged, Playlist, PlaylistTaskStatus, ReportRecord } from '@/views/playlist/types'
import { AUDIT_STATUS_META, PLAYLIST_TYPE_OPTIONS, playlistDenyReason } from '@/views/playlist/constants'
import type { PageResult } from '@/types/api'
import { hasPermission } from '@/composables/permission'
import { confirmed, errorText } from '@/views/playlist/utils'
import { usePlaylistTaskPolling } from '@/views/playlist/composables/usePlaylistTaskPolling'
import PlaylistFilter from '@/views/playlist/components/PlaylistFilter.vue'
import PlaylistTable from '@/views/playlist/components/PlaylistTable.vue'
import PlaylistDetailDrawer from '@/views/playlist/components/PlaylistDetailDrawer.vue'
import AuditDialog from '@/views/playlist/components/AuditDialog.vue'
import FeatureDialog from '@/views/playlist/components/FeatureDialog.vue'
import QualityCheckDialog from '@/views/playlist/components/QualityCheckDialog.vue'
import BatchAuditDialog from '@/views/playlist/components/BatchAuditDialog.vue'
import ReportHandleDialog from '@/views/playlist/components/ReportHandleDialog.vue'
import ScheduleManageDialog from '@/views/playlist/components/ScheduleManageDialog.vue'

/**
 * 歌单管理页面入口：只做区块编排、加载调度与事件分发。
 * - 审核 / 展示 / 精选流转规则见 constants.ts，列表按钮与批量操作共用
 * - 批量审核 / 批量下架为异步任务：二次确认（含异常项预览）→ 提交 → 轮询 → 通知
 * - 质量检查存在"错误"的歌单禁止审核通过与设置精选（弹窗内展示检查结果）
 */
defineOptions({ name: 'Playlist' })

// ---------- 权限 ----------

const canOperate = hasPermission('playlist:operate')
const canFeature = hasPermission('playlist:feature')

// ---------- 筛选 ----------

const filters = reactive({
  name: '',
  creator: '',
  playlistType: '',
  songCountMin: undefined as number | undefined,
  songCountMax: undefined as number | undefined,
  auditStatus: '' as Playlist['auditStatus'] | '',
  displayStatus: '' as Playlist['displayStatus'] | '',
  featureStatus: '' as Playlist['featureStatus'] | '',
  reportMin: undefined as number | undefined,
  createTimeRange: undefined as [string, string] | undefined,
})

/** 组装查询参数：跳过空条件，时间范围拆为 start / end */
function buildQuery(): Record<string, unknown> {
  const { createTimeRange, ...rest } = filters
  const query: Record<string, unknown> = { ...rest }
  if (createTimeRange) {
    query.createTimeStart = createTimeRange[0]
    query.createTimeEnd = createTimeRange[1]
  }
  return query
}

const tableRef = ref<InstanceType<typeof PlaylistTable> | null>(null)

/** 最近一次加载的当前页数据（导出用） */
const lastPageRows = ref<Playlist[]>([])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<Playlist>> {
  try {
    const result = (await getPlaylistList({
      ...buildQuery(),
      page: query.pageNum,
      pageSize: query.pageSize,
      sortField: query.sortField,
      sortOrder: query.sortOrder,
    })) as Paged<Playlist>
    lastPageRows.value = result.list
    return result
  } catch (err) {
    // 接口为 silent 模式，区块内自行提示；返回空页让表格落到空状态
    ElMessage.error(errorText(err))
    lastPageRows.value = []
    return { list: [], total: 0 }
  }
}

function refresh(resetPage = false): void {
  tableRef.value?.refresh(resetPage)
  selectedRows.value = []
}

function onSearch(): void {
  // 查询后回到第一页
  refresh(true)
}

// ---------- 多选与批量操作（异步任务） ----------

const selectedRows = ref<Playlist[]>([])

// 任务执行状态直接取自轮询 composable 的 running（单一数据源，避免状态失同步卡住）
const { running: taskRunning, start } = usePlaylistTaskPolling()

/** 提交批量任务并轮询；完成后通知并刷新（running 由 composable 自动复位） */
function runBatchTask(taskId: string, actionLabel: string, describe: (task: PlaylistTaskStatus) => string): void {
  start(taskId, {
    onDone: (task) => {
      const failureText =
        task.failCount > 0
          ? `，失败 ${task.failCount}${task.failures.length > 0 ? `：${task.failures.map((item) => `${item.name}（${item.reason}）`).join('；')}` : ''}`
          : ''
      ElNotification({
        title: `${actionLabel}完成`,
        message: describe(task) + failureText,
        type: task.failCount > 0 ? 'warning' : 'success',
        duration: task.failCount > 0 ? 15_000 : 6000,
      })
      refresh(false)
    },
    onTimeout: () => {
      ElMessage.info('任务处理时间较长，请稍后在任务中心查看结果')
    },
    onError: (message) => {
      ElMessage.error(message)
    },
  })
}

// ---------- 批量审核（弹窗内二次确认 + 进度展示） ----------

const batchAuditVisible = ref(false)
const batchAuditResult = ref<'approved' | 'rejected'>('approved')

/** 勾选中"待审核"的数量（提示用；不满足条件的行由弹窗展示并跳过） */
function openBatchAudit(result: 'approved' | 'rejected'): void {
  batchAuditResult.value = result
  batchAuditVisible.value = true
}

// ---------- 批量下架（统一原因 + 异步任务） ----------

async function handleBatchOffline(): Promise<void> {
  const ids = selectedRows.value.map((row) => row.id)
  // 下架原因必填：用 prompt 收集并前端校验
  let reason: string
  try {
    const { value } = await ElMessageBox.prompt(
      `将批量下架选中的 ${ids.length} 个歌单，下架后用户端不可见。请输入统一的下架原因：`,
      '批量下架确认',
      {
        type: 'warning',
        confirmButtonText: '下一步',
        cancelButtonText: '取消',
        inputPlaceholder: '下架原因（必填）',
        inputValidator: (input: string) => (input.trim() ? true : '下架原因必填'),
      },
    )
    reason = value.trim()
  } catch {
    return
  }
  const skipped = selectedRows.value.filter((row) => row.auditStatus !== 'approved')
  const skippedText =
    skipped.length > 0
      ? `其中 ${skipped.length} 个非"审核通过"状态将被跳过（如：${skipped
          .slice(0, 3)
          .map((row) => row.name)
          .join('、')}）。`
      : ''
  const ok = await confirmed(`共影响 ${ids.length} 个歌单。${skippedText}确定执行吗？`, '批量下架二次确认', '确定下架')
  if (!ok) return
  try {
    const { taskId } = (await batchOffline({ ids, reason })) as { taskId: string }
    runBatchTask(taskId, '批量下架', (task) => `成功下架 ${task.successCount} 个歌单`)
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

// ---------- 导出：当前页数据本地生成 CSV（真实环境可切换为异步导出任务） ----------

async function handleExport(): Promise<void> {
  const ok = await confirmed('将导出当前页的歌单数据为 CSV 文件，确定执行吗？', '导出确认', '导出')
  if (!ok) return
  const header = [
    '歌单ID',
    '歌单名称',
    '创建者',
    '歌单类型',
    '歌曲数量',
    '审核状态',
    '展示状态',
    '精选状态',
    '举报数',
    '质量状态',
    '创建时间',
    '更新时间',
    '操作人',
  ]
  const lines = lastPageRows.value.map((row) =>
    [
      row.id,
      row.name,
      row.creator,
      row.playlistType,
      row.songCount,
      AUDIT_STATUS_META[row.auditStatus]?.label ?? row.auditStatus,
      row.displayStatus === 'visible' ? '展示中' : '已隐藏',
      row.featureStatus === 'featured' ? '已精选' : '未精选',
      row.reportCount,
      row.qualityStatus,
      row.createTime,
      row.updateTime,
      row.operator,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  )
  // \uFEFF BOM 保证 Excel 打开中文不乱码
  const csv = '\uFEFF' + [header.join(','), ...lines].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `歌单列表-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success('已导出当前页数据')
}

// ---------- 弹窗 / 抽屉状态 ----------

const detailVisible = ref(false)
const detailId = ref<number | null>(null)
const detailTab = ref<string | undefined>(undefined)
const detailRef = ref<InstanceType<typeof PlaylistDetailDrawer> | null>(null)
const auditVisible = ref(false)
const auditPlaylist = ref<Playlist | null>(null)
const featureVisible = ref(false)
const featurePlaylist = ref<Playlist | null>(null)
const qualityVisible = ref(false)
const qualityPlaylist = ref<Playlist | null>(null)
const reportVisible = ref(false)
const reportRecord = ref<ReportRecord | null>(null)
const scheduleVisible = ref(false)

/** 操作成功后的统一刷新：列表 + 打开中的详情抽屉 */
function onMutateSuccess(): void {
  refresh(false)
  detailRef.value?.reload()
}

// ---------- 行动作分发（PlaylistTable emit('action', action, row)） ----------

async function onRowAction(action: string, row: Playlist): Promise<void> {
  switch (action) {
    case 'detail':
      detailId.value = row.id
      detailTab.value = undefined
      detailVisible.value = true
      break
    case 'audit':
      auditPlaylist.value = row
      auditVisible.value = true
      break
    case 'feature':
      featurePlaylist.value = row
      featureVisible.value = true
      break
    case 'quality':
      qualityPlaylist.value = row
      qualityVisible.value = true
      break
    case 'reports':
      // 举报记录：定位到详情抽屉的举报记录 Tab
      detailId.value = row.id
      detailTab.value = 'reports'
      detailVisible.value = true
      break
    case 'toggleShow': {
      // 展示 / 隐藏切换：非"审核通过"禁止展示（状态机兜底，按钮仅在满足条件时出现）
      const showing = row.displayStatus !== 'visible'
      const reason = playlistDenyReason(
        {
          auditStatus: row.auditStatus,
          displayStatus: row.displayStatus,
          qualityStatus: row.qualityStatus,
        },
        showing ? 'show' : 'hide',
      )
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      const ok = await confirmed(
        showing
          ? `确定将歌单「${row.name}」设为展示中吗？设置后用户端可见。`
          : `确定隐藏歌单「${row.name}」吗？隐藏后用户端不可见。`,
        '展示状态确认',
        showing ? '设为展示' : '确定隐藏',
      )
      if (!ok) return
      try {
        await updateDisplay(row.id, showing)
        ElMessage.success(showing ? '已设为展示中' : '已隐藏，操作已记录')
        onMutateSuccess()
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
    case 'offline': {
      // 下架：原因必填，后端置为已下架并隐藏
      let reason: string
      try {
        const { value } = await ElMessageBox.prompt(
          `确定下架歌单「${row.name}」吗？下架后用户端不可见。请输入下架原因：`,
          '下架确认',
          {
            type: 'warning',
            confirmButtonText: '确定下架',
            cancelButtonText: '取消',
            inputPlaceholder: '下架原因（必填）',
            inputValidator: (input: string) => (input.trim() ? true : '下架原因必填'),
          },
        )
        reason = value.trim()
      } catch {
        return
      }
      try {
        await offlinePlaylist({ id: row.id, reason })
        ElMessage.success('已下架，原因已记录')
        onMutateSuccess()
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
    case 'cancelFeature': {
      const ok = await confirmed(
        `确定取消歌单「${row.name}」的精选吗？其全部排期将同步移除，操作已记录。`,
        '取消精选确认',
        '确定取消',
      )
      if (!ok) return
      try {
        await cancelFeature(row.id)
        ElMessage.success('已取消精选')
        onMutateSuccess()
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
    case 'delete': {
      const ok = await confirmed(
        `确定删除歌单「${row.name}」吗？删除将同时解除歌曲关联与精选排期，操作不可恢复并记入日志。`,
        '删除确认',
        '确定删除',
      )
      if (!ok) return
      try {
        await removePlaylist([row.id])
        ElMessage.success('已删除，操作已记录')
        refresh(false)
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
  }
}

// ---------- 新增平台歌单（官方歌单，创建后进入待审核流程） ----------

const createVisible = ref(false)
const createFormRef = ref<{ validate: () => Promise<void>; resetFields: () => void } | null>(null)
const createForm = ref({
  name: '',
  playlistType: PLAYLIST_TYPE_OPTIONS[0] ?? '流行',
  description: '',
})

const createRules = {
  name: [
    { required: true, message: '歌单名称必填', trigger: 'blur' },
    { max: 30, message: '歌单名称不能超过 30 字', trigger: 'blur' },
  ],
  playlistType: [{ required: true, message: '请选择歌单类型', trigger: 'change' }],
  description: [{ min: 10, message: '简介建议不少于 10 字（质量检查项）', trigger: 'blur' }],
}

const creating = ref(false)

function openCreate(): void {
  createForm.value = { name: '', playlistType: PLAYLIST_TYPE_OPTIONS[0] ?? '流行', description: '' }
  createVisible.value = true
}

async function handleCreate(): Promise<void> {
  try {
    await createFormRef.value?.validate()
  } catch {
    return
  }
  creating.value = true
  try {
    await createPlaylist({ ...createForm.value })
    ElMessage.success('平台歌单已创建，已进入待审核流程')
    createVisible.value = false
    refresh(true)
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    creating.value = false
  }
}

/** 排期管理变化（启停 / 顺序）后刷新列表（精选状态可能变化） */
function onScheduleChanged(): void {
  refresh(false)
}
</script>
<style scoped lang="scss">
.playlist-header {
  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__title {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }

  &__desc {
    margin-top: 4px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__actions {
    display: flex;
    gap: 8px;
  }
}

.mt-12 {
  margin-top: 12px;
}

.playlist-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 10px;

  &__count {
    font-size: 13px;
    color: var(--el-color-primary);
  }

  &__tip {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__right {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
  }
}

.playlist-create__tip {
  margin-left: 90px;
}
</style>