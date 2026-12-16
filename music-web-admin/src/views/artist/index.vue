<template>
  <div class="app-container">
    <!-- 页面头部：标题 + 说明 + 主操作 -->
    <el-card class="page-card artist-header">
      <div class="artist-header__row">
        <div>
          <h2 class="artist-header__title">歌手管理</h2>
          <div class="artist-header__desc">
            歌手全生命周期管理：资料维护、审核、别名与检索词、分类标签、歌曲 / 专辑关联与批量维护
          </div>
        </div>
        <div class="artist-header__actions">
          <el-button v-if="canOperate" type="primary" :icon="Plus" @click="openCreate">
            新增歌手
          </el-button>
          <el-button v-if="canImport" :icon="Upload" @click="importVisible = true">
            批量导入
          </el-button>
        </div>
      </div>
    </el-card>

    <el-card class="page-card mt-12">
      <ArtistFilter :model="filters" @search="onSearch" />

      <!-- 操作栏：批量操作 + 已选条数 -->
      <div class="artist-toolbar">
        <template v-if="selectedRows.length > 0">
          <span class="artist-toolbar__count">已选 {{ selectedRows.length }} 位歌手</span>
          <el-tag v-if="lockedCount > 0" type="warning" size="small" effect="plain">
            {{ lockedCount }} 位待审核（资料锁定），调整标签时将被跳过
          </el-tag>
          <el-button
            v-if="canImport"
            size="small"
            type="primary"
            plain
            :icon="PriceTag"
            @click="openBatchTag(selectedRows)"
          >
            批量调整标签
          </el-button>
        </template>
        <span v-else class="artist-toolbar__tip">勾选歌手后可进行批量操作</span>
        <div class="artist-toolbar__right">
          <el-button
            v-if="canManageCategory"
            size="small"
            :icon="Collection"
            @click="categoryVisible = true"
          >
            分类管理
          </el-button>
          <el-button size="small" :icon="Download" @click="handleExport">导出</el-button>
          <el-button size="small" :icon="Refresh" @click="refresh(false)">刷新</el-button>
        </div>
      </div>

      <ArtistTable
        ref="tableRef"
        :fetch="fetchPage"
        :params="{ ...filters }"
        @action="onRowAction"
        @selection-change="selectedRows = $event"
      />
    </el-card>

    <!-- 抽屉 -->
    <ArtistFormDrawer v-model="formVisible" :artist="editingArtist" @success="refresh(false)" />
    <ArtistDetailDrawer
      ref="detailRef"
      v-model="detailVisible"
      :artist-id="detailArtistId"
      @audit="
        (artist) => {
          auditingArtist = artist
          auditVisible = true
        }
      "
    />

    <!-- 弹窗 -->
    <ArtistAuditDialog v-model="auditVisible" :artist="auditingArtist" @success="onAuditSuccess" />
    <ArtistAliasDialog v-model="aliasVisible" :artist="aliasArtist" @success="refresh(false)" />
    <ArtistSongDialog v-model="songVisible" :artist="songArtist" @success="refresh(false)" />
    <ArtistAlbumDialog v-model="albumVisible" :artist="albumArtist" @success="refresh(false)" />
    <CategoryDialog v-model="categoryVisible" @changed="onCategoriesChanged" />
    <BatchImportDialog v-model="importVisible" @success="refresh(true)" />
    <BatchTagDialog v-model="batchTagVisible" :artists="batchTagArtists" @success="refresh(false)" />
  </div>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import {
  Collection,
  Download,
  Plus,
  PriceTag,
  Refresh,
  Upload,
} from '@element-plus/icons-vue'
import { remove as removeArtists, retrieve, updateVisibility } from '@/api/artist'
import type {
  Artist,
  ArtistVisibility,
  AuditStatus,
  Paged,
} from '@/views/artist/types'
import type { PageResult } from '@/types/api'
import {
  AUDIT_STATUS_META,
  VISIBILITY_META,
  actionDenyReason,
  type ArtistAction,
} from '@/views/artist/constants'
import { hasPermission } from '@/composables/permission'
import { confirmed, errorText } from '@/views/artist/utils'
import { useArtistCategories } from '@/views/artist/composables/useArtistCategories'
import ArtistFilter from '@/views/artist/components/ArtistFilter.vue'
import ArtistTable from '@/views/artist/components/ArtistTable.vue'
import ArtistFormDrawer from '@/views/artist/components/ArtistFormDrawer.vue'
import ArtistDetailDrawer from '@/views/artist/components/ArtistDetailDrawer.vue'
import ArtistAuditDialog from '@/views/artist/components/ArtistAuditDialog.vue'
import ArtistAliasDialog from '@/views/artist/components/ArtistAliasDialog.vue'
import ArtistSongDialog from '@/views/artist/components/ArtistSongDialog.vue'
import ArtistAlbumDialog from '@/views/artist/components/ArtistAlbumDialog.vue'
import CategoryDialog from '@/views/artist/components/CategoryDialog.vue'
import BatchImportDialog from '@/views/artist/components/BatchImportDialog.vue'
import BatchTagDialog from '@/views/artist/components/BatchTagDialog.vue'

/**
 * 歌手管理页面入口：只做区块编排、加载调度与事件分发。
 * - 筛选与分页联动：查询后回到第一页（ArtistTable.refresh(true)）
 * - 敏感操作（审核 / 展示切换 / 删除 / 批量调整标签）在此做状态机校验 + 二次确认
 * - 批量操作为异步任务，进度与结果在对应弹窗内展示
 */
defineOptions({ name: 'Artist' })

// ---------- 权限 ----------

const canOperate = hasPermission('artist:operate')
const canImport = hasPermission('artist:import')
const canManageCategory = hasPermission('artist:category')

// ---------- 筛选 ----------

const filters = reactive({
  name: '',
  stageName: '',
  alias: '',
  pinyin: '',
  region: '',
  category: '' as number | '',
  auditStatus: '' as AuditStatus | '',
  visibility: '' as ArtistVisibility | '',
  createTimeRange: undefined as [string, string] | undefined,
})

/** 组装查询参数：跳过空条件，时间范围拆为 start / end */
function buildQuery(): Record<string, unknown> {
  const { createTimeRange, category, ...rest } = filters
  const query: Record<string, unknown> = { ...rest }
  if (category) query.category = category
  if (createTimeRange) {
    query.createTimeStart = createTimeRange[0]
    query.createTimeEnd = createTimeRange[1]
  }
  return query
}

const tableRef = ref<InstanceType<typeof ArtistTable> | null>(null)

/** 最近一次加载的当前页数据（导出用） */
const lastPageRows = ref<Artist[]>([])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<Artist>> {
  try {
    const result = (await retrieve({
      ...buildQuery(),
      page: query.pageNum,
      pageSize: query.pageSize,
      sortField: query.sortField,
      sortOrder: query.sortOrder,
    })) as Paged<Artist>
    lastPageRows.value = result.list
    return result
  } catch (err) {
    // 接口为 silent 模式，区块内自行提示；返回空页让表格落到空状态
    ElMessage.error(errorText(err))
    lastPageRows.value = []
    return { list: [], total: 0 }
  }
}

function refresh(resetPage = false): void {
  tableRef.value?.refresh(resetPage)
  selectedRows.value = []
}

function onSearch(): void {
  // 查询后回到第一页
  refresh(true)
}

// ---------- 多选与批量 ----------

const selectedRows = ref<Artist[]>([])

const batchTagVisible = ref(false)
const batchTagArtists = ref<Artist[]>([])

/** 已选歌手中处于待审核（资料锁定）的数量，用于操作栏提前提示 */
const lockedCount = ref(0)

watch(
  selectedRows,
  (rows) => {
    lockedCount.value = rows.filter((row) => actionDenyReason(row.auditStatus, 'batchTag') !== null)
      .length
  },
  { deep: true },
)

function openBatchTag(rows: Artist[]): void {
  if (rows.length === 0) {
    ElMessage.warning('请先勾选要调整的歌手')
    return
  }
  batchTagArtists.value = rows
  batchTagVisible.value = true
}

// ---------- 导出：当前页数据本地生成 CSV（真实环境可切换为异步导出任务） ----------

async function handleExport(): Promise<void> {
  const ok = await confirmed('将导出当前页的歌手数据为 CSV 文件，确定执行吗？', '导出确认', '导出')
  if (!ok) return
  const header = [
    '歌手ID',
    '姓名',
    '艺名',
    '地区',
    '分类',
    '风格标签',
    '歌曲数',
    '专辑数',
    '资料审核状态',
    '展示状态',
    '创建时间',
    '更新时间',
    '操作人',
  ]
  const lines = lastPageRows.value.map((row) =>
    [
      row.id,
      row.name,
      row.stageName,
      row.region,
      row.categoryNames.join('|'),
      row.tags.join('|'),
      row.songCount,
      row.albumCount,
      AUDIT_STATUS_META[row.auditStatus]?.label ?? row.auditStatus,
      VISIBILITY_META[row.visibility]?.label ?? row.visibility,
      row.createTime,
      row.updateTime,
      row.operator,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  )
  // \uFEFF BOM 保证 Excel 打开中文不乱码
  const csv = '\uFEFF' + [header.join(','), ...lines].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `歌手列表-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success('已导出当前页数据')
}

// ---------- 弹窗 / 抽屉状态 ----------

const formVisible = ref(false)
const editingArtist = ref<Artist | null>(null)
const detailVisible = ref(false)
const detailArtistId = ref<number | null>(null)
const detailRef = ref<InstanceType<typeof ArtistDetailDrawer> | null>(null)
const auditVisible = ref(false)
const auditingArtist = ref<Artist | null>(null)
const aliasVisible = ref(false)
const aliasArtist = ref<Artist | null>(null)
const songVisible = ref(false)
const songArtist = ref<Artist | null>(null)
const albumVisible = ref(false)
const albumArtist = ref<Artist | null>(null)
const categoryVisible = ref(false)
const importVisible = ref(false)

const { reloadCategories } = useArtistCategories()

/** 分类变更：刷新下拉字典，并重载列表以同步歌手的分类名展示 */
function onCategoriesChanged(): void {
  void reloadCategories().catch((err: unknown) => ElMessage.error(errorText(err)))
  refresh(false)
}

/** 审核成功：刷新列表；详情抽屉若开着则原地刷新已加载的 Tab */
function onAuditSuccess(): void {
  refresh(false)
  detailRef.value?.reload()
}

// ---------- 行动作分发（ArtistTable emit('action', action, row)） ----------

/** 状态机兜底校验：表格已禁用非法按钮，此处防御行数据过期的情况 */
function denyOf(action: ArtistAction, row: Artist): string | null {
  return actionDenyReason(row.auditStatus, action)
}

async function onRowAction(action: string, row: Artist): Promise<void> {
  switch (action) {
    case 'detail':
      detailArtistId.value = row.id
      detailVisible.value = true
      break
    case 'edit': {
      const reason = denyOf('edit', row)
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      editingArtist.value = row
      formVisible.value = true
      break
    }
    case 'audit': {
      const reason = denyOf('audit', row)
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      auditingArtist.value = row
      auditVisible.value = true
      break
    }
    case 'songs':
      songArtist.value = row
      songVisible.value = true
      break
    case 'albums':
      albumArtist.value = row
      albumVisible.value = true
      break
    case 'aliases': {
      const reason = denyOf('alias', row)
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      aliasArtist.value = row
      aliasVisible.value = true
      break
    }
    case 'tags':
      openBatchTag([row])
      break
    case 'toggleShow': {
      // 展示 / 隐藏切换：仅审核通过的歌手可"展示中"，隐藏仅对"展示中"可用
      const showing = row.visibility !== 'visible'
      const reason = denyOf(showing ? 'show' : 'hide', row)
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      const ok = await confirmed(
        showing
          ? `确定将歌手「${row.name}」设为展示中吗？设置后用户端可见。`
          : `确定隐藏歌手「${row.name}」吗？隐藏后用户端将不可见。`,
        '展示状态确认',
        showing ? '设为展示' : '确定隐藏',
      )
      if (!ok) return
      try {
        await updateVisibility(row.id, showing)
        ElMessage.success(showing ? '已设为展示中' : '已隐藏，操作已记录')
        refresh(false)
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
    case 'delete': {
      const reason = denyOf('delete', row)
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      const ok = await confirmed(
        `确定删除歌手「${row.name}」吗？删除将同时解除其歌曲 / 专辑关联，操作不可恢复并记入日志。`,
        '删除确认',
        '确定删除',
      )
      if (!ok) return
      try {
        await removeArtists([row.id])
        ElMessage.success('已删除，操作已记录')
        refresh(false)
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
  }
}

function openCreate(): void {
  editingArtist.value = null
  formVisible.value = true
}
</script>
<style scoped lang="scss">
.artist-header {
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

.artist-toolbar {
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