<template>
  <el-dialog
    v-model="visible"
    :title="`关联歌曲管理：${props.artist?.name ?? ''}`"
    width="820px"
    :close-on-click-modal="false"
  >
    <div class="song-rel__toolbar">
      <el-alert
        type="info"
        :closable="false"
        class="song-rel__tip"
        title="关联关系：主唱（Lead）/ 合作（Collab）/ feat.（客串）；每首歌曲至少保留一个主唱。"
      />
      <div class="song-rel__actions">
        <el-button size="small" :icon="Refresh" @click="load">刷新</el-button>
        <el-button size="small" type="primary" :icon="CirclePlus" @click="openAdding">
          新增关联歌曲
        </el-button>
      </div>
    </div>

    <!-- 新增关联歌曲（行内展开） -->
    <div v-if="addingOpen" class="song-rel__add">
      <el-select
        v-model="addingSongId"
        class="song-rel__add-song"
        filterable
        placeholder="选择歌曲（已关联的会被排除）"
        :loading="songOptionsLoading"
      >
        <el-option
          v-for="song in availableSongOptions"
          :key="song.id"
          :label="`${song.name}（${song.albumName || '无专辑'}）`"
          :value="song.id"
        />
      </el-select>
      <el-select v-model="addingRelation" style="width: 120px">
        <el-option v-for="[value, label] in RELATION_OPTIONS" :key="value" :label="label" :value="value" />
      </el-select>
      <el-button type="primary" size="small" :loading="addingSubmitting" @click="handleAdd">
        确认关联
      </el-button>
      <el-button size="small" @click="addingOpen = false">取消</el-button>
      <span v-if="!songOptionsLoading && availableSongOptions.length === 0" class="song-rel__muted">
        没有可关联的歌曲（候选仅含审核通过 / 已上架的歌曲）
      </span>
    </div>

    <el-table v-loading="loading" :data="songs" border stripe size="small">
      <el-table-column prop="songName" label="歌曲名称" min-width="150" show-overflow-tooltip />
      <el-table-column label="专辑" min-width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ row.albumName || '—' }}</template>
      </el-table-column>
      <el-table-column label="时长" width="76">
        <template #default="{ row }">{{ formatDuration(row.durationSec) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="96">
        <template #default="{ row }">
          <el-tag :type="SONG_STATUS_META[row.status as SongStatus]?.tagType ?? 'info'" size="small">
            {{ SONG_STATUS_META[row.status as SongStatus]?.label ?? row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="关联关系" width="150">
        <template #default="{ row }">
          <el-select
            :model-value="row.relation"
            size="small"
            @update:model-value="(value: string) => handleRelationChange(row as ArtistSongRelation, value)"
          >
            <el-option
              v-for="[value, label] in RELATION_OPTIONS"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100" align="center">
        <template #default="{ row }">
          <el-button
            link
            type="danger"
            size="small"
            @click="handleRemove(row as ArtistSongRelation)"
          >
            解除关联
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无关联歌曲，点击右上角「新增关联歌曲」建立关联" :image-size="70" />
      </template>
    </el-table>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CirclePlus, Refresh } from '@element-plus/icons-vue'
import {
  addSongRelation,
  getSongs,
  getSongOptions,
  removeSongRelation,
  updateSongRelation,
} from '@/api/artist'
import type {
  Artist,
  ArtistSongRelation,
  SongOption,
  SongRelationType,
} from '@/views/artist/types'
import { SONG_RELATION_META } from '@/views/artist/constants'
import { SONG_STATUS_META } from '@/views/music/constants'
import type { SongStatus } from '@/views/music/types'
import { confirmed, errorText } from '@/views/artist/utils'

/**
 * 关联歌曲管理弹窗：新增关联歌曲、调整关联关系（主唱 / 合作 / feat.）、解除关联。
 * 业务规则：每首被引用的歌曲至少保留一个主唱 —— 降级 / 解除最后一个主唱时
 * 服务端拦截（返回原因），本弹窗在确认框中预先说明并展示服务端拦截原因。
 */
const props = defineProps<{
  artist: Artist | null
}>()

const emit = defineEmits<{
  /** 关联关系变化（父组件刷新列表的歌曲数） */
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
const songs = ref<ArtistSongRelation[]>([])

const RELATION_OPTIONS = Object.entries(SONG_RELATION_META) as Array<[SongRelationType, string]>

// ---------- 新增关联 ----------

const addingOpen = ref(false)
const addingSongId = ref<number | null>(null)
const addingRelation = ref<SongRelationType>('collab')
const addingSubmitting = ref(false)

const songOptions = ref<SongOption[]>([])
const songOptionsLoaded = ref(false)
const songOptionsLoading = ref(false)

/** 候选歌曲排除已关联的歌曲 */
const availableSongOptions = computed(() =>
  songOptions.value.filter((song) => !songs.value.some((row) => row.songId === song.id)),
)

watch(visible, (open) => {
  if (!open) return
  addingOpen.value = false
  addingSongId.value = null
  addingRelation.value = 'collab'
  void load()
})

async function load(): Promise<void> {
  if (!props.artist) return
  loading.value = true
  try {
    songs.value = (await getSongs(props.artist.id)) as ArtistSongRelation[]
  } catch (err) {
    ElMessage.error(errorText(err))
    songs.value = []
  } finally {
    loading.value = false
  }
}

/** 点击"新增关联歌曲"时再拉取候选（懒加载，已加载则复用） */
async function openAdding(): Promise<void> {
  addingOpen.value = !addingOpen.value
  if (!addingOpen.value || songOptionsLoaded.value) return
  songOptionsLoading.value = true
  try {
    songOptions.value = (await getSongOptions()) as SongOption[]
    songOptionsLoaded.value = true
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    songOptionsLoading.value = false
  }
}

async function handleAdd(): Promise<void> {
  if (!props.artist) return
  if (!addingSongId.value) {
    ElMessage.warning('请选择要关联的歌曲')
    return
  }
  addingSubmitting.value = true
  try {
    await addSongRelation(props.artist.id, {
      songId: addingSongId.value,
      relation: addingRelation.value,
    })
    ElMessage.success('已建立歌曲关联，操作已记录')
    addingOpen.value = false
    addingSongId.value = null
    await load()
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    addingSubmitting.value = false
  }
}

// ---------- 调整关联关系 ----------

async function handleRelationChange(row: ArtistSongRelation, relation: string): Promise<void> {
  if (!props.artist || !(relation in SONG_RELATION_META) || relation === row.relation) return
  const next = relation as SongRelationType
  const leadTip =
    row.relation === 'lead' && next !== 'lead'
      ? '该歌手当前是此歌曲的主唱，若没有其他主唱，调整将被拒绝。'
      : ''
  const ok = await confirmed(
    `确定将歌曲「${row.songName}」的关联关系由「${SONG_RELATION_META[row.relation]}」调整为「${SONG_RELATION_META[next]}」吗？${leadTip}`,
    '调整关联关系',
    '确定调整',
  )
  if (!ok) return
  try {
    await updateSongRelation(props.artist.id, row.songId, { relation: next })
    ElMessage.success('关联关系已调整')
  } catch (err) {
    // 典型失败：降级最后一个主唱被拦截，展示服务端返回的原因
    ElMessage.error(errorText(err))
  }
  // 无论成败都重拉，保证下拉展示的是服务端真实状态
  await load()
  emit('success')
}

// ---------- 解除关联 ----------

async function handleRemove(row: ArtistSongRelation): Promise<void> {
  if (!props.artist) return
  const leadTip =
    row.relation === 'lead'
      ? '该歌手当前是此歌曲的主唱，若没有其他主唱，解除将被拒绝。'
      : '解除后该歌曲将不再出现在此歌手的作品列表中。'
  const ok = await confirmed(
    `确定解除歌手与歌曲「${row.songName}」的关联吗？${leadTip}`,
    '解除关联确认',
    '确定解除',
  )
  if (!ok) return
  try {
    await removeSongRelation(props.artist.id, row.songId)
    ElMessage.success('已解除关联，操作已记录')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
  await load()
  emit('success')
}

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '—'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}
</script>
<style scoped lang="scss">
.song-rel {
  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  &__tip {
    flex: 1;
    min-width: 280px;
  }

  &__actions {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
  }

  &__add {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 10px;
    margin-bottom: 10px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }

  &__add-song {
    width: 300px;
  }

  &__muted {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>