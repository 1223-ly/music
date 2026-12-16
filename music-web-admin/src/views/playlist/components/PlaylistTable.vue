<template>
  <div>
    <!-- 自定义显示列 -->
    <div class="playlist-table__toolbar">
      <el-popover placement="bottom-end" width="180" trigger="click">
        <template #reference>
          <el-button size="small">显示列设置</el-button>
        </template>
        <el-checkbox-group v-model="visibleOptional" class="playlist-table__columns">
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
      @selection-change="emit('selection-change', $event as Playlist[])"
    >
      <!-- 封面缩略图：无封面显示名称首字占位 -->
      <template #cover="{ row }">
        <el-image
          v-if="row.cover"
          :src="row.cover"
          fit="cover"
          :preview-src-list="[row.cover]"
          preview-teleported
          class="playlist-table__cover"
        />
        <span v-else class="playlist-table__cover-fallback">{{ row.name?.slice(0, 1) }}</span>
      </template>

      <template #name="{ row }">
        <span class="playlist-table__name">{{ row.name }}</span>
      </template>

      <!-- 审核状态：已下架 / 驳回时 tooltip 展示原因 -->
      <template #auditStatus="{ row }">
        <el-tag
          :type="AUDIT_STATUS_META[row.auditStatus as keyof typeof AUDIT_STATUS_META]?.tagType ?? 'info'"
          size="small"
        >
          {{ AUDIT_STATUS_META[row.auditStatus as keyof typeof AUDIT_STATUS_META]?.label ?? row.auditStatus }}
        </el-tag>
      </template>

      <template #displayStatus="{ row }">
        <el-tag
          :type="DISPLAY_STATUS_META[row.displayStatus as keyof typeof DISPLAY_STATUS_META]?.tagType ?? 'info'"
          size="small"
        >
          {{ DISPLAY_STATUS_META[row.displayStatus as keyof typeof DISPLAY_STATUS_META]?.label ?? row.displayStatus }}
        </el-tag>
      </template>

      <template #featureStatus="{ row }">
        <el-tag
          :type="FEATURE_STATUS_META[row.featureStatus as keyof typeof FEATURE_STATUS_META]?.tagType ?? 'info'"
          size="small"
        >
          {{ FEATURE_STATUS_META[row.featureStatus as keyof typeof FEATURE_STATUS_META]?.label ?? row.featureStatus }}
        </el-tag>
      </template>

      <!-- 举报数：有待处理举报时高亮 -->
      <template #reportCount="{ row }">
        <el-tooltip
          v-if="(row as Playlist).reportCount > 0"
          content="存在待处理的举报，请在详情的举报记录中处理"
          placement="top"
        >
          <span class="playlist-table__report">{{ row.reportCount }}</span>
        </el-tooltip>
        <span v-else class="playlist-table__muted">{{ row.reportCount }}</span>
      </template>

      <!-- 操作列：按流转规则禁用 + 原因提示（禁用按钮用 span 包裹承接 tooltip） -->
      <template #actions="{ row }">
        <el-button link type="primary" @click="emit('action', 'detail', row as Playlist)">
          详情
        </el-button>
        <el-tooltip
          :content="denyOf(row as Playlist, 'audit') ?? ''"
          :disabled="!denyOf(row as Playlist, 'audit')"
          placement="top"
        >
          <span v-if="denyOf(row as Playlist, 'audit')" class="playlist-table__disabled">
            <el-button link type="primary" disabled>审核</el-button>
          </span>
          <el-button
            v-else
            link
            type="primary"
            @click="emit('action', 'audit', row as Playlist)"
          >
            审核
          </el-button>
        </el-tooltip>
        <el-tooltip
          :content="denyOf(row as Playlist, 'feature') ?? ''"
          :disabled="!denyOf(row as Playlist, 'feature')"
          placement="top"
        >
          <span v-if="denyOf(row as Playlist, 'feature')" class="playlist-table__disabled">
            <el-button link type="primary" disabled>精选设置</el-button>
          </span>
          <el-button
            v-else
            link
            type="primary"
            @click="emit('action', 'feature', row as Playlist)"
          >
            精选设置
          </el-button>
        </el-tooltip>
        <el-tooltip
          :content="denyOf(row as Playlist, 'offline') ?? ''"
          :disabled="!denyOf(row as Playlist, 'offline')"
          placement="top"
        >
          <span v-if="denyOf(row as Playlist, 'offline')" class="playlist-table__disabled">
            <el-button link type="warning" disabled>下架</el-button>
          </span>
          <el-button
            v-else
            link
            type="warning"
            @click="emit('action', 'offline', row as Playlist)"
          >
            下架
          </el-button>
        </el-tooltip>
        <el-dropdown
          trigger="click"
          @command="(cmd: string) => emit('action', cmd, row as Playlist)"
        >
          <el-button link type="primary">更多</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="quality">质量检查</el-dropdown-item>
              <el-dropdown-item command="reports">
                举报记录
                <el-badge
                  v-if="(row as Playlist).reportCount > 0"
                  :value="(row as Playlist).reportCount"
                  class="playlist-table__badge"
                />
              </el-dropdown-item>
              <el-dropdown-item
                v-if="(row as Playlist).displayStatus === 'visible'"
                command="toggleShow"
              >
                隐藏
              </el-dropdown-item>
              <el-dropdown-item
                v-else-if="(row as Playlist).auditStatus === 'approved'"
                command="toggleShow"
              >
                展示
              </el-dropdown-item>
              <el-dropdown-item
                v-if="(row as Playlist).featureStatus === 'featured'"
                command="cancelFeature"
                divided
              >
                取消精选
              </el-dropdown-item>
              <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>

      <template #empty>
        <el-empty description="没有符合条件的歌单">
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
import type { Playlist } from '@/views/playlist/types'
import {
  AUDIT_STATUS_META,
  DISPLAY_STATUS_META,
  FEATURE_STATUS_META,
  playlistDenyReason,
} from '@/views/playlist/constants'

/**
 * 歌单表格：封装列定义（封面 / 三状态 / 质量状态 / 操作列）与自定义显示列。
 * 审核 / 精选 / 下架按钮按流转规则渲染（见 constants.ts）：不满足前置状态的
 * 按钮禁用并用 tooltip 提示原因；审核按钮保持可用（弹窗内展示质量检查结果，
 * 通过被拦截但驳回不受限）。
 */
defineProps<{
  /** 服务端取数函数（DataTable 约定） */
  fetch: (query: Record<string, unknown>) => Promise<PageResult<unknown>>
  /** 筛选参数（深监听） */
  params: Record<string, unknown>
}>()

const emit = defineEmits<{
  /** 统一行动作：detail / audit / feature / cancelFeature / offline / toggleShow / quality / reports / delete */
  action: [action: string, row: Playlist]
  'selection-change': [rows: Playlist[]]
}>()

const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)

// ---------- 自定义显示列 ----------
// 必需列始终显示（封面 / ID / 名称 / 创建者 / 类型 / 数量 / 三状态 / 操作）；可选列由用户勾选
const OPTIONAL_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'createTime', label: '创建时间' },
  { key: 'updateTime', label: '更新时间' },
  { key: 'operator', label: '操作人' },
]

const visibleOptional = ref<string[]>(OPTIONAL_COLUMNS.map((item) => item.key))

const columns = computed<DataTableColumn[]>(() => {
  const optional: DataTableColumn[] = []
  if (visibleOptional.value.includes('createTime')) {
    optional.push({ prop: 'createTime', label: '创建时间', width: 160, sortable: true })
  }
  if (visibleOptional.value.includes('updateTime')) {
    optional.push({ prop: 'updateTime', label: '更新时间', width: 160, sortable: true })
  }
  if (visibleOptional.value.includes('operator')) {
    optional.push({ prop: 'operator', label: '操作人', width: 90 })
  }
  return [
    { prop: 'cover', label: '封面', width: 68, slot: 'cover' },
    { prop: 'id', label: '歌单 ID', width: 90 },
    { prop: 'name', label: '歌单名称', minWidth: 150, slot: 'name' },
    { prop: 'creator', label: '创建者', width: 110 },
    { prop: 'playlistType', label: '歌单类型', width: 100 },
    { prop: 'songCount', label: '歌曲数量', width: 96, sortable: true },
    { prop: 'auditStatus', label: '审核状态', width: 100, slot: 'auditStatus' },
    { prop: 'displayStatus', label: '展示状态', width: 96, slot: 'displayStatus' },
    { prop: 'featureStatus', label: '精选状态', width: 96, slot: 'featureStatus' },
    { prop: 'reportCount', label: '举报数', width: 88, slot: 'reportCount', sortable: true },
    ...optional,
    { label: '操作', width: 300, fixed: 'right', slot: 'actions' },
  ]
})

// ---------- 流转规则辅助（规则见 constants.ts） ----------

/** 行内按钮的禁用原因（禁用时 tooltip 展示原因；null 表示可用） */
function denyOf(
  row: Playlist,
  action: 'audit' | 'feature' | 'offline' | 'show' | 'hide',
): string | null {
  return playlistDenyReason(
    {
      auditStatus: row.auditStatus,
      displayStatus: row.displayStatus,
      qualityStatus: row.qualityStatus,
    },
    action,
  )
}

defineExpose({ refresh: (resetPage?: boolean) => tableRef.value?.refresh(resetPage) })
</script>
<style scoped lang="scss">
.playlist-table {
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

  &__report {
    font-weight: 600;
    color: var(--el-color-danger);
  }

  &__muted {
    color: var(--el-text-color-secondary);
  }

  &__badge {
    margin-left: 6px;
  }

  // 包裹禁用按钮以承接 tooltip；inline-flex 保证与其他按钮基线对齐
  &__disabled {
    display: inline-flex;
    align-items: center;
    margin-left: 12px;
  }
}
</style>