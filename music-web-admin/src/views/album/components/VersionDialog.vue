<template>
  <el-dialog
    v-model="visible"
    :title="`版本管理：${props.album?.name ?? ''}`"
    width="860px"
    :close-on-click-modal="false"
  >
    <el-alert
      type="info"
      :closable="false"
      class="version__tip"
      title="同专辑组（版本组）内的专辑互为版本；主版本用于用户端默认展示，同组仅有一个主版本。"
    />

    <el-skeleton v-if="loading && group.versions.length === 0" :rows="4" animated />
    <template v-else>
      <!-- 版本列表 -->
      <el-table v-loading="loading" :data="group.versions" border size="small">
        <el-table-column prop="name" label="版本名称" min-width="200" show-overflow-tooltip />
        <el-table-column prop="versionType" label="版本类型" width="100" />
        <el-table-column prop="releaseDate" label="发行日期" width="110" />
        <el-table-column prop="trackCount" label="曲目数" width="80" />
        <el-table-column label="主版本" width="90">
          <template #default="{ row }">
            <el-tag v-if="row.isMain" type="primary" size="small">主版本</el-tag>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template #default="{ row }">
            <el-button
              v-if="!row.isMain"
              link
              type="primary"
              size="small"
              :loading="savingMain"
              @click="handleSetMain(row as AlbumVersionSummary)"
            >
              设为主版本
            </el-button>
            <span v-else class="version__muted">当前主版本</span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="未找到同版本组的其他专辑" :image-size="60" />
        </template>
      </el-table>

      <!-- 版本间曲目差异对比 -->
      <template v-if="mainVersion && group.versions.length > 1 && diffVersion">
        <el-divider content-position="left">
          曲目差异对比（基准：主版本「{{ mainVersion.name }}」）
        </el-divider>
        <div class="version__diff-picker">
          <span class="version__diff-label">对比版本：</span>
          <el-select v-model="diffAlbumId" style="width: 280px">
            <el-option
              v-for="version in group.versions.filter((item) => !item.isMain)"
              :key="version.albumId"
              :label="`${version.name}（${version.versionType}）`"
              :value="version.albumId"
            />
          </el-select>
          <span class="version__diff-common">双方共有曲目 {{ trackDiff.common }} 首</span>
        </div>
        <div class="version__diff">
          <div class="version__diff-col">
            <div class="version__diff-title">仅主版本有（{{ trackDiff.mainOnly.length }}）</div>
            <el-tag
              v-for="name in trackDiff.mainOnly"
              :key="name"
              size="small"
              type="info"
              class="version__diff-tag"
            >
              {{ name }}
            </el-tag>
            <span v-if="trackDiff.mainOnly.length === 0" class="version__muted">无</span>
          </div>
          <div class="version__diff-col">
            <div class="version__diff-title">
              仅「{{ diffVersion.versionType }}」有（{{ trackDiff.diffOnly.length }}）
            </div>
            <el-tag
              v-for="name in trackDiff.diffOnly"
              :key="name"
              size="small"
              type="warning"
              class="version__diff-tag"
            >
              {{ name }}
            </el-tag>
            <span v-if="trackDiff.diffOnly.length === 0" class="version__muted">无</span>
          </div>
        </div>
      </template>
      <el-alert
        v-else-if="!loading && group.versions.length <= 1"
        type="info"
        :closable="false"
        title="该专辑为独立专辑，暂无其他版本；如需建立版本关系，可新增名称带版本后缀的专辑（同组以名称基础部分识别）。"
        class="version__tip"
      />
    </template>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getVersions, setMainVersion } from '@/api/album'
import type { Album, AlbumVersionSummary, VersionGroup } from '@/views/album/types'
import { confirmed, errorText } from '@/views/album/utils'

/**
 * 多版本管理弹窗：查看同专辑组的版本关系、设置主版本（二次确认）、
 * 版本间曲目差异对比（对比基准 = 主版本）。
 * 主版本用于用户端默认展示；同组仅有一个主版本。
 */
const props = defineProps<{
  album: Album | null
}>()

const emit = defineEmits<{
  /** 主版本切换成功（父组件刷新列表） */
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
const savingMain = ref(false)
const group = ref<VersionGroup>({ groupKey: '', versions: [] })

/** 差异对比选中的版本（默认：第一个非主版本；仅主版本时无对比对象） */
const diffAlbumId = ref<number | null>(null)

watch(visible, (open) => {
  if (!open) return
  diffAlbumId.value = null
  void load()
})

async function load(): Promise<void> {
  if (!props.album) return
  loading.value = true
  try {
    group.value = (await getVersions(props.album.id)) as VersionGroup
    // 默认对比对象：第一个非主版本
    const firstNonMain = group.value.versions.find((version) => !version.isMain)
    diffAlbumId.value = firstNonMain?.albumId ?? null
  } catch (err) {
    ElMessage.error(errorText(err))
    group.value = { groupKey: '', versions: [] }
  } finally {
    loading.value = false
  }
}

const mainVersion = computed(() => group.value.versions.find((version) => version.isMain) ?? null)
const diffVersion = computed(() =>
  group.value.versions.find((version) => version.albumId === diffAlbumId.value) ?? null,
)

/** 曲目差异（按歌曲名对比；-1 表示主版本独有，1 表示当前版本独有） */
const trackDiff = computed(() => {
  const main = mainVersion.value
  const diff = diffVersion.value
  if (!main || !diff) return { mainOnly: [], diffOnly: [], common: 0 }
  const mainNames = new Set(main.tracks.map((track) => track.songName))
  const diffNames = new Set(diff.tracks.map((track) => track.songName))
  return {
    mainOnly: main.tracks.filter((track) => !diffNames.has(track.songName)).map((track) => track.songName),
    diffOnly: diff.tracks.filter((track) => !mainNames.has(track.songName)).map((track) => track.songName),
    common: main.tracks.filter((track) => diffNames.has(track.songName)).length,
  }
})

/** 设为主版本（同组互斥，二次确认后提交） */
async function handleSetMain(version: AlbumVersionSummary): Promise<void> {
  const ok = await confirmed(
    `确定将「${version.name}」设为版本组「${group.value.groupKey}」的主版本吗？原主版本将自动取消，用户端默认展示将切换为新主版本。`,
    '设置主版本确认',
    '确定设置',
  )
  if (!ok) return
  savingMain.value = true
  try {
    await setMainVersion(version.albumId)
    ElMessage.success(`已将「${version.name}」设为主版本`)
    await load()
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    savingMain.value = false
  }
}
</script>
<style scoped lang="scss">
.version {
  &__tip {
    margin-bottom: 12px;
  }

  &__muted {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__diff-picker {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin-bottom: 10px;
  }

  &__diff-label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__diff-common {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__diff {
    display: flex;
    gap: 16px;
  }

  &__diff-col {
    flex: 1;
    padding: 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__diff-title {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__diff-tag {
    margin: 0 6px 6px 0;
  }
}
</style>