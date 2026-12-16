<template>
  <div>
    <!-- 自定义显示列 -->
    <div class="album-table__toolbar">
      <el-popover placement="bottom-end" width="180" trigger="click">
        <template #reference>
          <el-button size="small">显示列设置</el-button>
        </template>
        <el-checkbox-group v-model="visibleOptional" class="album-table__columns">
          <el-checkbox v-for="item in OPTIONAL_COLUMNS" :key="item.key" :value="item.key">
            {{ item.label }}
          </el-checkbox>
        </el-checkbox-group>
      </el-popover>
    </div>

    <DataTable
      ref="tableRef"
      :columns="columns"
      :fetch="fetch"
      :params="params"
      selection
      @selection-change="emit('selection-change', $event as Album[])"
    >
      <!-- 封面缩略图：无封面显示名称首字占位 -->
      <template #cover="{ row }">
        <el-image
          v-if="row.cover"
          :src="row.cover"
          fit="cover"
          :preview-src-list="[row.cover]"
          preview-teleported
          class="album-table__cover"
        />
        <span v-else class="album-table__cover-fallback">{{ row.name?.slice(0, 1) }}</span>
      </template>

      <template #name="{ row }">
        <span class="album-table__name">{{ row.name }}</span>
      </template>

      <template #artist="{ row }">
        <span>{{ (row.artistNames ?? []).join(' / ') || '—' }}</span>
      </template>

      <!-- 完整性状态：缺失 / 异常时 tooltip 展示引导 -->
      <template #completeness="{ row }">
        <el-tooltip
          v-if="row.completenessStatus !== 'complete'"
          :content="
            row.completenessStatus === 'broken'
              ? '存在已删除或不存在的曲目引用，请查看详情中的完整性检查'
              : '存在缺失的必填项，请查看详情中的完整性检查'
          "
          placement="top"
        >
          <el-tag
            :type="COMPLETENESS_META[row.completenessStatus as CompletenessStatus]?.tagType ?? 'info'"
            size="small"
          >
            {{ COMPLETENESS_META[row.completenessStatus as CompletenessStatus]?.label ?? row.completenessStatus }}
          </el-tag>
        </el-tooltip>
        <el-tag
          v-else
          :type="COMPLETENESS_META[row.completenessStatus as CompletenessStatus]?.tagType ?? 'info'"
          size="small"
        >
          {{ COMPLETENESS_META[row.completenessStatus as CompletenessStatus]?.label ?? row.completenessStatus }}
        </el-tag>
      </template>

      <template #visibility="{ row }">
        <el-tag :type="VISIBILITY_META[row.visibility]?.tagType ?? 'info'" size="small">
          {{ VISIBILITY_META[row.visibility]?.label ?? row.visibility }}
        </el-tag>
      </template>

      <!-- 操作列：展示流转禁用 + 原因提示（禁用按钮用 span 包裹承接 tooltip） -->
      <template #actions="{ row }">
        <el-button link type="primary" @click="emit('action', 'detail', row as Album)">
          详情
        </el-button>
        <el-button link type="primary" @click="emit('action', 'edit', row as Album)">编辑</el-button>
        <el-button link type="primary" @click="emit('action', 'songs', row as Album)">
          曲目管理
        </el-button>
        <el-tooltip v-if="toggleMeta(row as Album).reason" :content="toggleMeta(row as Album).reason" placement="top">
          <span class="album-table__disabled">
            <el-button link :type="row.visibility === 'visible' ? 'warning' : 'success'" disabled>
              {{ toggleMeta(row as Album).label }}
            </el-button>
          </span>
        </el-tooltip>
        <el-button
          v-else
          link
          :type="row.visibility === 'visible' ? 'warning' : 'success'"
          @click="emit('action', 'toggleShow', row as Album)"
        >
          {{ toggleMeta(row as Album).label }}
        </el-button>
        <el-dropdown
          trigger="click"
          @command="(cmd: string) => emit('action', cmd, row as Album)"
        >
          <el-button link type="primary">更多</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="versions">版本管理</el-dropdown-item>
              <el-dropdown-item command="completeness">完整性检查</el-dropdown-item>
              <el-dropdown-item command="validate">关联校验</el-dropdown-item>
              <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>

      <template #empty>
        <el-empty description="没有符合条件的专辑">
          <el-button type="primary" @click="tableRef?.refresh(true)">重置查询</el-button>
        </el-empty>
      </template>
    </DataTable>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import type { Album, AlbumStatus, CompletenessStatus } from '@/views/album/types'
import {
  COMPLETENESS_META,
  VISIBILITY_META,
  visibilityDenyReason,
} from '@/views/album/constants'

/**
 * 专辑表格：封装列定义（封面 / 双状态 / 操作列）与自定义显示列。
 * 展示/隐藏按钮按流转规则渲染（见 constants.ts）：草稿或完整性不通过的专辑
 * 禁止展示，禁用并用 tooltip 提示原因。
 */
defineProps<{
  /** 服务端取数函数（DataTable 约定） */
  fetch: (query: Record<string, unknown>) => Promise<PageResult<unknown>>
  /** 筛选参数（深监听） */
  params: Record<string, unknown>
}>()

const emit = defineEmits<{
  /** 统一行动作：detail / edit / songs / toggleShow / versions / validate / delete */
  action: [action: string, row: Album]
  'selection-change': [rows: Album[]]
}>()

const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)

// ---------- 自定义显示列 ----------
// 必需列始终显示（封面 / ID / 名称 / 歌手 / 类型 / 双状态 / 操作）；可选列由用户勾选
const OPTIONAL_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'releaseDate', label: '发行日期' },
  { key: 'versionType', label: '版本类型' },
  { key: 'trackCount', label: '曲目数' },
  { key: 'updateTime', label: '更新时间' },
  { key: 'operator', label: '操作人' },
]

const visibleOptional = ref<string[]>(OPTIONAL_COLUMNS.map((item) => item.key))

const columns = computed<DataTableColumn[]>(() => {
  const optional: DataTableColumn[] = []
  if (visibleOptional.value.includes('releaseDate')) {
    optional.push({ prop: 'releaseDate', label: '发行日期', width: 110, sortable: true })
  }
  if (visibleOptional.value.includes('versionType')) {
    optional.push({ prop: 'versionType', label: '版本类型', width: 90 })
  }
  if (visibleOptional.value.includes('trackCount')) {
    optional.push({ prop: 'trackCount', label: '曲目数', width: 90, sortable: true })
  }
  if (visibleOptional.value.includes('updateTime')) {
    optional.push({ prop: 'updateTime', label: '更新时间', width: 160, sortable: true })
  }
  if (visibleOptional.value.includes('operator')) {
    optional.push({ prop: 'operator', label: '操作人', width: 90 })
  }
  return [
    { prop: 'cover', label: '封面', width: 68, slot: 'cover' },
    { prop: 'id', label: '专辑 ID', width: 90 },
    { prop: 'name', label: '专辑名称', minWidth: 150, slot: 'name' },
    { prop: 'artistNames', label: '所属歌手', minWidth: 130, slot: 'artist' },
    { prop: 'albumType', label: '专辑类型', width: 100 },
    ...optional,
    { prop: 'completenessStatus', label: '完整性状态', width: 110, slot: 'completeness' },
    { prop: 'visibility', label: '展示状态', width: 96, slot: 'visibility' },
    { label: '操作', width: 270, fixed: 'right', slot: 'actions' },
  ]
})

// ---------- 展示流转辅助（规则见 constants.ts） ----------

function denyOf(row: Album, action: 'show' | 'hide'): string | null {
  return visibilityDenyReason(
    {
      status: row.status as AlbumStatus,
      visibility: row.visibility,
      completenessStatus: row.completenessStatus as CompletenessStatus,
    },
    action,
  )
}

/** 行内展示/隐藏按钮的文案与禁用原因（禁用时 tooltip 展示原因） */
function toggleMeta(row: Album): { label: string; reason: string } {
  if (row.visibility === 'visible') {
    return { label: '隐藏', reason: denyOf(row, 'hide') ?? '' }
  }
  return { label: '展示', reason: denyOf(row, 'show') ?? '' }
}

defineExpose({ refresh: (resetPage?: boolean) => tableRef.value?.refresh(resetPage) })
</script>
<style scoped lang="scss">
.album-table {
  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__columns {
    display: flex;
    flex-direction: column;
  }

  &__cover {
    width: 40px;
    height: 40px;
    border-radius: 4px;
  }

  &__cover-fallback {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    font-size: 16px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 4px;
  }

  &__name {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  // 包裹禁用按钮以承接 tooltip；inline-flex 保证与其他按钮基线对齐
  &__disabled {
    display: inline-flex;
    align-items: center;
    margin-left: 12px;
  }
}
</style>