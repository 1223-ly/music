<template>
  <el-drawer
    v-model="visible"
    :title="`评论详情 - #${detail?.id ?? ''}`"
    size="820px"
    destroy-on-close
  >
    <div v-loading="loading" class="detail">
      <template v-if="detail">
        <!-- 头部：全文 + 状态标签 + 快捷动作 -->
        <div class="detail__header">
          <div class="detail__content">{{ detail.content }}</div>
          <div class="detail__tags">
            <el-tag size="small">{{ detail.songName }} · {{ detail.floor }} 楼</el-tag>
            <el-tag :type="COMMENT_STATUS_META[detail.commentStatus]?.tagType" size="small">
              {{ COMMENT_STATUS_META[detail.commentStatus]?.label }}
            </el-tag>
            <el-tag :type="AUDIT_STATUS_META[detail.auditStatus]?.tagType" size="small">
              {{ AUDIT_STATUS_META[detail.auditStatus]?.label }}
            </el-tag>
            <el-tag v-if="detail.reportCount > 0" type="danger" size="small">
              有举报 {{ detail.reportCount }}
            </el-tag>
            <el-tag v-if="detail.sensitiveHitCount > 0" type="danger" size="small" effect="light">
              敏感词命中 {{ detail.sensitiveHitCount }}
            </el-tag>
          </div>
          <div class="detail__actions">
            <el-button
              v-if="detail.auditStatus === 'pending'"
              size="small"
              type="success"
              plain
              @click="emit('action', 'approve', detail)"
            >
              通过
            </el-button>
            <el-button
              v-if="detail.commentStatus !== 'deleted'"
              size="small"
              type="warning"
              plain
              @click="emit('action', detail.commentStatus === 'hidden' ? 'restore' : 'hide', detail)"
            >
              {{ detail.commentStatus === 'hidden' ? '恢复' : '隐藏' }}
            </el-button>
            <el-button size="small" type="danger" plain @click="emit('action', 'delete', detail)">
              删除
            </el-button>
            <el-button size="small" plain @click="emit('punish', detail)">处罚用户</el-button>
          </div>
        </div>

        <el-tabs v-model="activeTab">
          <!-- Tab 1：评论上下文 -->
          <el-tab-pane label="评论上下文" name="context">
            <div class="detail__context">
              <!-- 父评论 -->
              <template v-if="detail.context.parent">
                <div class="detail__parent">
                  <div class="detail__context-user">
                    {{ detail.context.parent.userNickname }}
                    <span class="detail__context-time">
                      {{ formatDateTime(detail.context.parent.createTime) }}
                    </span>
                  </div>
                  <div class="detail__context-content">{{ detail.context.parent.content }}</div>
                </div>
                <el-divider class="detail__divider">以下为被审核的回复</el-divider>
              </template>
              <!-- 本评论全文 -->
              <div class="detail__self">
                <div class="detail__context-user">
                  {{ detail.userNickname }}
                  <span class="detail__context-time">{{ formatDateTime(detail.createTime) }}</span>
                  <el-tag size="small" effect="plain" class="detail__floor">
                    {{ detail.floor }} 楼
                  </el-tag>
                </div>
                <div class="detail__context-content">{{ detail.content }}</div>
              </div>
              <!-- 回复列表 -->
              <template v-if="detail.context.replies.length > 0">
                <el-divider class="detail__divider">回复（{{ detail.context.replies.length }}）</el-divider>
                <div v-for="reply in detail.context.replies" :key="reply.id" class="detail__parent">
                  <div class="detail__context-user">
                    {{ reply.userNickname }}
                    <span class="detail__context-time">{{ formatDateTime(reply.createTime) }}</span>
                  </div>
                  <div class="detail__context-content">{{ reply.content }}</div>
                </div>
              </template>
            </div>
          </el-tab-pane>

          <!-- Tab 2：关联歌曲 -->
          <el-tab-pane label="关联歌曲" name="song" lazy>
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="歌曲 ID">{{ detail.songId }}</el-descriptions-item>
              <el-descriptions-item label="歌曲名称">{{ detail.songName }}</el-descriptions-item>
              <el-descriptions-item label="所在楼层">{{ detail.floor }} 楼</el-descriptions-item>
              <el-descriptions-item label="点赞数">{{ formatNumber(detail.likeCount) }}</el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <!-- Tab 3：用户信息 -->
          <el-tab-pane label="用户信息" name="user" lazy>
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="用户 ID">{{ detail.userId }}</el-descriptions-item>
              <el-descriptions-item label="昵称">{{ detail.userNickname }}</el-descriptions-item>
              <el-descriptions-item label="注册时间">
                {{ detail.userInfo ? formatDateTime(detail.userInfo.registerTime) : '—' }}
              </el-descriptions-item>
              <el-descriptions-item label="历史违规次数">
                {{ detail.userInfo?.punishCount ?? 0 }} 次
              </el-descriptions-item>
            </el-descriptions>
            <div class="detail__section-title">历史处罚记录（{{ detail.punishRecords.length }}）</div>
            <el-table :data="detail.punishRecords" size="small" border>
              <el-table-column label="处罚方式" width="110">
                <template #default="{ row }">
                  <el-tag
                    :type="PUNISH_TYPE_META[(row as (typeof detail.punishRecords)[number]).type]?.tagType"
                    size="small"
                  >
                    {{ PUNISH_TYPE_META[(row as (typeof detail.punishRecords)[number]).type]?.label }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="reason" label="处罚原因" min-width="200" show-overflow-tooltip />
              <el-table-column label="期限" width="100" align="center">
                <template #default="{ row }">
                  {{ (row as (typeof detail.punishRecords)[number]).durationDays
                    ? `${(row as (typeof detail.punishRecords)[number]).durationDays} 天`
                    : (row as (typeof detail.punishRecords)[number]).type === 'warning'
                      ? '—'
                      : '永久' }}
                </template>
              </el-table-column>
              <el-table-column label="开始时间" width="160">
                <template #default="{ row }">{{ formatDateTime((row as (typeof detail.punishRecords)[number]).startTime) }}</template>
              </el-table-column>
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag
                    :type="(row as (typeof detail.punishRecords)[number]).status === 'active' ? 'danger' : 'info'"
                    size="small"
                  >
                    {{ (row as (typeof detail.punishRecords)[number]).status === 'active'
                      ? '生效中'
                      : (row as (typeof detail.punishRecords)[number]).status === 'revoked'
                        ? '已撤销'
                        : '已到期' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="operator" label="操作人" width="90" />
            </el-table>
          </el-tab-pane>

          <!-- Tab 4：检测结果（辅助判断，不自动处置） -->
          <el-tab-pane label="检测结果" name="detection" lazy>
            <template v-if="detail.detection">
              <el-alert
                :type="detail.detection.status === 'error' ? 'error' : detail.detection.status === 'warning' ? 'warning' : 'success'"
                :title="detail.detection.summary"
                :closable="false"
                show-icon
                class="detail__alert"
              />
              <div class="detail__detect-toolbar">
                <span class="detail__time">检测时间：{{ formatDateTime(detail.detection.checkedAt) }}</span>
                <el-button size="small" :loading="detecting" @click="rerunDetection">
                  重新检测
                </el-button>
              </div>
              <!-- 敏感词命中明细 -->
              <template v-if="detail.detection.hits.length > 0">
                <div class="detail__section-title">敏感词命中（{{ detail.detection.hits.length }}）</div>
                <el-table :data="detail.detection.hits" size="small" border>
                  <el-table-column prop="word" label="命中词" width="140" />
                  <el-table-column label="规则类型" width="110" align="center">
                    <template #default="{ row }">
                      <el-tag
                        :type="RULE_TYPE_META[(row as (typeof detail.detection.hits)[number]).ruleType]?.tagType"
                        size="small"
                      >
                        {{ RULE_TYPE_META[(row as (typeof detail.detection.hits)[number]).ruleType]?.label }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column prop="matched" label="命中片段" width="160" />
                  <el-table-column prop="position" label="位置（字符偏移）" width="130" align="center" />
                </el-table>
              </template>
              <!-- 规则项明细 -->
              <div class="detail__section-title">规则项</div>
              <div class="detail__detect-items">
                <div
                  v-for="item in detail.detection.items"
                  :key="item.key"
                  class="detail__detect-item"
                  :class="`detail__detect-item--${item.status}`"
                >
                  <span class="detail__detect-label">【{{ item.label }}】</span>
                  {{ item.detail }}
                </div>
              </div>
            </template>
          </el-tab-pane>

          <!-- Tab 5：审核记录 -->
          <el-tab-pane label="审核记录" name="audits" lazy>
            <el-timeline v-if="detail.auditRecords.length > 0">
              <el-timeline-item
                v-for="record in [...detail.auditRecords].sort((a, b) => b.time.localeCompare(a.time))"
                :key="record.id"
                :timestamp="formatDateTime(record.time)"
                :type="record.result === 'approved' ? 'success' : record.result === 'rejected' ? 'danger' : 'warning'"
              >
                <span class="detail__audit-result">
                  {{ record.result === 'submitted' ? '已提交' : (AUDIT_STATUS_META[record.result]?.label ?? record.result) }}
                </span>
                <span class="detail__audit-reason">{{ record.reason }}</span>
                <span class="detail__audit-auditor">审核人：{{ record.auditor }}</span>
              </el-timeline-item>
            </el-timeline>
            <el-empty v-else description="暂无审核记录" :image-size="60" />
          </el-tab-pane>

          <!-- Tab 6：举报记录 -->
          <el-tab-pane :label="`举报记录（${reportList.length}）`" name="reports" lazy>
            <el-table :data="reportList" size="small" border>
              <el-table-column prop="reporter" label="举报人" width="110" />
              <el-table-column label="举报原因" width="110">
                <template #default="{ row }">
                  {{ REPORT_REASON_META[(row as ReportRecord).reasonCode] ?? (row as ReportRecord).reasonCode }}
                </template>
              </el-table-column>
              <el-table-column prop="reasonText" label="补充说明" min-width="150" show-overflow-tooltip />
              <el-table-column label="举报时间" width="160">
                <template #default="{ row }">{{ formatDateTime((row as ReportRecord).reportTime) }}</template>
              </el-table-column>
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag
                    :type="REPORT_STATUS_META[(row as ReportRecord).status]?.tagType ?? 'info'"
                    size="small"
                  >
                    {{ REPORT_STATUS_META[(row as ReportRecord).status]?.label }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="处理结果" min-width="170">
                <template #default="{ row }">
                  <template v-if="(row as ReportRecord).status !== 'pending'">
                    <el-tag
                      v-if="(row as ReportRecord).handleResult"
                      :type="REPORT_HANDLE_META[(row as ReportRecord).handleResult as 'hide' | 'delete' | 'restore' | 'ignore']?.tagType ?? 'info'"
                      size="small"
                      effect="plain"
                    >
                      {{ REPORT_HANDLE_META[(row as ReportRecord).handleResult as 'hide' | 'delete' | 'restore' | 'ignore']?.label }}
                    </el-tag>
                    <div class="detail__report-comment">{{ (row as ReportRecord).handleComment }}</div>
                  </template>
                  <el-button
                    v-else
                    type="primary"
                    size="small"
                    plain
                    @click="emit('handle-report', row as ReportRecord)"
                  >
                    处理
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- Tab 7：操作记录 -->
          <el-tab-pane :label="`操作记录（${opList.length}）`" name="logs" lazy>
            <el-table :data="opList" size="small" border>
              <el-table-column prop="time" label="时间" width="160">
                <template #default="{ row }">{{ formatDateTime((row as OperationRecord).time) }}</template>
              </el-table-column>
              <el-table-column prop="operator" label="操作人" width="90" />
              <el-table-column prop="action" label="操作类型" width="130" />
              <el-table-column prop="reason" label="原因" min-width="160" show-overflow-tooltip />
              <el-table-column label="前后状态" width="120" align="center">
                <template #default="{ row }">
                  {{ COMMENT_STATUS_META[(row as OperationRecord).beforeStatus]?.label }}
                  → {{ COMMENT_STATUS_META[(row as OperationRecord).afterStatus]?.label }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- Tab 8：申诉记录 -->
          <el-tab-pane :label="`申诉记录（${appealList.length}）`" name="appeals" lazy>
            <el-table :data="appealList" size="small" border>
              <el-table-column prop="userNickname" label="申诉人" width="110" />
              <el-table-column prop="reason" label="申诉原因" min-width="180" show-overflow-tooltip />
              <el-table-column prop="originalResult" label="原处理结果" min-width="150" show-overflow-tooltip />
              <el-table-column label="申诉时间" width="160">
                <template #default="{ row }">{{ formatDateTime((row as AppealRecord).appealTime) }}</template>
              </el-table-column>
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag
                    :type="(row as AppealRecord).status === 'pending' ? 'warning' : 'info'"
                    size="small"
                  >
                    {{ (row as AppealRecord).status === 'pending' ? '待复核' : '已复核' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="复核结果" min-width="170">
                <template #default="{ row }">
                  <template v-if="(row as AppealRecord).status === 'reviewed'">
                    <el-tag
                      :type="
                        (row as AppealRecord).reviewResult === 'restore'
                          ? 'success'
                          : (row as AppealRecord).reviewResult === 'revoke'
                            ? 'success'
                            : 'info'
                      "
                      size="small"
                      effect="plain"
                    >
                      {{ (row as AppealRecord).reviewResult === 'maintain'
                        ? '维持'
                        : (row as AppealRecord).reviewResult === 'restore'
                          ? '恢复评论'
                          : '撤销处罚' }}
                    </el-tag>
                    <div class="detail__report-comment">{{ (row as AppealRecord).reviewComment }}</div>
                  </template>
                  <el-button
                    v-else
                    type="primary"
                    size="small"
                    plain
                    @click="emit('review-appeal', row as AppealRecord)"
                  >
                    复核
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>
      <el-empty v-else-if="!loading" description="未找到评论" :image-size="60" />
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { getAppealRecords, getCommentDetail, getDetection, getOperationRecords, getReportRecords } from '@/api/comment'
import type {
  AppealRecord,
  CommentDetail,
  OperationRecord,
  ReportRecord,
  RuleDetectionResult,
} from '@/views/comment/types'
import {
  AUDIT_STATUS_META,
  COMMENT_STATUS_META,
  PUNISH_TYPE_META,
  REPORT_HANDLE_META,
  REPORT_REASON_META,
  REPORT_STATUS_META,
  RULE_TYPE_META,
} from '@/views/comment/constants'
import { errorText } from '@/views/comment/utils'
import { formatDateTime, formatNumber } from '@/utils/format'

/**
 * 评论详情抽屉：Tab = 评论上下文 / 关联歌曲 / 用户信息 / 检测结果 /
 * 审核记录 / 举报记录 / 操作记录 / 申诉记录。
 * 上下文展示全文 + 父评论 + 回复列表 + 楼层；检测结果支持"重新检测"；
 * 举报记录 Tab 中待处理举报可直接发起合并处理（处理弹窗由页面入口编排）。
 */
const props = defineProps<{
  commentId: number | null
  /** 首次打开时定位的 Tab（如"举报记录"联动） */
  initialTab?: string
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 处理举报：携带待处理的举报记录，由页面入口打开举报处理弹窗 */
  'handle-report': [report: ReportRecord]
  /** 申诉复核：由页面入口打开复核弹窗 */
  'review-appeal': [appeal: AppealRecord]
  /** 处罚用户：由页面入口打开处罚弹窗 */
  punish: [comment: CommentDetail]
  /** 详情内动作（审核 / 处置按钮），由页面入口打开对应弹窗 */
  action: [action: string, comment: CommentDetail]
}>()

const activeTab = ref('context')

const loading = ref(false)
const detail = ref<CommentDetail | null>(null)

// ---------- 各 Tab 数据（按需加载 + 按评论缓存） ----------

const reportList = ref<ReportRecord[]>([])
const opList = ref<OperationRecord[]>([])
const appealList = ref<AppealRecord[]>([])
const loadedTabs = ref<Set<string>>(new Set())

async function loadTab(tab: string): Promise<void> {
  if (!props.commentId || loadedTabs.value.has(tab)) return
  try {
    if (tab === 'reports') {
      reportList.value = (await getReportRecords({ commentId: props.commentId })) as ReportRecord[]
    } else if (tab === 'logs') {
      opList.value = (await getOperationRecords({ commentId: props.commentId })) as OperationRecord[]
    } else if (tab === 'appeals') {
      appealList.value = (await getAppealRecords({ commentId: props.commentId })) as AppealRecord[]
    }
    loadedTabs.value.add(tab)
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

async function loadDetail(): Promise<void> {
  if (!props.commentId) return
  loading.value = true
  try {
    detail.value = (await getCommentDetail(props.commentId)) as CommentDetail
  } catch (err) {
    ElMessage.error(errorText(err))
    detail.value = null
  } finally {
    loading.value = false
  }
}

/** 供父组件在弹窗操作成功后调用：清缓存 + 重载 */
function reload(): void {
  loadedTabs.value = new Set()
  reportList.value = []
  opList.value = []
  appealList.value = []
  void loadDetail()
  if (visible.value) void loadTab(activeTab.value)
}

defineExpose({ reload })

watch(
  () => [visible.value, props.commentId],
  ([open, id]) => {
    if (open && id) {
      activeTab.value = props.initialTab ?? 'context'
      loadedTabs.value = new Set()
      reportList.value = []
      opList.value = []
      appealList.value = []
      void loadDetail()
      void loadTab(activeTab.value)
    }
  },
)

watch(activeTab, (tab) => void loadTab(tab))

// ---------- 检测结果：重新检测 ----------

const detecting = ref(false)

async function rerunDetection(): Promise<void> {
  if (!props.commentId) return
  detecting.value = true
  try {
    const detection = (await getDetection(props.commentId)) as RuleDetectionResult
    if (detail.value) detail.value = { ...detail.value, detection }
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    detecting.value = false
  }
}
</script>
<style scoped lang="scss">
.detail {
  min-height: 300px;

  &__header {
    margin-bottom: 14px;
  }

  &__content {
    padding: 10px 12px;
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-primary);
    background: var(--el-fill-color-light);
    border-radius: 6px;
    white-space: pre-wrap;
    word-break: break-all;
  }

  &__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
  }

  &__actions {
    display: flex;
    gap: 8px;
    margin-top: 10px;
  }

  &__context-user {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
  }

  &__context-time {
    margin-left: 8px;
    font-weight: 400;
    color: var(--el-text-color-placeholder);
  }

  &__floor {
    margin-left: 8px;
  }

  &__context-content {
    margin: 4px 0;
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-regular);
  }

  &__self {
    padding: 10px 12px;
    background: var(--el-color-primary-light-9);
    border-radius: 6px;
  }

  &__parent {
    padding: 6px 0;
    border-bottom: 1px dashed var(--el-border-color-lighter);
  }

  &__divider {
    margin: 12px 0;
  }

  &__section-title {
    margin: 14px 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__alert {
    margin-bottom: 10px;
  }

  &__detect-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  &__time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__detect-items {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__detect-item {
    padding: 8px 10px;
    font-size: 12px;
    line-height: 1.7;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    color: var(--el-text-color-regular);

    &--error {
      background: var(--el-color-danger-light-9);
    }

    &--warning {
      background: var(--el-color-warning-light-9);
    }
  }

  &__detect-label {
    font-weight: 600;
  }

  &__audit-result {
    margin-right: 8px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__audit-reason {
    margin-right: 8px;
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  &__audit-auditor {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__report-comment {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>