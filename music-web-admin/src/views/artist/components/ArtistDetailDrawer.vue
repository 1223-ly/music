<template>
  <el-drawer v-model="visible" title="歌手详情" size="62%" :close-on-click-modal="false">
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
            <el-descriptions-item label="头像">
              <el-image
                v-if="info.avatar"
                :src="info.avatar"
                fit="cover"
                :preview-src-list="[info.avatar]"
                preview-teleported
                style="width: 56px; height: 56px; border-radius: 50%"
              />
              <span v-else>—</span>
            </el-descriptions-item>
            <el-descriptions-item label="歌手 ID">{{ info.id }}</el-descriptions-item>
            <el-descriptions-item label="姓名">{{ info.name }}</el-descriptions-item>
            <el-descriptions-item label="艺名">{{ info.stageName }}</el-descriptions-item>
            <el-descriptions-item label="资料审核状态">
              <el-tag
                :type="AUDIT_STATUS_META[info.auditStatus]?.tagType ?? 'info'"
                size="small"
              >
                {{ AUDIT_STATUS_META[info.auditStatus]?.label ?? info.auditStatus }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="展示状态">
              <el-tag :type="VISIBILITY_META[info.visibility]?.tagType ?? 'info'" size="small">
                {{ VISIBILITY_META[info.visibility]?.label ?? info.visibility }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="地区">{{ info.region }}</el-descriptions-item>
            <el-descriptions-item label="性别">{{ genderLabel }}</el-descriptions-item>
            <el-descriptions-item label="出生日期">{{ info.birthday || '—' }}</el-descriptions-item>
            <el-descriptions-item label="出道时间">{{ info.debutDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="所属公司">{{ info.company || '—' }}</el-descriptions-item>
            <el-descriptions-item label="分类">
              <el-tag v-for="tag in info.categoryNames" :key="tag" size="small" class="detail-tag">
                {{ tag }}
              </el-tag>
              <span v-if="info.categoryNames.length === 0">—</span>
            </el-descriptions-item>
            <el-descriptions-item label="风格标签" :span="2">
              <el-tag
                v-for="tag in info.tags"
                :key="tag"
                size="small"
                effect="plain"
                class="detail-tag"
              >
                {{ tag }}
              </el-tag>
              <span v-if="info.tags.length === 0">—</span>
            </el-descriptions-item>
            <el-descriptions-item label="歌曲数">{{ formatNumber(info.songCount) }}</el-descriptions-item>
            <el-descriptions-item label="专辑数">{{ formatNumber(info.albumCount) }}</el-descriptions-item>
            <el-descriptions-item label="简介" :span="2">{{ info.description || '—' }}</el-descriptions-item>
            <el-descriptions-item label="最近操作人">{{ info.operator }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatDateTime(info.updateTime) }}</el-descriptions-item>
            <el-descriptions-item v-if="info.lastAuditComment" label="最近审核意见" :span="2">
              <span class="detail-audit-comment">{{ info.lastAuditComment }}</span>
            </el-descriptions-item>
          </el-descriptions>
          <div v-if="info.auditStatus === 'pending'" class="detail-audit-entry">
            <el-button type="warning" plain @click="emit('audit', info as Artist)">
              去审核该歌手资料
            </el-button>
            <span class="detail-audit-entry__hint">资料处于"待审核"状态，可在此直接发起审核</span>
          </div>
        </el-tab-pane>

        <!-- 别名与检索词（复用详情接口数据，无需额外请求） -->
        <el-tab-pane label="别名与检索词" name="aliases" lazy>
          <el-empty
            v-if="info.aliases.length === 0"
            description="暂无别名与检索词，可在列表「更多 → 别名管理」中维护"
            :image-size="80"
          />
          <el-table v-else :data="info.aliases" border stripe>
            <el-table-column label="类型" width="110">
              <template #default="{ row }">
                {{ ALIAS_TYPE_META[row.type as keyof typeof ALIAS_TYPE_META] ?? row.type }}
              </template>
            </el-table-column>
            <el-table-column prop="name" label="名称" min-width="200" />
            <el-table-column label="主别名" width="100">
              <template #default="{ row }">
                <el-tag v-if="row.isPrimary" type="primary" size="small">主别名</el-tag>
                <span v-else>—</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 关联歌曲 -->
        <el-tab-pane label="关联歌曲" name="songs" lazy>
          <el-alert
            v-if="songsBlock.error.value"
            type="error"
            :title="`关联歌曲加载失败：${songsBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="songsBlock.load">重试</el-button>
          </el-alert>
          <el-empty
            v-else-if="!songsBlock.loading.value && songsBlock.data.value.length === 0"
            description="暂无关联歌曲，可在列表「关联歌曲」中维护"
            :image-size="80"
          />
          <el-table
            v-else
            v-loading="songsBlock.loading.value"
            :data="songsBlock.data.value"
            border
            stripe
          >
            <el-table-column prop="songName" label="歌曲名称" min-width="150" />
            <el-table-column prop="albumName" label="专辑" min-width="130" />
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
            <el-table-column label="关联关系" width="100">
              <template #default="{ row }">
                <el-tag
                  :type="row.relation === 'lead' ? 'primary' : row.relation === 'feat' ? 'warning' : 'info'"
                  size="small"
                >
                  {{ SONG_RELATION_META[row.relation as keyof typeof SONG_RELATION_META] ?? row.relation }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 关联专辑 -->
        <el-tab-pane label="关联专辑" name="albums" lazy>
          <el-alert
            v-if="albumsBlock.error.value"
            type="error"
            :title="`关联专辑加载失败：${albumsBlock.error.value}`"
            :closable="false"
          >
            <el-button size="small" :icon="RefreshRight" @click="albumsBlock.load">重试</el-button>
          </el-alert>
          <el-empty
            v-else-if="!albumsBlock.loading.value && albumsBlock.data.value.length === 0"
            description="暂无关联专辑，可在列表「关联专辑」中维护"
            :image-size="80"
          />
          <el-table
            v-else
            v-loading="albumsBlock.loading.value"
            :data="albumsBlock.data.value"
            border
            stripe
          >
            <el-table-column prop="albumName" label="专辑名称" min-width="160" />
            <el-table-column label="发行日期" width="120">
              <template #default="{ row }">{{ row.releaseDate || '—' }}</template>
            </el-table-column>
            <el-table-column prop="albumType" label="专辑类型" width="110" />
            <el-table-column label="参与关系" width="110">
              <template #default="{ row }">
                <el-tag
                  :type="row.relation === 'main' ? 'primary' : 'info'"
                  size="small"
                >
                  {{ ALBUM_RELATION_META[row.relation as keyof typeof ALBUM_RELATION_META] ?? row.relation }}
                </el-tag>
              </template>
            </el-table-column>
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
  detail,
  getAlbums,
  getAuditRecords,
  getOperationRecords,
  getSongs,
} from '@/api/artist'
import type {
  Artist,
  ArtistAlbumRelation,
  ArtistDetail,
  ArtistSongRelation,
  AuditRecord,
  OperationRecord,
} from '@/views/artist/types'
import { formatDateTime, formatNumber } from '@/utils/format'
import { useBlock } from '@/composables/useBlock'
import {
  ALIAS_TYPE_META,
  ALBUM_RELATION_META,
  AUDIT_STATUS_META,
  GENDER_OPTIONS,
  SONG_RELATION_META,
  VISIBILITY_META,
} from '@/views/artist/constants'
import { SONG_STATUS_META } from '@/views/music/constants'
import type { SongStatus } from '@/views/music/types'

/**
 * 歌手详情抽屉：6 个 Tab 独立懒加载、独立错误处理（useBlock 区块级隔离）。
 * 别名 Tab 直接复用详情接口返回的 aliases；关联歌曲 / 专辑 / 审核记录 / 操作记录走独立接口。
 * 关联歌曲展示名称 / 专辑 / 时长 / 状态 / 关联关系（主唱 / 合作 / feat.）；
 * 关联专辑展示名称 / 发行日期 / 专辑类型 / 参与关系。
 */
const props = defineProps<{
  artistId: number | null
}>()

const emit = defineEmits<{
  /** 待审核资料的审核入口（父组件打开审核弹窗） */
  audit: [artist: Artist]
}>()

const visible = defineModel<boolean>({ required: true })

// ---------- 基础信息 ----------

const infoBlock = useBlock<ArtistDetail | null>(() => detail(props.artistId ?? 0), null)
const info = computed(() => infoBlock.data.value)

watch(
  [visible, () => props.artistId],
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

type TabKey = 'basic' | 'aliases' | 'songs' | 'albums' | 'audit' | 'ops'

const activeTab = ref<TabKey>('basic')
const loadedTabs = new Set<TabKey>(['basic'])

const songsBlock = useBlock<ArtistSongRelation[]>(() => getSongs(props.artistId ?? 0), [])
const albumsBlock = useBlock<ArtistAlbumRelation[]>(() => getAlbums(props.artistId ?? 0), [])
const auditBlock = useBlock<AuditRecord[]>(() => getAuditRecords(props.artistId ?? 0), [])
const opsBlock = useBlock<OperationRecord[]>(() => getOperationRecords(props.artistId ?? 0), [])

function onTabChange(key: string | number): void {
  const tab = key as TabKey
  if (loadedTabs.has(tab)) return
  loadedTabs.add(tab)
  // 别名 Tab 复用 info.aliases，无需请求
  if (tab === 'songs') void songsBlock.load()
  if (tab === 'albums') void albumsBlock.load()
  if (tab === 'audit') void auditBlock.load()
  if (tab === 'ops') void opsBlock.load()
}

// ---------- 展示辅助 ----------

const genderLabel = computed(() => {
  const gender = info.value?.gender
  return GENDER_OPTIONS.find((item) => item.value === gender)?.label ?? '-'
})

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '-'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/** 父组件在审核 / 别名维护等操作成功后调用：原地刷新已加载的 Tab（抽屉保持打开） */
function reload(): void {
  void infoBlock.load()
  if (loadedTabs.has('songs')) void songsBlock.load()
  if (loadedTabs.has('albums')) void albumsBlock.load()
  if (loadedTabs.has('audit')) void auditBlock.load()
  if (loadedTabs.has('ops')) void opsBlock.load()
}

defineExpose({ reload })
</script>
<style scoped lang="scss">
.detail-tag {
  margin-right: 4px;
}

.detail-audit-comment {
  color: var(--el-color-danger);
}

.detail-audit-entry {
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