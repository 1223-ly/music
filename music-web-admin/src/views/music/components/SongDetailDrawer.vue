<template>
  <el-drawer v-model="visible" title="歌曲详情" size="62%" :close-on-click-modal="false">
    <el-alert
      v-if="infoBlock.error.value"
      type="error"
      :title="`详情加载失败：${infoBlock.error.value}`"
      :closable="false"
    >
      <el-button size="small" :icon="RefreshRight" @click="infoBlock.load">重试</el-button>
    </el-alert>

    <el-skeleton v-else-if="infoBlock.loading.value" :rows="5" animated />

    <template v-else-if="info">
      <el-tabs v-model="activeTab" @tab-change="onTabChange">
        <!-- 基础信息 -->
        <el-tab-pane label="基础信息" name="basic">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="歌曲 ID">{{ info.id }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="SONG_STATUS_META[info.status]?.tagType ?? 'info'" size="small">
                {{ SONG_STATUS_META[info.status]?.label ?? info.status }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="歌曲名称">{{ info.name }}</el-descriptions-item>
            <el-descriptions-item label="歌手">{{
              info.artistNames.join(' / ')
            }}</el-descriptions-item>
            <el-descriptions-item label="专辑">{{ info.albumName || '—' }}</el-descriptions-item>
            <el-descriptions-item label="时长">{{
              formatDuration(info.durationSec)
            }}</el-descriptions-item>
            <el-descriptions-item label="分类">{{ info.category }}</el-descriptions-item>
            <el-descriptions-item label="语言">{{ info.language }}</el-descriptions-item>
            <el-descriptions-item label="标签" :span="2">
              <el-tag v-for="tag in info.tags" :key="tag" size="small" class="detail-tag">{{
                tag
              }}</el-tag>
              <span v-if="info.tags.length === 0">—</span>
            </el-descriptions-item>
            <el-descriptions-item label="发行日期">{{
              info.releaseDate || '—'
            }}</el-descriptions-item>
            <el-descriptions-item label="播放量">{{
              formatNumber(info.playCount)
            }}</el-descriptions-item>
            <el-descriptions-item label="简介" :span="2">{{
              info.description || '—'
            }}</el-descriptions-item>
            <el-descriptions-item label="最近操作人">{{ info.operator }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{
              formatDateTime(info.updateTime)
            }}</el-descriptions-item>
            <el-descriptions-item v-if="info.lastAuditComment" label="最近审核意见" :span="2">
              <span class="detail-audit-comment">{{ info.lastAuditComment }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </el-tab-pane>

        <!-- 资源信息：格式 / 大小 / 时长 / 可访问状态 / 校验结果 -->
        <el-tab-pane label="资源信息" name="files" lazy>
          <el-table :data="info.files" border stripe>
            <el-table-column label="类型" width="80">
              <template #default="{ row }">{{
                FILE_TYPE_LABELS[row.type as keyof typeof FILE_TYPE_LABELS] ?? row.type
              }}</template>
            </el-table-column>
            <el-table-column prop="name" label="文件名" min-width="180" show-overflow-tooltip />
            <el-table-column prop="format" label="格式" width="70" />
            <el-table-column label="大小" width="100">
              <template #default="{ row }">{{ formatSize(row.sizeBytes) }}</template>
            </el-table-column>
            <el-table-column label="时长" width="80">
              <template #default="{ row }">{{
                row.durationSec ? formatDuration(row.durationSec) : '—'
              }}</template>
            </el-table-column>
            <el-table-column label="可访问状态" width="100">
              <template #default="{ row }">
                <el-link type="primary" :href="row.url" target="_blank">查看文件</el-link>
              </template>
            </el-table-column>
            <el-table-column label="校验结果" min-width="200">
              <template #default="{ row }">
                <el-tag
                  :type="FILE_CHECK_META[row.checkStatus as string]?.tagType ?? 'info'"
                  size="small"
                >
                  {{ FILE_CHECK_META[row.checkStatus as string]?.label ?? row.checkStatus }}
                </el-tag>
                <span class="detail-check-message">{{ row.checkMessage }}</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 播放统计 -->
        <el-tab-pane label="播放统计" name="stats" lazy>
          <div class="detail-stats">
            <div class="detail-stats__value">{{ formatNumber(info.playCount) }}</div>
            <div class="detail-stats__label">
              累计播放量（统计口径：有效播放事件，过滤 &lt;3 秒播放）
            </div>
            <div class="detail-stats__trend">
              <div v-for="(value, index) in trend" :key="index" class="detail-stats__day">
                <span class="detail-stats__num">{{ value }}</span>
                <Sparkline
                  :values="[trend[index] ?? 0, trend[(index + 1) % 7] ?? 0]"
                  :width="46"
                  :height="18"
                />
                <span class="detail-stats__day-label">{{ days[index] }}</span>
              </div>
            </div>
            <div class="detail-stats__note">
              更新频率：T+1；统计范围：全部端（App / Web / 车机）
            </div>
          </div>
        </el-tab-pane>

        <!-- 关联内容 -->
        <el-tab-pane label="关联内容" name="related" lazy>
          <el-empty
            v-if="relatedContent.length === 0"
            description="暂无关联的歌单或推荐位"
            :image-size="80"
          />
          <el-table v-else :data="relatedContent" border stripe>
            <el-table-column prop="type" label="内容类型" width="120" />
            <el-table-column prop="name" label="内容名称" min-width="260" />
          </el-table>
        </el-tab-pane>

        <!-- 审核记录 -->
        <el-tab-pane label="审核记录" name="audit" lazy>
          <el-alert
            v-if="auditBlock.error.value"
            type="error"
            :title="`审核记录加载失败：${auditBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="auditBlock.load">重试</el-button>
          </el-alert>
          <el-empty
            v-else-if="!auditBlock.loading.value && auditBlock.data.value.length === 0"
            description="暂无审核记录"
            :image-size="80"
          />
          <el-table
            v-else
            v-loading="auditBlock.loading.value"
            :data="auditBlock.data.value"
            border
            stripe
          >
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag
                  :type="
                    row.status === 'approved'
                      ? 'success'
                      : row.status === 'rejected'
                        ? 'danger'
                        : 'warning'
                  "
                  size="small"
                >
                  {{
                    row.status === 'approved'
                      ? '通过'
                      : row.status === 'rejected'
                        ? '驳回'
                        : '已提交'
                  }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="auditor" label="审核人" width="110" />
            <el-table-column
              prop="comment"
              label="审核意见"
              min-width="220"
              show-overflow-tooltip
            />
            <el-table-column label="时间" min-width="150">
              <template #default="{ row }">{{ formatDateTime(row.time) }}</template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 操作记录 -->
        <el-tab-pane label="操作记录" name="ops" lazy>
          <el-alert
            v-if="opsBlock.error.value"
            type="error"
            :title="`操作记录加载失败：${opsBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="opsBlock.load">重试</el-button>
          </el-alert>
          <el-empty
            v-else-if="!opsBlock.loading.value && opsBlock.data.value.length === 0"
            description="暂无操作记录"
            :image-size="80"
          />
          <el-table
            v-else
            v-loading="opsBlock.loading.value"
            :data="opsBlock.data.value"
            border
            stripe
          >
            <el-table-column label="时间" min-width="150">
              <template #default="{ row }">{{ formatDateTime(row.time) }}</template>
            </el-table-column>
            <el-table-column prop="operator" label="操作人" width="100" />
            <el-table-column prop="action" label="动作" width="100" />
            <el-table-column prop="detail" label="内容" min-width="260" show-overflow-tooltip />
          </el-table>
        </el-tab-pane>

        <!-- 版权信息 -->
        <el-tab-pane label="版权信息" name="copyright" lazy>
          <template v-if="copyrightBlock.data.value">
            <el-descriptions :column="2" border>
              <el-descriptions-item label="版权来源">{{
                copyrightBlock.data.value.source
              }}</el-descriptions-item>
              <el-descriptions-item label="授权方">{{
                copyrightBlock.data.value.licensor
              }}</el-descriptions-item>
              <el-descriptions-item label="授权范围" :span="2">{{
                copyrightBlock.data.value.scope
              }}</el-descriptions-item>
              <el-descriptions-item label="授权期限" :span="2">
                {{ copyrightBlock.data.value.startDate }} 至
                {{ copyrightBlock.data.value.endDate ?? '长期' }}
              </el-descriptions-item>
              <el-descriptions-item label="下架要求">
                {{ copyrightBlock.data.value.takedownRequired ? '授权到期需下架' : '无' }}
              </el-descriptions-item>
              <el-descriptions-item label="备注">{{
                copyrightBlock.data.value.remark || '—'
              }}</el-descriptions-item>
            </el-descriptions>
          </template>
          <el-empty v-else description="暂未维护版权信息" :image-size="80">
            <el-button v-if="info" type="primary" @click="emit('editCopyright', info as Song)">
              去维护版权信息
            </el-button>
          </el-empty>
          <div v-if="copyrightBlock.data.value" class="detail-copyright-actions">
            <el-button v-if="info" size="small" @click="emit('editCopyright', info as Song)">
              编辑版权信息
            </el-button>
          </div>
        </el-tab-pane>
      </el-tabs>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import { auditRecords, copyrightInfo, detail, operationRecords } from '@/api/music'
import type { AuditRecord, CopyrightInfo, OperationRecord, Song } from '@/views/music/types'
import { formatDateTime, formatNumber } from '@/utils/format'
import { useBlock } from '@/composables/useBlock'
import { FILE_CHECK_META, FILE_TYPE_LABELS, SONG_STATUS_META } from '@/views/music/constants'
import Sparkline from '@/views/user/components/Sparkline.vue'

/**
 * 歌曲详情抽屉：7 个 Tab 独立懒加载、独立错误处理。
 * 资源信息展示格式 / 大小 / 时长 / 可访问状态 / 校验结果；
 * 播放统计为近 7 天迷你趋势（演示数据，真实后端由统计服务提供）。
 */
const props = defineProps<{
  songId: number | null
}>()

const emit = defineEmits<{
  /** 版权信息维护入口（父组件打开版权弹窗） */
  editCopyright: [song: Song]
}>()

const visible = defineModel<boolean>({ required: true })

// ---------- 基础信息 ----------

const infoBlock = useBlock<Song | null>(() => detail(props.songId ?? 0), null)
const info = computed(() => infoBlock.data.value)

watch(
  [visible, () => props.songId],
  ([open, id]) => {
    if (open && id) {
      loadedTabs.clear()
      loadedTabs.add('basic')
      activeTab.value = 'basic'
      void infoBlock.load()
    }
  },
  { immediate: true },
)

// ---------- Tab 懒加载 ----------

type TabKey = 'basic' | 'files' | 'stats' | 'related' | 'audit' | 'ops' | 'copyright'

const activeTab = ref<TabKey>('basic')
const loadedTabs = new Set<TabKey>(['basic'])

const auditBlock = useBlock<AuditRecord[]>(() => auditRecords(props.songId ?? 0), [])
const opsBlock = useBlock<OperationRecord[]>(() => operationRecords(props.songId ?? 0), [])
const copyrightBlock = useBlock<CopyrightInfo | null>(() => copyrightInfo(props.songId ?? 0), null)

function onTabChange(key: string | number): void {
  const tab = key as TabKey
  if (loadedTabs.has(tab)) return
  loadedTabs.add(tab)
  if (tab === 'audit') void auditBlock.load()
  if (tab === 'ops') void opsBlock.load()
  if (tab === 'copyright') void copyrightBlock.load()
}

// ---------- 播放统计（演示：近 7 天趋势由 id 生成稳定伪随机序列） ----------

const trend = computed<number[]>(() => {
  const id = props.songId ?? 0
  const base = 50 + (id % 40)
  return Array.from({ length: 7 }, (_, i) => Math.round(base * (Math.sin(i * 2.1 + id) * 0.3 + 1)))
})

const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

// ---------- 关联内容（演示数据） ----------

const relatedContent = computed(() => {
  const id = props.songId ?? 0
  if (id % 3 === 0) return []
  return [
    { type: '歌单', name: `深夜写代码（含本曲，位次 ${(id % 20) + 1}）` },
    { type: '歌单', name: `通勤能量站（含本曲）` },
    { type: '推荐位', name: '新歌首发轮播图' },
  ]
})

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '-'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

function formatSize(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}
</script>
<style scoped lang="scss">
.detail-tag {
  margin-right: 4px;
}

.detail-audit-comment {
  color: var(--el-color-danger);
}

.detail-check-message {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail-stats {
  padding: 8px 4px;

  &__value {
    font-size: 26px;
    font-weight: 700;
    color: var(--el-text-color-primary);
  }

  &__label {
    margin: 4px 0 16px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__trend {
    display: flex;
    gap: 16px;
    justify-content: space-between;
  }

  &__day {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    align-items: center;
    padding: 8px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__num {
    font-size: 14px;
    font-weight: 600;
  }

  &__day-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__note {
    margin-top: 12px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}

.detail-copyright-actions {
  margin-top: 12px;
}
</style>