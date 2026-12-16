<template>
  <el-drawer v-model="visible" title="专辑详情" size="62%" :close-on-click-modal="false">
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
            <el-descriptions-item label="封面">
              <el-image
                v-if="info.cover"
                :src="info.cover"
                fit="cover"
                :preview-src-list="[info.cover]"
                preview-teleported
                style="width: 56px; height: 56px; border-radius: 6px"
              />
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="专辑 ID">{{ info.id }}</el-descriptions-item>
            <el-descriptions-item label="专辑名称">{{ info.name }}</el-descriptions-item>
            <el-descriptions-item label="所属歌手">{{
              info.artistNames.join(' / ') || '—'
            }}</el-descriptions-item>
            <el-descriptions-item label="专辑状态">
              <el-tag :type="ALBUM_STATUS_META[info.status]?.tagType ?? 'info'" size="small">
                {{ ALBUM_STATUS_META[info.status]?.label ?? info.status }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="展示状态">
              <el-tag :type="VISIBILITY_META[info.visibility]?.tagType ?? 'info'" size="small">
                {{ VISIBILITY_META[info.visibility]?.label ?? info.visibility }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="完整性状态">
              <el-tag
                :type="COMPLETENESS_META[info.completenessStatus]?.tagType ?? 'info'"
                size="small"
              >
                {{ COMPLETENESS_META[info.completenessStatus]?.label ?? info.completenessStatus }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="曲目数">{{ formatNumber(info.trackCount) }}</el-descriptions-item>
            <el-descriptions-item label="发行日期">{{ info.releaseDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="专辑类型">{{ info.albumType }}</el-descriptions-item>
            <el-descriptions-item label="版本类型">
              {{ info.versionType }}
              <el-tag v-if="info.isMain" size="small" type="primary" effect="plain">主版本</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="语言">{{ info.language }}</el-descriptions-item>
            <el-descriptions-item label="唱片公司">{{ info.company || '—' }}</el-descriptions-item>
            <el-descriptions-item label="版本组">{{ info.groupKey }}</el-descriptions-item>
            <el-descriptions-item label="版权信息" :span="2">{{ info.copyright || '—' }}</el-descriptions-item>
            <el-descriptions-item label="简介" :span="2">{{ info.description || '—' }}</el-descriptions-item>
            <el-descriptions-item label="最近操作人">{{ info.operator }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(info.updateTime) }}</el-descriptions-item>
          </el-descriptions>
          <div v-if="info.completenessStatus !== 'complete'" class="detail-fix-entry">
            <el-button type="warning" plain @click="emit('edit', info as Album)">
              去修正完整性问题
            </el-button>
            <span class="detail-fix-entry__hint">修正后需重新提交展示，通过完整性检查才可展示</span>
          </div>
        </el-tab-pane>

        <!-- 曲目列表 -->
        <el-tab-pane label="曲目列表" name="songs" lazy>
          <div class="detail-tab-actions">
            <el-button size="small" type="primary" plain @click="emit('songs', info as Album)">
              曲目管理
            </el-button>
          </div>
          <el-alert
            v-if="songsBlock.error.value"
            type="error"
            :title="`曲目加载失败：${songsBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="songsBlock.load">重试</el-button>
          </el-alert>
          <el-empty
            v-else-if="!songsBlock.loading.value && songsBlock.data.value.length === 0"
            description="暂无曲目，点击「曲目管理」关联歌曲"
            :image-size="80"
          />
          <el-table
            v-else
            v-loading="songsBlock.loading.value"
            :data="songsBlock.data.value"
            border
            stripe
          >
            <el-table-column label="序号" width="70">
              <template #default="{ row }">{{ row.orderNo }}</template>
            </el-table-column>
            <el-table-column prop="songName" label="歌曲名称" min-width="160" show-overflow-tooltip />
            <el-table-column label="歌手" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ (row.artistNames ?? []).join(' / ') }}</template>
            </el-table-column>
            <el-table-column label="时长" width="80">
              <template #default="{ row }">{{ formatDuration(row.durationSec) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="SONG_STATUS_META[row.status as SongStatus]?.tagType ?? 'info'" size="small">
                  {{ SONG_STATUS_META[row.status as SongStatus]?.label ?? row.status }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 版本关系 -->
        <el-tab-pane label="版本关系" name="versions" lazy>
          <div class="detail-tab-actions">
            <span class="detail-tab-actions__hint">
              版本组「{{ versionsBlock.data.value.groupKey }}」共
              {{ versionsBlock.data.value.versions.length }} 个版本
            </span>
            <el-button size="small" type="primary" plain @click="emit('versions', info as Album)">
              版本管理
            </el-button>
          </div>
          <el-table
            v-loading="versionsBlock.loading.value"
            :data="versionsBlock.data.value.versions"
            border
            stripe
          >
            <el-table-column prop="name" label="版本名称" min-width="180" show-overflow-tooltip />
            <el-table-column prop="versionType" label="版本类型" width="100" />
            <el-table-column prop="releaseDate" label="发行日期" width="110" />
            <el-table-column prop="trackCount" label="曲目数" width="80" />
            <el-table-column label="主版本" width="90">
              <template #default="{ row }">
                <el-tag v-if="row.isMain" type="primary" size="small">主版本</el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 完整性检查 -->
        <el-tab-pane label="完整性检查" name="completeness" lazy>
          <el-alert
            v-if="completenessBlock.error.value"
            type="error"
            :title="`完整性检查加载失败：${completenessBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="completenessBlock.load">重试</el-button>
          </el-alert>
          <template v-else>
            <el-alert
              :type="
                completenessBlock.data.value.status === 'complete'
                  ? 'success'
                  : completenessBlock.data.value.status === 'broken'
                    ? 'error'
                    : 'warning'
              "
              :title="completenessBlock.data.value.summary"
              :closable="false"
              class="detail-completeness__summary"
            />
            <div class="detail-completeness__actions">
              <el-button
                size="small"
                :icon="RefreshRight"
                :loading="completenessBlock.loading.value"
                @click="completenessBlock.load"
              >
                重新检查
              </el-button>
              <el-button
                v-if="completenessBlock.data.value.status !== 'complete'"
                size="small"
                type="warning"
                plain
                @click="emit('edit', info as Album)"
              >
                去修正
              </el-button>
            </div>
            <el-table :data="completenessBlock.data.value.items" border size="small">
              <el-table-column prop="label" label="检查项" width="110" />
              <el-table-column label="状态" width="100">
                <template #default="{ row }">
                  <el-tag
                    :type="
                      row.status === 'pass' ? 'success' : row.status === 'error' ? 'danger' : 'warning'
                    "
                    size="small"
                  >
                    {{ row.status === 'pass' ? '通过' : row.status === 'error' ? '关联异常' : '缺失' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="detail" label="明细" min-width="300" show-overflow-tooltip />
            </el-table>

            <!-- 最近一次提交展示的检查记录 -->
            <template v-if="(info.auditRecords ?? []).length > 0">
              <el-divider content-position="left">提交展示记录</el-divider>
              <el-table :data="info.auditRecords" border size="small">
                <el-table-column label="结果" width="100">
                  <template #default="{ row }">
                    <el-tag
                      :type="row.status === 'passed' ? 'success' : row.status === 'blocked' ? 'danger' : 'info'"
                      size="small"
                    >
                      {{ row.status === 'passed' ? '放行' : row.status === 'blocked' ? '拦截' : '已提交' }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column prop="checker" label="检查方" width="140" />
                <el-table-column prop="comment" label="说明" min-width="260" show-overflow-tooltip />
                <el-table-column label="时间" width="160">
                  <template #default="{ row }">{{ formatDateTime(row.time) }}</template>
                </el-table-column>
              </el-table>
            </template>
          </template>
        </el-tab-pane>

        <!-- 关联校验 -->
        <el-tab-pane label="关联校验" name="validation" lazy>
          <el-alert
            v-if="validationBlock.error.value"
            type="error"
            :title="`关联校验加载失败：${validationBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="validationBlock.load">重试</el-button>
          </el-alert>
          <template v-else>
            <el-alert
              :type="
                validationBlock.data.value.status === 'pass'
                  ? 'success'
                  : validationBlock.data.value.status === 'error'
                    ? 'error'
                    : 'warning'
              "
              :title="
                validationBlock.data.value.status === 'pass'
                  ? '关联校验全部通过'
                  : validationBlock.data.value.status === 'error'
                    ? '关联校验存在错误项，请按建议处理'
                    : '关联校验存在警告项，请评估处理建议'
              "
              :closable="false"
              class="detail-completeness__summary"
            />
            <div class="detail-completeness__actions">
              <el-button
                size="small"
                :icon="RefreshRight"
                :loading="validationBlock.loading.value"
                @click="validationBlock.load"
              >
                重新校验
              </el-button>
            </div>
            <el-table :data="validationBlock.data.value.items" border size="small">
              <el-table-column prop="label" label="校验项" width="120" />
              <el-table-column label="结果" width="90">
                <template #default="{ row }">
                  <el-tag
                    :type="
                      row.status === 'pass' ? 'success' : row.status === 'error' ? 'danger' : 'warning'
                    "
                    size="small"
                  >
                    {{ row.status === 'pass' ? '通过' : row.status === 'error' ? '错误' : '警告' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="message" label="说明" min-width="240" show-overflow-tooltip />
              <el-table-column prop="suggestion" label="处理建议" min-width="240" show-overflow-tooltip>
                <template #default="{ row }">{{ row.suggestion || '—' }}</template>
              </el-table-column>
            </el-table>
          </template>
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
            <el-table-column prop="action" label="动作" width="110" />
            <el-table-column prop="detail" label="内容" min-width="260" show-overflow-tooltip />
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import {
  checkCompleteness,
  detail,
  getOperationRecords,
  getSongs,
  getVersions,
  validateRelations,
} from '@/api/album'
import type {
  Album,
  AlbumDetail,
  AlbumSong,
  AlbumVersionSummary,
  CompletenessResult,
  OperationRecord,
  ValidationResult,
} from '@/views/album/types'
import type { SongStatus } from '@/views/music/types'
import { formatDateTime, formatNumber } from '@/utils/format'
import { useBlock } from '@/composables/useBlock'
import { COMPLETENESS_META, VISIBILITY_META, ALBUM_STATUS_META } from '@/views/album/constants'
import { SONG_STATUS_META } from '@/views/music/constants'

/**
 * 专辑详情抽屉：6 个 Tab 独立懒加载、独立错误处理（useBlock 区块级隔离）。
 * 完整性检查 Tab 展示缺失项明细并提供"去修正"入口；曲目列表 / 版本关系 Tab
 * 提供"曲目管理 / 版本管理"入口（由父组件打开对应弹窗）。
 */
const props = defineProps<{
  albumId: number | null
}>()

const emit = defineEmits<{
  /** 去修正（完整性 Tab）→ 父组件打开编辑抽屉 */
  edit: [album: Album]
  /** 曲目管理入口 */
  songs: [album: Album]
  /** 版本管理入口 */
  versions: [album: Album]
}>()

const visible = defineModel<boolean>({ required: true })

// ---------- 基础信息 ----------

const infoBlock = useBlock<AlbumDetail | null>(() => detail(props.albumId ?? 0), null)
const info = computed(() => infoBlock.data.value)

watch(
  [visible, () => props.albumId],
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

type TabKey = 'basic' | 'songs' | 'versions' | 'completeness' | 'validation' | 'ops'

const activeTab = ref<TabKey>('basic')
const loadedTabs = new Set<TabKey>(['basic'])

const songsBlock = useBlock<AlbumSong[]>(() => getSongs(props.albumId ?? 0), [])
const versionsBlock = useBlock<{ groupKey: string; versions: AlbumVersionSummary[] }>(
  () => getVersions(props.albumId ?? 0),
  { groupKey: '', versions: [] },
)
const completenessBlock = useBlock<CompletenessResult>(() => checkCompleteness(props.albumId ?? 0), {
  status: 'complete',
  items: [],
  summary: '',
})
const validationBlock = useBlock<ValidationResult>(() => validateRelations(props.albumId ?? 0), {
  status: 'pass',
  items: [],
  checkedAt: '',
})
const opsBlock = useBlock<OperationRecord[]>(() => getOperationRecords(props.albumId ?? 0), [])

function onTabChange(key: string | number): void {
  const tab = key as TabKey
  if (loadedTabs.has(tab)) return
  loadedTabs.add(tab)
  if (tab === 'songs') void songsBlock.load()
  if (tab === 'versions') void versionsBlock.load()
  if (tab === 'completeness') void completenessBlock.load()
  if (tab === 'validation') void validationBlock.load()
  if (tab === 'ops') void opsBlock.load()
}

// ---------- 展示辅助 ----------

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '-'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/** 父组件在曲目 / 展示等操作成功后调用：原地刷新已加载的 Tab（抽屉保持打开） */
function reload(): void {
  void infoBlock.load()
  if (loadedTabs.has('songs')) void songsBlock.load()
  if (loadedTabs.has('versions')) void versionsBlock.load()
  if (loadedTabs.has('completeness')) void completenessBlock.load()
  if (loadedTabs.has('validation')) void validationBlock.load()
  if (loadedTabs.has('ops')) void opsBlock.load()
}

defineExpose({ reload })
</script>
<style scoped lang="scss">
.detail-tab-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;

  &__hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.detail-completeness {
  &__summary {
    margin-bottom: 10px;
  }

  &__actions {
    display: flex;
    gap: 8px;
    margin-bottom: 10px;
  }
}

.detail-fix-entry {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 12px;

  &__hint {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>