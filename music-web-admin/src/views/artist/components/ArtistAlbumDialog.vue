<template>
  <el-dialog
    v-model="visible"
    :title="`关联专辑管理：${props.artist?.name ?? ''}`"
    width="820px"
    :close-on-click-modal="false"
  >
    <div class="album-rel__toolbar">
      <el-alert
        type="info"
        :closable="false"
        class="album-rel__tip"
        title="参与关系：主艺人（专辑主打）/ 参与艺人（客串或合作）/ 合辑收录（多人合辑）。"
      />
      <div class="album-rel__actions">
        <el-button size="small" :icon="Refresh" @click="load">刷新</el-button>
        <el-button size="small" type="primary" :icon="CirclePlus" @click="openAdding">
          新增参与专辑
        </el-button>
      </div>
    </div>

    <!-- 新增参与专辑（行内展开） -->
    <div v-if="addingOpen" class="album-rel__add">
      <el-select
        v-model="addingAlbumId"
        class="album-rel__add-album"
        filterable
        placeholder="选择专辑（已关联的会被排除）"
        :loading="albumOptionsLoading"
      >
        <el-option
          v-for="album in availableAlbumOptions"
          :key="album.id"
          :label="`${album.name}（${album.albumType}）`"
          :value="album.id"
        />
      </el-select>
      <el-select v-model="addingRelation" style="width: 130px">
        <el-option v-for="[value, label] in RELATION_OPTIONS" :key="value" :label="label" :value="value" />
      </el-select>
      <el-button type="primary" size="small" :loading="addingSubmitting" @click="handleAdd">
        确认关联
      </el-button>
      <el-button size="small" @click="addingOpen = false">取消</el-button>
      <span v-if="!albumOptionsLoading && availableAlbumOptions.length === 0" class="album-rel__muted">
        没有可关联的专辑
      </span>
    </div>

    <el-table v-loading="loading" :data="albums" border stripe size="small">
      <el-table-column prop="albumName" label="专辑名称" min-width="160" show-overflow-tooltip />
      <el-table-column label="发行日期" width="120">
        <template #default="{ row }">{{ row.releaseDate || '—' }}</template>
      </el-table-column>
      <el-table-column prop="albumType" label="专辑类型" width="110" />
      <el-table-column label="参与关系" width="150">
        <template #default="{ row }">
          <el-select
            :model-value="row.relation"
            size="small"
            @update:model-value="(value: string) => handleRelationChange(row as ArtistAlbumRelation, value)"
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
            @click="handleRemove(row as ArtistAlbumRelation)"
          >
            解除关联
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无关联专辑，点击右上角「新增参与专辑」建立关联" :image-size="70" />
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
  addAlbumRelation,
  getAlbumOptions,
  getAlbums,
  removeAlbumRelation,
  updateAlbumRelation,
} from '@/api/artist'
import type {
  AlbumOption,
  AlbumRelationType,
  Artist,
  ArtistAlbumRelation,
} from '@/views/artist/types'
import { ALBUM_RELATION_META } from '@/views/artist/constants'
import { confirmed, errorText } from '@/views/artist/utils'

/**
 * 关联专辑管理弹窗：查看并维护歌手参与的专辑及合作关系
 * （主艺人 / 参与艺人 / 合辑收录）。新增、调整关系、解除关联均需二次确认。
 * 专辑侧没有"至少一个主艺人"的约束，解除不设主唱保护规则。
 */
const props = defineProps<{
  artist: Artist | null
}>()

const emit = defineEmits<{
  /** 参与关系变化（父组件刷新列表的专辑数） */
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
const albums = ref<ArtistAlbumRelation[]>([])

const RELATION_OPTIONS = Object.entries(ALBUM_RELATION_META) as Array<[AlbumRelationType, string]>

// ---------- 新增参与 ----------

const addingOpen = ref(false)
const addingAlbumId = ref<number | null>(null)
const addingRelation = ref<AlbumRelationType>('guest')
const addingSubmitting = ref(false)

const albumOptions = ref<AlbumOption[]>([])
const albumOptionsLoaded = ref(false)
const albumOptionsLoading = ref(false)

/** 候选专辑排除已关联的专辑 */
const availableAlbumOptions = computed(() =>
  albumOptions.value.filter((album) => !albums.value.some((row) => row.albumId === album.id)),
)

watch(visible, (open) => {
  if (!open) return
  addingOpen.value = false
  addingAlbumId.value = null
  addingRelation.value = 'guest'
  void load()
})

async function load(): Promise<void> {
  if (!props.artist) return
  loading.value = true
  try {
    albums.value = (await getAlbums(props.artist.id)) as ArtistAlbumRelation[]
  } catch (err) {
    ElMessage.error(errorText(err))
    albums.value = []
  } finally {
    loading.value = false
  }
}

/** 点击"新增参与专辑"时再拉取候选（懒加载，已加载则复用） */
async function openAdding(): Promise<void> {
  addingOpen.value = !addingOpen.value
  if (!addingOpen.value || albumOptionsLoaded.value) return
  albumOptionsLoading.value = true
  try {
    albumOptions.value = (await getAlbumOptions()) as AlbumOption[]
    albumOptionsLoaded.value = true
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    albumOptionsLoading.value = false
  }
}

async function handleAdd(): Promise<void> {
  if (!props.artist) return
  if (!addingAlbumId.value) {
    ElMessage.warning('请选择要参与的专辑')
    return
  }
  addingSubmitting.value = true
  try {
    await addAlbumRelation(props.artist.id, {
      albumId: addingAlbumId.value,
      relation: addingRelation.value,
    })
    ElMessage.success('已建立专辑参与关系，操作已记录')
    addingOpen.value = false
    addingAlbumId.value = null
    await load()
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    addingSubmitting.value = false
  }
}

// ---------- 调整参与关系 ----------

async function handleRelationChange(row: ArtistAlbumRelation, relation: string): Promise<void> {
  if (!props.artist || !(relation in ALBUM_RELATION_META) || relation === row.relation) return
  const next = relation as AlbumRelationType
  const ok = await confirmed(
    `确定将专辑「${row.albumName}」的参与关系由「${ALBUM_RELATION_META[row.relation]}」调整为「${ALBUM_RELATION_META[next]}」吗？`,
    '调整参与关系',
    '确定调整',
  )
  if (!ok) return
  try {
    await updateAlbumRelation(props.artist.id, row.albumId, { relation: next })
    ElMessage.success('参与关系已调整')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
  // 无论成败都重拉，保证下拉展示的是服务端真实状态
  await load()
  emit('success')
}

// ---------- 解除关联 ----------

async function handleRemove(row: ArtistAlbumRelation): Promise<void> {
  if (!props.artist) return
  const ok = await confirmed(
    `确定解除歌手与专辑「${row.albumName}」的参与关系吗？解除后该专辑将不再出现在此歌手的专辑列表中。`,
    '解除关联确认',
    '确定解除',
  )
  if (!ok) return
  try {
    await removeAlbumRelation(props.artist.id, row.albumId)
    ElMessage.success('已解除关联，操作已记录')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
  await load()
  emit('success')
}
</script>
<style scoped lang="scss">
.album-rel {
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

  &__add-album {
    width: 300px;
  }

  &__muted {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>