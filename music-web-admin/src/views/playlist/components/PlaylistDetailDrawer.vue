<template>
  <el-drawer
    v-model="visible"
    :title="`歌单详情 - ${detail?.name ?? ''}`"
    size="780px"
    destroy-on-close
  >
    <div v-loading="loading" class="detail">
      <template v-if="detail">
        <!-- 头部：封面 + 名称 + 状态标签 -->
        <div class="detail__header">
          <el-image
            v-if="detail.cover"
            :src="detail.cover"
            fit="cover"
            class="detail__cover"
            :preview-src-list="[detail.cover]"
            preview-teleported
          />
          <span v-else class="detail__cover detail__cover--fallback">{{ detail.name.slice(0, 1) }}</span>
          <div class="detail__meta">
            <div class="detail__name">{{ detail.name }}</div>
            <div class="detail__tags">
              <el-tag size="small">{{ detail.playlistType }}</el-tag>
              <el-tag
                :type="AUDIT_STATUS_META[detail.auditStatus]?.tagType ?? 'info'"
                size="small"
              >
                {{ AUDIT_STATUS_META[detail.auditStatus]?.label }}
              </el-tag>
              <el-tag
                :type="DISPLAY_STATUS_META[detail.displayStatus]?.tagType ?? 'info'"
                size="small"
              >
                {{ DISPLAY_STATUS_META[detail.displayStatus]?.label }}
              </el-tag>
              <el-tag
                :type="FEATURE_STATUS_META[detail.featureStatus]?.tagType ?? 'info'"
                size="small"
              >
                {{ FEATURE_STATUS_META[detail.featureStatus]?.label }}
              </el-tag>
              <el-tag
                :type="QUALITY_STATUS_META[detail.qualityStatus]?.tagType ?? 'info'"
                size="small"
                effect="plain"
              >
                质量：{{ QUALITY_STATUS_META[detail.qualityStatus]?.label }}
              </el-tag>
            </div>
            <div class="detail__actions">
              <el-button
                v-if="detail.auditStatus === 'pending'"
                size="small"
                type="primary"
                plain
                @click="emit('action', 'audit', detail)"
              >
                去审核
              </el-button>
              <el-button
                v-if="detail.auditStatus === 'approved' && detail.qualityStatus !== 'error'"
                size="small"
                type="warning"
                plain
                @click="emit('action', 'feature', detail)"
              >
                精选设置
              </el-button>
            </div>
          </div>
        </div>

        <el-tabs v-model="activeTab">
          <!-- Tab 1：基础信息 -->
          <el-tab-pane label="基础信息" name="basic">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="歌单 ID">{{ detail.id }}</el-descriptions-item>
              <el-descriptions-item label="创建者">{{ detail.creator }}</el-descriptions-item>
              <el-descriptions-item label="歌单类型">{{ detail.playlistType }}</el-descriptions-item>
              <el-descriptions-item label="歌曲数量">{{ formatNumber(detail.songCount) }}</el-descriptions-item>
              <el-descriptions-item label="未处理举报">{{ detail.reportCount }} 条</el-descriptions-item>
              <el-descriptions-item label="最近操作人">{{ detail.operator }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createTime) }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updateTime) }}</el-descriptions-item>
              <el-descriptions-item label="简介" :span="2">
                {{ detail.description || '—' }}
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <!-- Tab 2：歌曲列表 -->
          <el-tab-pane :label="`歌曲列表（${songs.length}）`" name="songs" lazy>
            <el-table :data="songs" size="small" border>
              <el-table-column prop="orderNo" label="#" width="56" align="center" />
              <el-table-column prop="songName" label="歌曲名称" min-width="150" show-overflow-tooltip />
              <el-table-column label="歌手" min-width="130" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ (row as PlaylistSong).artistNames.join(' / ') }}
                </template>
              </el-table-column>
              <el-table-column label="时长" width="80" align="center">
                <template #default="{ row }">
                  {{ durationText((row as PlaylistSong).durationSec) }}
                </template>
              </el-table-column>
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag size="small" :type="(row as PlaylistSong).status === 'online' ? 'success' : 'info'">
                    {{ (row as PlaylistSong).status === 'online' ? '已上架' : '未上架' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="资源有效性" width="140">
                <template #default="{ row }">
                  <el-tooltip
                    :content="(row as PlaylistSong).invalidReason ?? ''"
                    :disabled="!(row as PlaylistSong).invalidReason"
                    placement="top"
                  >
                    <el-tag
                      size="small"
                      :type="RESOURCE_META[(row as PlaylistSong).resourceStatus]?.tagType ?? 'info'"
                    >
                      {{ RESOURCE_META[(row as PlaylistSong).resourceStatus]?.label }}
                    </el-tag>
                  </el-tooltip>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- Tab 3：审核记录 -->
          <el-tab-pane :label="`审核记录（${auditHistory.length}）`" name="audits" lazy>
            <el-timeline v-if="auditHistory.length > 0">
              <el-timeline-item
                v-for="record in auditHistory"
                :key="record.id"
                :timestamp="formatDateTime(record.time)"
                :type="
                  record.result === 'approved'
                    ? 'success'
                    : record.result === 'rejected'
                      ? 'danger'
                      : record.result === 'offline'
                        ? 'info'
                        : 'warning'
                "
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

          <!-- Tab 4：操作记录 -->
          <el-tab-pane :label="`操作记录（${opRecords.length}）`" name="records" lazy>
            <el-table :data="opRecords" size="small" border>
              <el-table-column prop="time" label="时间" width="160">
                <template #default="{ row }">{{ formatDateTime((row as OperationRecord).time) }}</template>
              </el-table-column>
              <el-table-column prop="operator" label="操作人" width="100" />
              <el-table-column prop="action" label="动作" width="110" />
              <el-table-column prop="detail" label="明细" min-width="240" show-overflow-tooltip />
            </el-table>
          </el-tab-pane>

          <!-- Tab 5：精选排期 -->
          <el-tab-pane :label="`精选排期（${schedules.length}）`" name="schedules" lazy>
            <el-table v-if="schedules.length > 0" :data="schedules" size="small" border>
              <el-table-column prop="position" label="推荐位" width="120" />
              <el-table-column prop="startTime" label="开始时间" width="160" />
              <el-table-column prop="endTime" label="结束时间" width="160" />
              <el-table-column prop="sortOrder" label="顺序" width="70" align="center" />
              <el-table-column label="状态" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="(row as FeatureSchedule).enabled ? 'success' : 'info'" size="small">
                    {{ (row as FeatureSchedule).enabled ? '启用中' : '已停用' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="createTime" label="创建时间" min-width="160">
                <template #default="{ row }">{{ formatDateTime((row as FeatureSchedule).createTime) }}</template>
              </el-table-column>
            </el-table>
            <el-empty v-else description="该歌单暂无精选排期" :image-size="60" />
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
              <el-table-column prop="reasonText" label="补充说明" min-width="160" show-overflow-tooltip />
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
              <el-table-column label="处理结果" min-width="180">
                <template #default="{ row }">
                  <template v-if="(row as ReportRecord).status !== 'pending'">
                    <el-tag
                      v-if="(row as ReportRecord).handleResult"
                      :type="REPORT_HANDLE_META[(row as ReportRecord).handleResult as 'linkage_audit' | 'offline' | 'ignore']?.tagType ?? 'info'"
                      size="small"
                      effect="plain"
                    >
                      {{ REPORT_HANDLE_META[(row as ReportRecord).handleResult as 'linkage_audit' | 'offline' | 'ignore']?.label }}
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

          <!-- Tab 7：运营数据（独立组件：指标 + 图表 + 时间 / 推荐位筛选 + 导出） -->
          <el-tab-pane label="运营数据" name="stats" lazy>
            <StatsPanel v-if="props.playlistId" :playlist-id="props.playlistId" />
          </el-tab-pane>
        </el-tabs>
      </template>
      <el-empty v-else-if="!loading" description="未找到歌单" :image-size="60" />
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  getFeatureSchedules,
  getOperationRecords,
  getPlaylistDetail,
  getReportRecords,
  getSongs,
} from '@/api/playlist'
import type {
  AuditRecord,
  FeatureSchedule,
  OperationRecord,
  Playlist,
  PlaylistDetail,
  PlaylistSong,
  ReportRecord,
} from '@/views/playlist/types'
import {
  AUDIT_STATUS_META,
  DISPLAY_STATUS_META,
  FEATURE_STATUS_META,
  QUALITY_STATUS_META,
  REPORT_HANDLE_META,
  REPORT_REASON_META,
  REPORT_STATUS_META,
} from '@/views/playlist/constants'
import { errorText } from '@/views/playlist/utils'
import StatsPanel from '@/views/playlist/components/StatsPanel.vue'
import { formatDateTime, formatNumber } from '@/utils/format'

/**
 * 歌单详情抽屉：Tab 结构 = 基础信息 / 歌曲列表 / 审核记录 / 操作记录 /
 * 精选排期 / 举报记录 / 运营数据。
 * 各 Tab 数据按需加载并按歌单 ID 缓存；举报记录 Tab 中待处理举报可直接发起处理
 * （实际处理弹窗由页面入口编排）。
 */
const props = defineProps<{
  playlistId: number | null
  /** 首次打开时定位的 Tab（如"举报记录"联动） */
  initialTab?: string
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 处理举报：携带待处理的举报记录，由页面入口打开处理弹窗 */
  'handle-report': [report: ReportRecord]
  /** 基础信息中的动作按钮（审核 / 精选），由页面入口打开对应弹窗 */
  action: [action: string, playlist: Playlist]
}>()

const activeTab = ref('basic')

const loading = ref(false)
const detail = ref<PlaylistDetail | null>(null)

// ---------- 各 Tab 数据（按需加载 + 按歌单缓存） ----------

const songs = ref<PlaylistSong[]>([])
const schedules = ref<FeatureSchedule[]>([])
const reportList = ref<ReportRecord[]>([])
const opRecords = ref<OperationRecord[]>([])
const loadedTabs = ref<Set<string>>(new Set())

async function loadTab(tab: string): Promise<void> {
  if (!props.playlistId || loadedTabs.value.has(tab)) return
  try {
    if (tab === 'songs') {
      songs.value = (await getSongs(props.playlistId)) as PlaylistSong[]
    } else if (tab === 'schedules') {
      schedules.value = (await getFeatureSchedules({ playlistId: props.playlistId })) as FeatureSchedule[]
    } else if (tab === 'reports') {
      reportList.value = (await getReportRecords({ playlistId: props.playlistId })) as ReportRecord[]
    } else if (tab === 'records') {
      opRecords.value = (await getOperationRecords(props.playlistId)) as OperationRecord[]
    }
    loadedTabs.value.add(tab)
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

/** 打开 / 数据变化后重载：清缓存并重新拉取基础信息与当前 Tab */
async function loadDetail(): Promise<void> {
  if (!props.playlistId) return
  loading.value = true
  try {
    detail.value = (await getPlaylistDetail(props.playlistId)) as PlaylistDetail
  } catch (err) {
    ElMessage.error(errorText(err))
    detail.value = null
  } finally {
    loading.value = false
  }
}

/** 供父组件在弹窗操作成功后调用：清缓存 + 重载，保证各 Tab 数据最新 */
function reload(): void {
  loadedTabs.value = new Set()
  songs.value = []
  schedules.value = []
  reportList.value = []
  opRecords.value = []
  void loadDetail()
  if (visible.value) void loadTab(activeTab.value)
}

defineExpose({ reload })

watch(
  () => [visible.value, props.playlistId],
  ([open, id]) => {
    if (open && id) {
      activeTab.value = props.initialTab ?? 'basic'
      loadedTabs.value = new Set()
      songs.value = []
      schedules.value = []
      reportList.value = []
      opRecords.value = []
      void loadDetail()
      void loadTab(activeTab.value)
    }
  },
)

watch(activeTab, (tab) => void loadTab(tab))

// ---------- 展示辅助 ----------

/** 歌曲时长格式化：秒 -> m:ss */
function durationText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** 资源有效性标签 */
const RESOURCE_META: Record<PlaylistSong['resourceStatus'], { label: string; tagType: 'success' | 'warning' | 'danger' }> = {
  valid: { label: '有效', tagType: 'success' },
  invalid: { label: '失效', tagType: 'warning' },
  missing: { label: '缺失', tagType: 'danger' },
}

const auditHistory = computed<AuditRecord[]>(() =>
  [...(detail.value?.auditRecords ?? [])].sort((a, b) => b.time.localeCompare(a.time)),
)
</script>
<style scoped lang="scss">
.detail {
  min-height: 300px;

  &__header {
    display: flex;
    gap: 14px;
    margin-bottom: 14px;
  }

  &__cover {
    flex-shrink: 0;
    width: 88px;
    height: 88px;
    border-radius: 8px;

    &--fallback {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 32px;
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }
  }

  &__meta {
    flex: 1;
    min-width: 0;
  }

  &__name {
    font-size: 17px;
    font-weight: 700;
    color: var(--el-text-color-primary);
  }

  &__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  &__actions {
    margin-top: 10px;
  }

  &__audit-result {
    font-weight: 600;
    margin-right: 8px;
    color: var(--el-text-color-primary);
  }

  &__audit-reason {
    font-size: 12px;
    margin-right: 8px;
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