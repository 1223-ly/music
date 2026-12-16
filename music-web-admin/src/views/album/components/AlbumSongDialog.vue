<template>
  <el-dialog
    v-model="visible"
    :title="`曲目管理：${props.album?.name ?? ''}`"
    width="880px"
    :close-on-click-modal="false"
  >
    <div class="song-mng__toolbar">
      <el-alert
        type="info"
        :closable="false"
        class="song-mng__tip"
        title="曲目说明：新增曲目追加到末尾；移除立即生效；排序修改需点击「保存排序」提交（序号须为 1 ~ N 连续且不重复）。"
      />
      <div class="song-mng__actions">
        <el-button size="small" :icon="Refresh" @click="load">刷新</el-button>
        <el-button size="small" type="primary" :icon="CirclePlus" @click="openAdding">
          新增关联歌曲
        </el-button>
      </div>
    </div>

    <!-- 新增关联歌曲（行内展开） -->
    <div v-if="addingOpen" class="song-mng__add">
      <el-select
        v-model="addingSongId"
        class="song-mng__add-song"
        filterable
        placeholder="选择歌曲（已关联的会被排除）"
        :loading="songOptionsLoading"
      >
        <el-option
          v-for="song in availableSongOptions"
          :key="song.id"
          :label="`${song.name}（${(song.artistNames ?? []).join(' / ')}）`"
          :value="song.id"
        />
      </el-select>
      <el-button type="primary" size="small" :loading="addingSubmitting" @click="handleAdd">
        确认关联
      </el-button>
      <el-button size="small" @click="addingOpen = false">取消</el-button>
      <span v-if="!songOptionsLoading && availableSongOptions.length === 0" class="song-mng__muted">
        没有可关联的歌曲（候选仅含审核通过 / 已上架的歌曲）
      </span>
    </div>

    <!-- 未保存的排序修改提示 -->
    <el-alert
      v-if="orderDirty"
      type="warning"
      :closable="false"
      title="曲目顺序有未保存的修改，点击「保存排序」提交（放弃修改可还原）"
      class="song-mng__dirty-alert"
    />

    <el-table v-loading="loading" :data="rows" border stripe size="small">
      <el-table-column label="序号" width="110">
        <template #default="{ row }">
          <el-input-number
            v-model="row.orderNo"
            :min="1"
            :max="rows.length"
            size="small"
            controls-position="right"
            style="width: 84px"
          />
        </template>
      </el-table-column>
      <el-table-column prop="songName" label="歌曲名称" min-width="160" show-overflow-tooltip />
      <el-table-column label="歌手" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ (row.artistNames ?? []).join(' / ') }}</template>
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
      <el-table-column label="排序" width="130" align="center">
        <template #default="{ $index }">
          <el-button
            link
            size="small"
            :disabled="$index === 0"
            @click="swap($index, -1)"
          >
            上移
          </el-button>
          <el-button
            link
            size="small"
            :disabled="$index === rows.length - 1"
            @click="swap($index, 1)"
          >
            下移
          </el-button>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="90" align="center">
        <template #default="{ row }">
          <el-button link type="danger" size="small" @click="handleRemove(row as AlbumSong)">
            移除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无曲目，点击右上角「新增关联歌曲」建立关联" :image-size="70" />
      </template>
    </el-table>

    <template #footer>
      <el-button v-if="orderDirty" @click="discardOrder">放弃修改</el-button>
      <el-button type="primary" :disabled="!orderDirty" @click="handleSaveOrder">保存排序</el-button>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CirclePlus, Refresh } from '@element-plus/icons-vue'
import { addSong, getSongs, getSongOptions, removeSong, updateSongOrder } from '@/api/album'
import type { Album, AlbumSong, SongOption } from '@/views/album/types'
import { SONG_STATUS_META } from '@/views/music/constants'
import type { SongStatus } from '@/views/music/types'
import { confirmed, errorText } from '@/views/album/utils'

/**
 * 曲目管理弹窗：新增关联歌曲、移除关联（二次确认）、调整曲目顺序、保存排序。
 * 排序说明：
 * - 上移 / 下移与序号输入均在本地的"待保存顺序"上操作，点击"保存排序"才提交；
 * - 保存前校验序号连续性与重复性（必须为 1..N 且不重复，服务端同样校验）；
 * - 新增曲目追加到末尾；移除曲目立即生效（剩余序号保持不变，可能产生断档，
 *   由完整性检查的"曲目序号"项提示，可通过重新排序修复）。
 */
const props = defineProps<{
  album: Album | null
}>()

const emit = defineEmits<{
  /** 曲目变化（父组件刷新列表的曲目数 / 完整性状态） */
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
/** 本地工作副本（按展示顺序排列；排序修改先落在副本上） */
const rows = ref<AlbumSong[]>([])
/** 服务端当前顺序（songId 列表），用于判断"是否有未保存的排序修改" */
const serverOrder = ref<number[]>([])

// ---------- 新增关联 ----------

const addingOpen = ref(false)
const addingSongId = ref<number | null>(null)
const addingSubmitting = ref(false)

const songOptions = ref<SongOption[]>([])
const songOptionsLoaded = ref(false)
const songOptionsLoading = ref(false)

/** 候选歌曲排除已关联的歌曲 */
const availableSongOptions = computed(() =>
  songOptions.value.filter((song) => !rows.value.some((row) => row.songId === song.id)),
)

watch(visible, (open) => {
  if (!open) return
  addingOpen.value = false
  addingSongId.value = null
  void load()
})

async function load(): Promise<void> {
  if (!props.album) return
  loading.value = true
  try {
    const tracks = (await getSongs(props.album.id)) as AlbumSong[]
    rows.value = [...tracks].sort((a, b) => a.orderNo - b.orderNo)
    serverOrder.value = rows.value.map((row) => row.songId)
  } catch (err) {
    ElMessage.error(errorText(err))
    rows.value = []
    serverOrder.value = []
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
  if (!props.album) return
  if (!addingSongId.value) {
    ElMessage.warning('请选择要关联的歌曲')
    return
  }
  addingSubmitting.value = true
  try {
    await addSong(props.album.id, { songId: addingSongId.value })
    ElMessage.success('已建立曲目关联，追加到曲目末尾')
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

// ---------- 移除关联 ----------

async function handleRemove(row: AlbumSong): Promise<void> {
  if (!props.album) return
  const ok = await confirmed(
    `确定移除曲目「${row.songName}」吗？移除后曲目数与完整性状态将实时更新，操作记入专辑操作记录。`,
    '移除曲目确认',
    '确定移除',
  )
  if (!ok) return
  try {
    await removeSong(props.album.id, row.songId)
    ElMessage.success('已移除关联曲目')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
  await load()
  emit('success')
}

// ---------- 排序（上移 / 下移 / 序号输入，均只改本地副本） ----------

/** 是否存在未保存的排序修改（当前顺序 ≠ 服务端顺序） */
const orderDirty = computed(
  () => rows.value.map((row) => row.songId).join(',') !== serverOrder.value.join(','),
)

function swap(index: number, offset: number): void {
  const target = index + offset
  if (target < 0 || target >= rows.value.length) return
  const current = rows.value[index]
  const neighbor = rows.value[target]
  if (!current || !neighbor) return
  rows.value.splice(index, 1, neighbor)
  rows.value.splice(target, 1, current)
}

/** 保存排序：先校验序号连续性与重复性，通过后提交目标顺序 */
async function handleSaveOrder(): Promise<void> {
  if (!props.album) return
  if (!orderDirty.value) {
    ElMessage.info('曲目顺序未变化，无需保存')
    return
  }
  const count = rows.value.length
  const orders = rows.value.map((row) => row.orderNo).sort((a, b) => a - b)
  const duplicated = new Set(rows.value.map((row) => row.orderNo)).size !== count
  const continuous = orders.every((order, index) => order === index + 1)
  if (duplicated || !continuous) {
    ElMessage.warning('序号必须为 1 ~ N 的连续编号且不重复，请调整序号后重试')
    return
  }
  const songIds = [...rows.value].sort((a, b) => a.orderNo - b.orderNo).map((row) => row.songId)
  try {
    await updateSongOrder(props.album.id, songIds)
    ElMessage.success('曲目排序已保存')
    await load()
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
    await load()
  }
}

function discardOrder(): void {
  // 放弃未保存的修改：回到服务端顺序
  const ordered = [...rows.value].sort((a, b) => a.orderNo - b.orderNo)
  const byServer = serverOrder.value
    .map((songId) => rows.value.find((row) => row.songId === songId))
    .filter((row): row is AlbumSong => !!row)
  rows.value = byServer.length > 0 ? byServer : ordered
  ElMessage.info('已放弃未保存的排序修改')
}

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '—'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}
</script>
<style scoped lang="scss">
.song-mng {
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
    min-width: 300px;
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
    width: 340px;
  }

  &__muted {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__dirty-alert {
    margin-bottom: 10px;
  }
}
</style>