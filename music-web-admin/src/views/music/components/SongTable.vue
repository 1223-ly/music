<template>
  <div>
    <!-- 自定义显示列 -->
    <div class="song-table__toolbar">
      <el-popover placement="bottom-end" width="180" trigger="click">
        <template #reference>
          <el-button size="small">显示列设置</el-button>
        </template>
        <el-checkbox-group v-model="visibleOptional" class="song-table__columns">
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
      @selection-change="emit('selection-change', $event as Song[])"
    >
      <!-- 封面缩略图：无封面显示首字占位 -->
      <template #cover="{ row }">
        <el-image
          v-if="row.cover"
          :src="row.cover"
          fit="cover"
          :preview-src-list="[row.cover]"
          preview-teleported
          style="width: 40px; height: 40px; border-radius: 4px"
        />
        <span v-else class="song-table__cover-fallback">{{ row.name?.slice(0, 1) }}</span>
      </template>

      <template #name="{ row }">
        <span class="song-table__name">{{ row.name }}</span>
      </template>

      <template #artist="{ row }">{{ (row.artistNames ?? []).join(' / ') }}</template>
      <template #duration="{ row }">{{ formatDuration(row.durationSec) }}</template>
      <template #playCount="{ row }">{{ formatNumber(row.playCount) }}</template>
      <template #updateTime="{ row }">{{ row.updateTime }}</template>

      <template #status="{ row }">
        <el-tooltip
          v-if="row.status === 'rejected' && row.lastAuditComment"
          :content="`驳回原因：${row.lastAuditComment}`"
          placement="top"
        >
          <el-tag
            :type="SONG_STATUS_META[row.status as SongStatus]?.tagType ?? 'info'"
            size="small"
          >
            {{ SONG_STATUS_META[row.status as SongStatus]?.label ?? row.status }}
          </el-tag>
        </el-tooltip>
        <el-tag
          v-else
          :type="SONG_STATUS_META[row.status as SongStatus]?.tagType ?? 'info'"
          size="small"
        >
          {{ SONG_STATUS_META[row.status as SongStatus]?.label ?? row.status }}
        </el-tag>
      </template>

      <!-- 操作列：状态机禁用 + 原因提示 -->
      <template #actions="{ row }">
        <el-button link type="primary" @click="emit('action', 'detail', row as Song)"
          >详情</el-button
        >
        <el-button link type="primary" @click="emit('action', 'edit', row as Song)">编辑</el-button>
        <el-tooltip
          v-if="denyReason(row as Song, 'publish') && row.status !== 'online'"
          :content="denyReason(row as Song, 'publish') ?? ''"
          placement="top"
        >
          <span>
            <el-button link type="success" disabled>上架</el-button>
          </span>
        </el-tooltip>
        <el-button
          v-else-if="row.status !== 'online'"
          link
          type="success"
          @click="emit('action', 'publish', row as Song)"
        >
          上架
        </el-button>
        <el-button
          v-if="row.status === 'online'"
          link
          type="warning"
          @click="emit('action', 'unpublish', row as Song)"
        >
          下架
        </el-button>
        <el-dropdown trigger="click" @command="(cmd) => emit('action', String(cmd), row as Song)">
          <el-button link type="primary">更多</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="replace">替换资源</el-dropdown-item>
              <el-dropdown-item command="copyright">版权信息</el-dropdown-item>
              <el-dropdown-item command="audit">审核记录</el-dropdown-item>
              <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>

      <template #empty>
        <el-empty description="没有符合条件的歌曲">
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
import { formatNumber } from '@/utils/format'
import type { Song, SongStatus } from '@/views/music/types'
import { SONG_STATUS_META, actionDenyReason } from '@/views/music/constants'

/**
 * 歌曲表格：封装列定义（含封面/状态/操作列）与自定义显示列。
 * 行操作按状态机渲染：非法操作禁用并用 tooltip 提示原因（见 constants.ts）。
 */
defineProps<{
  /** 服务端取数函数（DataTable 约定） */
  fetch: (query: Record<string, unknown>) => Promise<PageResult<unknown>>
  /** 筛选参数（深监听） */
  params: Record<string, unknown>
}>()

const emit = defineEmits<{
  /** 统一行动作：detail / edit / publish / unpublish / replace / copyright / audit / delete */
  action: [action: string, row: Song]
  'selection-change': [rows: Song[]]
}>()

const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)

// ---------- 自定义显示列 ----------
// 必需列始终显示；可选列由用户勾选（偏好保存在组件内，刷新恢复默认）
const OPTIONAL_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'albumName', label: '专辑' },
  { key: 'durationSec', label: '时长' },
  { key: 'category', label: '分类' },
  { key: 'playCount', label: '播放量' },
  { key: 'updateTime', label: '更新时间' },
  { key: 'operator', label: '操作人' },
]

const visibleOptional = ref<string[]>(OPTIONAL_COLUMNS.map((item) => item.key))

const columns = computed<DataTableColumn[]>(() => {
  const optional: DataTableColumn[] = []
  if (visibleOptional.value.includes('albumName')) {
    optional.push({ prop: 'albumName', label: '专辑', minWidth: 120 })
  }
  if (visibleOptional.value.includes('durationSec')) {
    optional.push({ prop: 'durationSec', label: '时长', width: 90, slot: 'duration' })
  }
  if (visibleOptional.value.includes('category')) {
    optional.push({ prop: 'category', label: '分类', width: 90 })
  }
  if (visibleOptional.value.includes('playCount')) {
    optional.push({
      prop: 'playCount',
      label: '播放量',
      sortable: true,
      width: 110,
      slot: 'playCount',
    })
  }
  if (visibleOptional.value.includes('updateTime')) {
    optional.push({
      prop: 'updateTime',
      label: '更新时间',
      sortable: true,
      minWidth: 150,
      slot: 'updateTime',
    })
  }
  if (visibleOptional.value.includes('operator')) {
    optional.push({ prop: 'operator', label: '操作人', width: 90 })
  }
  return [
    { prop: 'id', label: '歌曲 ID', width: 90 },
    { prop: 'cover', label: '封面', width: 72, slot: 'cover' },
    { prop: 'name', label: '歌曲名称', minWidth: 140, slot: 'name' },
    { prop: 'artistNames', label: '歌手', minWidth: 130, slot: 'artist' },
    ...optional,
    { prop: 'status', label: '状态', width: 96, slot: 'status' },
    { label: '操作', width: 200, fixed: 'right', slot: 'actions' },
  ]
})

// ---------- 展示辅助 ----------

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '-'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** 状态机：非法操作禁用并提示原因；禁用按钮不触发 hover，用 span 包裹承接 tooltip */
function denyReason(row: Song, action: 'publish' | 'unpublish' | 'replace'): string | null {
  return actionDenyReason(row.status as SongStatus, action)
}

defineExpose({ refresh: (resetPage?: boolean) => tableRef.value?.refresh(resetPage) })
</script>
<style scoped lang="scss">
.song-table {
  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__columns {
    display: flex;
    flex-direction: column;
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
}
</style>