<template>
  <div class="app-container">
    <!-- 页面头部：标题 + 说明 + 主操作 -->
    <el-card class="page-card comment-header">
      <div class="comment-header__row">
        <div>
          <h2 class="comment-header__title">评论管理</h2>
          <div class="comment-header__desc">
            评论治理全流程：审核队列、违规处理、举报处理、敏感词检测、批量处理、用户处罚联动与申诉复核
          </div>
        </div>
        <div class="comment-header__actions">
          <el-button v-if="canConfigWord" :icon="Setting" @click="wordVisible = true">
            敏感词配置
          </el-button>
          <el-button v-if="canOperate" :icon="Hide" @click="logCommentId = null; logVisible = true">
            操作记录
          </el-button>
        </div>
      </div>
    </el-card>

    <el-card class="page-card mt-12">
      <!-- 审核队列概览：点击切换队列视图 -->
      <QueueOverview
        :counts="queueStats"
        :active="activeQueue"
        :loading="queueLoading"
        @select="onQueueSelect"
      />
    </el-card>

    <el-card class="page-card mt-12">
      <CommentFilter :model="filters" @search="onSearch" />

      <!-- 操作栏：批量操作 + 已选条数 -->
      <div class="comment-toolbar">
        <template v-if="selectedRows.length > 0">
          <span class="comment-toolbar__count">已选 {{ selectedRows.length }} 条评论</span>
          <template v-if="canOperate && !taskRunning">
            <el-button size="small" type="success" plain :icon="Promotion" @click="handleBatchApprove">
              批量通过
            </el-button>
            <el-button size="small" type="warning" plain :icon="Hide" @click="openBatch('hide')">
              批量隐藏
            </el-button>
            <el-button size="small" type="danger" plain :icon="Delete" @click="openBatch('delete')">
              批量删除
            </el-button>
          </template>
        </template>
        <span v-else class="comment-toolbar__tip">勾选评论后可进行批量处理</span>
        <div class="comment-toolbar__right">
          <el-button
            size="small"
            :icon="Refresh"
            disabled
            title="批量操作执行中"
            v-if="taskRunning && selectedRows.length > 0"
          >
            任务执行中…
          </el-button>
          <el-button size="small" :icon="Download" :disabled="exporting" @click="handleExport">
            导出
          </el-button>
          <el-button size="small" :icon="Refresh" @click="refresh(false)">刷新</el-button>
        </div>
      </div>

      <CommentTable
        ref="tableRef"
        :fetch="fetchPage"
        :params="{ ...filters }"
        @action="onRowAction"
        @selection-change="selectedRows = $event"
      />
    </el-card>

    <!-- 详情抽屉 -->
    <CommentDetailDrawer
      ref="detailRef"
      v-model="detailVisible"
      :comment-id="detailId"
      :initial-tab="detailTab"
      @handle-report="(report) => openReportHandle(report.commentId)"
      @review-appeal="openAppealReview"
      @punish="(comment) => openPunish(comment)"
      @action="
        (action, comment) => {
          if (action === 'approve') {
            void handleApprove(comment)
          } else {
            handleComment = comment
            handlePreset = action as 'hide' | 'delete' | 'restore'
            handleVisible = true
          }
        }
      "
    />

    <!-- 业务弹窗 -->
    <HandleDialog
      v-model="handleVisible"
      :comment="handleComment"
      :preset-action="handlePreset"
      @success="onMutateSuccess"
    />
    <ReportHandleDialog v-model="reportVisible" :reports="reportList" @success="onMutateSuccess" />
    <BatchHandleDialog
      v-model="batchVisible"
      :rows="selectedRows"
      :action="batchAction"
      @success="() => refresh(false)"
    />
    <PunishDialog
      v-model="punishVisible"
      :user-id="punishUserId"
      :user-nickname="punishNickname"
      :comment-id="punishCommentId"
      @success="onMutateSuccess"
    />
    <AppealReviewDialog
      v-model="appealVisible"
      :appeal="appealRecord"
      @success="onMutateSuccess"
    />
    <OperationLogDialog v-model="logVisible" :comment-id="logCommentId" />
    <SensitiveWordDialog v-model="wordVisible" @changed="refresh(false)" />
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Delete, Download, Hide, Promotion, Refresh, Setting } from '@element-plus/icons-vue'
import { ElNotification } from 'element-plus'
import {
  approveComment,
  batchApprove,
  getCommentList,
  getQueueStats,
  getReportRecords,
} from '@/api/comment'
import type {
  AppealRecord,
  AuditStatus,
  Comment,
  CommentTaskStatus,
  Paged,
  ReportRecord,
} from '@/views/comment/types'
import { AUDIT_STATUS_META } from '@/views/comment/constants'
import type { PageResult } from '@/types/api'
import { hasPermission } from '@/composables/permission'
import { confirmed, errorText } from '@/views/comment/utils'
import { useCommentTaskPolling } from '@/views/comment/composables/useCommentTaskPolling'
import QueueOverview from '@/views/comment/components/QueueOverview.vue'
import CommentFilter from '@/views/comment/components/CommentFilter.vue'
import CommentTable from '@/views/comment/components/CommentTable.vue'
import CommentDetailDrawer from '@/views/comment/components/CommentDetailDrawer.vue'
import HandleDialog from '@/views/comment/components/HandleDialog.vue'
import ReportHandleDialog from '@/views/comment/components/ReportHandleDialog.vue'
import BatchHandleDialog from '@/views/comment/components/BatchHandleDialog.vue'
import PunishDialog from '@/views/comment/components/PunishDialog.vue'
import AppealReviewDialog from '@/views/comment/components/AppealReviewDialog.vue'
import OperationLogDialog from '@/views/comment/components/OperationLogDialog.vue'
import SensitiveWordDialog from '@/views/comment/components/SensitiveWordDialog.vue'

/**
 * 评论管理页面入口：只做区块编排、加载调度与事件分发。
 * - 队列概览点击切换视图：按队列重置筛选条件（明确交互，见 QUEUE_META 注释），
 *   再次点击已激活卡片退出队列回到全部视图
 * - 处置流转规则见 constants.ts；删除不可恢复（明确提示 + 二次确认），隐藏可恢复
 * - 批量隐藏 / 批量删除为异步任务：二次确认（含异常项预览）→ 提交 → 轮询 → 通知
 */
defineOptions({ name: 'Comment' })

// ---------- 权限 ----------

const canOperate = hasPermission('comment:operate')
const canPunish = hasPermission('comment:punish')
const canConfigWord = hasPermission('comment:word')

// ---------- 队列概览 ----------

const queueLoading = ref(false)
const queueStats = reactive<Record<AuditStatus, number>>({
  pending: 0,
  approved: 0,
  rejected: 0,
  handled: 0,
})

async function loadQueueStats(): Promise<void> {
  queueLoading.value = true
  try {
    const stats = (await getQueueStats()) as Record<AuditStatus, number>
    Object.assign(queueStats, stats)
  } catch (err) {
    // 队列统计失败不阻塞列表，仅提示
    ElMessage.error(errorText(err))
  } finally {
    queueLoading.value = false
  }
}

// ---------- 筛选（队列视图与筛选条件双向联动） ----------

const filters = reactive({
  keyword: '',
  user: '',
  song: '',
  commentStatus: '' as Comment['commentStatus'] | '',
  auditStatus: '' as AuditStatus | '',
  reportStatus: '' as 'reported' | 'none' | '',
  sensitiveHit: '' as 'hit' | 'none' | '',
  createTimeRange: undefined as [string, string] | undefined,
  handleTimeRange: undefined as [string, string] | undefined,
})

/** 当前激活队列：与筛选区的"审核状态"双向联动（手动改筛选同样会高亮对应队列） */
const activeQueue = ref<AuditStatus | null>(null)

watch(
  () => filters.auditStatus,
  (value) => {
    activeQueue.value = value || null
  },
)

/** 队列切换：按队列重置筛选（明确交互），再次点击退出队列 */
function onQueueSelect(queue: AuditStatus): void {
  if (activeQueue.value === queue) {
    // 退出队列：清空审核状态，保留其余筛选条件
    filters.auditStatus = ''
  } else {
    // 进入队列：重置其他筛选到队列预设
    filters.keyword = ''
    filters.user = ''
    filters.song = ''
    filters.commentStatus = ''
    filters.reportStatus = ''
    filters.sensitiveHit = ''
    filters.createTimeRange = undefined
    filters.handleTimeRange = undefined
    filters.auditStatus = queue
  }
  refresh(true)
}

/** 组装查询参数：跳过空条件，时间范围拆为 start / end */
function buildQuery(): Record<string, unknown> {
  const { createTimeRange, handleTimeRange, ...rest } = filters
  const query: Record<string, unknown> = { ...rest }
  if (createTimeRange) {
    query.createTimeStart = createTimeRange[0]
    query.createTimeEnd = createTimeRange[1]
  }
  if (handleTimeRange) {
    query.handleTimeStart = handleTimeRange[0]
    query.handleTimeEnd = handleTimeRange[1]
  }
  return query
}

const tableRef = ref<InstanceType<typeof CommentTable> | null>(null)

/** 最近一次加载的当前页数据（导出用） */
const lastPageRows = ref<Comment[]>([])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<Comment>> {
  try {
    const result = (await getCommentList({
      ...buildQuery(),
      page: query.pageNum,
      pageSize: query.pageSize,
      sortField: query.sortField,
      sortOrder: query.sortOrder,
    })) as Paged<Comment>
    lastPageRows.value = result.list
    return result
  } catch (err) {
    // 接口为 silent 模式，区块内自行提示；返回空页让表格落到空状态
    ElMessage.error(errorText(err))
    lastPageRows.value = []
    return { list: [], total: 0 }
  }
}

/** 操作成功后的统一刷新：列表 + 队列数量 + 打开中的详情抽屉 */
function refresh(resetPage = false): void {
  tableRef.value?.refresh(resetPage)
  selectedRows.value = []
  void loadQueueStats()
}

/** 弹窗操作后的刷新（额外联动详情抽屉） */
function onMutateSuccess(): void {
  refresh(false)
  detailRef.value?.reload()
}

function onSearch(): void {
  // 查询后回到第一页
  tableRef.value?.refresh(true)
  selectedRows.value = []
}

// ---------- 多选与批量操作（隐藏 / 删除的进度与结果在 BatchHandleDialog 内闭环展示） ----------

const selectedRows = ref<Comment[]>([])

// 批量通过走页面内轮询（无需原因填写 UI）；running 由 composable 自动复位
const { running: taskRunning, start } = useCommentTaskPolling()

const batchVisible = ref(false)
const batchAction = ref<'hide' | 'delete'>('hide')

function openBatch(action: 'hide' | 'delete'): void {
  batchAction.value = action
  batchVisible.value = true
}

// ---------- 批量通过（异步任务：二次确认含跳过预览 → 提交 → 轮询 → 通知） ----------

/** 勾选中不满足"待处理"条件的评论（将被跳过，确认框中预览） */
const pendingEligibleCount = computed(
  () => selectedRows.value.filter((row) => row.auditStatus === 'pending').length,
)

async function handleBatchApprove(): Promise<void> {
  const ids = selectedRows.value.map((row) => row.id)
  const skipped = selectedRows.value.length - pendingEligibleCount.value
  const skippedText =
    skipped > 0 ? `其中 ${skipped} 条非"待处理"状态将被跳过。` : ''
  const ok = await confirmed(
    `将批量通过选中的 ${ids.length} 条评论（${pendingEligibleCount.value} 条待处理）。${skippedText}确定执行吗？`,
    '批量通过确认',
    '确定通过',
  )
  if (!ok) return
  try {
    const { taskId } = (await batchApprove({ ids })) as { taskId: string }
    start(taskId, {
      onDone: (task: CommentTaskStatus) => {
        const failureText =
          task.failCount > 0
            ? `，失败 ${task.failCount}${task.failures.length > 0 ? `：${task.failures.map((item) => `#${item.id}（${item.reason}）`).join('；')}` : ''}`
            : ''
        ElNotification({
          title: '批量通过完成',
          message: `成功通过 ${task.successCount} 条评论${failureText}`,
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
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

// ---------- 行内审核通过与处置 ----------

const handleVisible = ref(false)
const handleComment = ref<Comment | null>(null)
const handlePreset = ref<'hide' | 'delete' | 'restore'>('hide')

/** 行内审核通过（二次确认） */
async function handleApprove(row: Comment): Promise<void> {
  const ok = await confirmed(
    `确定通过评论 #${row.id} 吗？通过后评论在用户端正常展示。`,
    '审核通过确认',
    '确定通过',
  )
  if (!ok) return
  try {
    await approveComment({ id: row.id })
    ElMessage.success('已审核通过')
    onMutateSuccess()
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

function openHandle(row: Comment, preset: 'hide' | 'delete' | 'restore'): void {
  handleComment.value = row
  handlePreset.value = preset
  handleVisible.value = true
}

// ---------- 举报处理（合并同一评论的待处理举报） ----------

const reportVisible = ref(false)
const reportList = ref<ReportRecord[]>([])

/** 打开举报处理：拉取该评论全部待处理举报，合并处理 */
async function openReportHandle(commentId: number): Promise<void> {
  try {
    const pending = (await getReportRecords({ commentId, status: 'pending' })) as ReportRecord[]
    if (pending.length === 0) {
      ElMessage.info('该评论没有待处理的举报')
      return
    }
    reportList.value = pending
    reportVisible.value = true
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

// ---------- 处罚 / 申诉复核 ----------

const punishVisible = ref(false)
const punishUserId = ref<number | null>(null)
const punishNickname = ref('')
const punishCommentId = ref<number | undefined>(undefined)

function openPunish(comment: { userId: number; userNickname: string; id: number }): void {
  // 处罚为高权限操作：comment:punish（前端隐藏不等于权限安全，后端同样校验）
  if (!canPunish) {
    ElMessage.warning('没有处罚用户的权限')
    return
  }
  punishUserId.value = comment.userId
  punishNickname.value = comment.userNickname
  punishCommentId.value = comment.id
  punishVisible.value = true
}

const appealVisible = ref(false)
const appealRecord = ref<AppealRecord | null>(null)

function openAppealReview(appeal: AppealRecord): void {
  appealRecord.value = appeal
  appealVisible.value = true
}

// ---------- 其余弹窗 ----------

const detailVisible = ref(false)
const detailId = ref<number | null>(null)
const detailTab = ref<string | undefined>(undefined)
const detailRef = ref<InstanceType<typeof CommentDetailDrawer> | null>(null)
const logVisible = ref(false)
const logCommentId = ref<number | null>(null)
const wordVisible = ref(false)

// ---------- 行动作分发（CommentTable emit('action', action, row)） ----------

function onRowAction(action: string, row: Comment): void {
  switch (action) {
    case 'detail':
      detailId.value = row.id
      detailTab.value = undefined
      detailVisible.value = true
      break
    case 'approve':
      void handleApprove(row)
      break
    case 'handle-hide':
      openHandle(row, 'hide')
      break
    case 'handle-restore':
      openHandle(row, 'restore')
      break
    case 'handle-delete':
      openHandle(row, 'delete')
      break
    case 'reports':
      void openReportHandle(row.id)
      break
    case 'punish':
      openPunish(row)
      break
    case 'appeals':
      // 申诉复核：定位到详情抽屉的申诉记录 Tab
      detailId.value = row.id
      detailTab.value = 'appeals'
      detailVisible.value = true
      break
    case 'logs':
      logCommentId.value = row.id
      logVisible.value = true
      break
  }
}

// ---------- 导出：当前页数据本地生成 CSV（真实环境可切换为异步导出任务） ----------

const exporting = computed(() => lastPageRows.value.length === 0)

async function handleExport(): Promise<void> {
  const ok = await confirmed('将导出当前页的评论数据为 CSV 文件，确定执行吗？', '导出确认', '导出')
  if (!ok) return
  const header = [
    '评论ID',
    '评论内容',
    '评论用户',
    '关联歌曲',
    '点赞数',
    '评论状态',
    '审核状态',
    '举报数',
    '敏感词命中',
    '评论时间',
    '处理人',
    '处理时间',
  ]
  const lines = lastPageRows.value.map((row) =>
    [
      row.id,
      row.content,
      row.userNickname,
      row.songName,
      row.likeCount,
      row.commentStatus === 'normal' ? '正常' : row.commentStatus === 'hidden' ? '已隐藏' : '已删除',
      AUDIT_STATUS_META[row.auditStatus]?.label ?? row.auditStatus,
      row.reportCount,
      row.sensitiveHitCount,
      row.createTime,
      row.handler ?? '',
      row.handleTime ?? '',
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  )
  // \uFEFF BOM 保证 Excel 打开中文不乱码
  const csv = '\uFEFF' + [header.join(','), ...lines].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `评论列表-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success('已导出当前页数据')
}

// 初始化：队列数量
void loadQueueStats()
</script>
<style scoped lang="scss">
.comment-header {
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

.comment-toolbar {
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
</style>