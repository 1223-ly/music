<template>
  <div>
    <!-- 自定义显示列 -->
    <div class="artist-table__toolbar">
      <el-popover placement="bottom-end" width="180" trigger="click">
        <template #reference>
          <el-button size="small">显示列设置</el-button>
        </template>
        <el-checkbox-group v-model="visibleOptional" class="artist-table__columns">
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
      @selection-change="emit('selection-change', $event as Artist[])"
    >
      <!-- 头像缩略图：无头像显示艺名首字占位 -->
      <template #avatar="{ row }">
        <el-image
          v-if="row.avatar"
          :src="row.avatar"
          fit="cover"
          :preview-src-list="[row.avatar]"
          preview-teleported
          class="artist-table__avatar"
        />
        <span v-else class="artist-table__avatar-fallback">{{ row.stageName?.slice(0, 1) }}</span>
      </template>

      <template #name="{ row }">
        <span class="artist-table__name">{{ row.name }}</span>
      </template>

      <!-- 分类标签：最多展示 2 个，其余折叠为 +N，tooltip 展示全部 -->
      <template #category="{ row }">
        <el-tooltip
          v-if="(row.categoryNames ?? []).length > 0"
          :content="(row.categoryNames ?? []).join(' / ')"
          placement="top"
        >
          <span class="artist-table__tags">
            <el-tag
              v-for="tagName in row.categoryNames.slice(0, 2)"
              :key="tagName"
              size="small"
              effect="plain"
            >
              {{ tagName }}
            </el-tag>
            <span v-if="row.categoryNames.length > 2" class="artist-table__more">
              +{{ row.categoryNames.length - 2 }}
            </span>
          </span>
        </el-tooltip>
        <span v-else class="artist-table__empty">—</span>
      </template>

      <!-- 审核状态：驳回时 tooltip 展示驳回原因 -->
      <template #auditStatus="{ row }">
        <el-tooltip
          v-if="row.auditStatus === 'rejected' && row.lastAuditComment"
          :content="`驳回原因：${row.lastAuditComment}`"
          placement="top"
        >
          <el-tag :type="AUDIT_STATUS_META[row.auditStatus as AuditStatus]?.tagType ?? 'info'" size="small">
            {{ AUDIT_STATUS_META[row.auditStatus as AuditStatus]?.label ?? row.auditStatus }}
          </el-tag>
        </el-tooltip>
        <el-tag
          v-else
          :type="AUDIT_STATUS_META[row.auditStatus as AuditStatus]?.tagType ?? 'info'"
          size="small"
        >
          {{ AUDIT_STATUS_META[row.auditStatus as AuditStatus]?.label ?? row.auditStatus }}
        </el-tag>
      </template>

      <template #visibility="{ row }">
        <el-tag :type="VISIBILITY_META[row.visibility]?.tagType ?? 'info'" size="small">
          {{ VISIBILITY_META[row.visibility]?.label ?? row.visibility }}
        </el-tag>
      </template>

      <!-- 操作列：状态机禁用 + 原因提示（禁用按钮不触发 hover，用 span 包裹承接 tooltip） -->
      <template #actions="{ row }">
        <el-button link type="primary" @click="emit('action', 'detail', row as Artist)">
          详情
        </el-button>
        <el-tooltip v-if="isLocked(row as Artist)" :content="editDenyReason(row as Artist)" placement="top">
          <span class="artist-table__disabled">
            <el-button link type="primary" disabled>编辑</el-button>
          </span>
        </el-tooltip>
        <el-button v-else link type="primary" @click="emit('action', 'edit', row as Artist)">
          编辑
        </el-button>
        <el-button
          v-if="row.auditStatus === 'pending'"
          link
          type="warning"
          @click="emit('action', 'audit', row as Artist)"
        >
          审核
        </el-button>
        <el-tooltip v-else :content="auditDenyReason(row as Artist)" placement="top">
          <span class="artist-table__disabled">
            <el-button link type="warning" disabled>审核</el-button>
          </span>
        </el-tooltip>
        <el-button link type="primary" @click="emit('action', 'songs', row as Artist)">
          关联歌曲
        </el-button>
        <el-button link type="primary" @click="emit('action', 'albums', row as Artist)">
          关联专辑
        </el-button>
        <el-dropdown
          trigger="click"
          @command="(cmd: string) => emit('action', cmd, row as Artist)"
        >
          <el-button link type="primary">更多</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="aliases" :disabled="isLocked(row as Artist)">
                {{ isLocked(row as Artist) ? '别名管理（资料锁定）' : '别名管理' }}
              </el-dropdown-item>
              <el-dropdown-item command="tags">分类标签</el-dropdown-item>
              <el-dropdown-item
                command="toggleShow"
                :disabled="toggleMeta(row as Artist).disabled"
              >
                {{ toggleMeta(row as Artist).label }}
              </el-dropdown-item>
              <el-dropdown-item
                command="delete"
                divided
                :disabled="!!deleteDenyReason(row as Artist)"
              >
                {{ deleteDenyReason(row as Artist) ? '删除（资料锁定）' : '删除' }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>

      <template #empty>
        <el-empty description="没有符合条件的歌手">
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
import type { Artist, AuditStatus } from '@/views/artist/types'
import { AUDIT_STATUS_META, VISIBILITY_META, actionDenyReason } from '@/views/artist/constants'

/**
 * 歌手表格：封装列定义（头像 / 分类标签 / 双状态 / 操作列）与自定义显示列。
 * 行操作按状态机渲染（规则见 constants.ts）：
 * - "审核"仅待审核可用；"编辑"在待审核时锁定；
 * - "更多"里的展示切换 / 别名管理 / 删除在非法状态下禁用，并把原因写进文案。
 */
defineProps<{
  /** 服务端取数函数（DataTable 约定） */
  fetch: (query: Record<string, unknown>) => Promise<PageResult<unknown>>
  /** 筛选参数（深监听） */
  params: Record<string, unknown>
}>()

const emit = defineEmits<{
  /**
   * 统一行动作：detail / edit / audit / songs / albums / aliases / tags / toggleShow / delete
   * 表格只负责"能否点"，业务校验与二次确认由父组件 index.vue 处理
   */
  action: [action: string, row: Artist]
  'selection-change': [rows: Artist[]]
}>()

const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)

// ---------- 自定义显示列 ----------
// 必需列始终显示（头像 / ID / 名称 / 艺名 / 分类 / 双状态 / 操作）；可选列由用户勾选
const OPTIONAL_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'region', label: '地区' },
  { key: 'songCount', label: '歌曲数' },
  { key: 'albumCount', label: '专辑数' },
  { key: 'updateTime', label: '更新时间' },
  { key: 'operator', label: '操作人' },
]

const visibleOptional = ref<string[]>(OPTIONAL_COLUMNS.map((item) => item.key))

const columns = computed<DataTableColumn[]>(() => {
  const optional: DataTableColumn[] = []
  if (visibleOptional.value.includes('region')) {
    optional.push({ prop: 'region', label: '地区', width: 100 })
  }
  if (visibleOptional.value.includes('songCount')) {
    optional.push({ prop: 'songCount', label: '歌曲数', width: 90, sortable: true })
  }
  if (visibleOptional.value.includes('albumCount')) {
    optional.push({ prop: 'albumCount', label: '专辑数', width: 90, sortable: true })
  }
  if (visibleOptional.value.includes('updateTime')) {
    optional.push({ prop: 'updateTime', label: '更新时间', width: 160, sortable: true })
  }
  if (visibleOptional.value.includes('operator')) {
    optional.push({ prop: 'operator', label: '操作人', width: 90 })
  }
  return [
    { prop: 'avatar', label: '头像', width: 68, slot: 'avatar' },
    { prop: 'id', label: '歌手 ID', width: 90 },
    { prop: 'name', label: '歌手名称', minWidth: 130, slot: 'name' },
    { prop: 'stageName', label: '艺名', minWidth: 120 },
    ...optional,
    { prop: 'categoryNames', label: '分类标签', minWidth: 150, slot: 'category' },
    { prop: 'auditStatus', label: '资料审核状态', width: 110, slot: 'auditStatus' },
    { prop: 'visibility', label: '展示状态', width: 96, slot: 'visibility' },
    { label: '操作', width: 330, fixed: 'right', slot: 'actions' },
  ]
})

// ---------- 状态机辅助 ----------

/** 待审核 = 资料锁定（编辑 / 别名 / 删除 / 批量标签均不可用） */
function isLocked(row: Artist): boolean {
  return actionDenyReason(row.auditStatus as AuditStatus, 'edit') !== null
}

function editDenyReason(row: Artist): string {
  return actionDenyReason(row.auditStatus as AuditStatus, 'edit') ?? ''
}

function auditDenyReason(row: Artist): string {
  return actionDenyReason(row.auditStatus as AuditStatus, 'audit') ?? ''
}

function deleteDenyReason(row: Artist): string {
  return actionDenyReason(row.auditStatus as AuditStatus, 'delete') ?? ''
}

/** "更多"里的展示切换：展示中 → 隐藏；否则 → 设为展示（仅审核通过可用） */
function toggleMeta(row: Artist): { label: string; disabled: boolean } {
  if (row.visibility === 'visible') return { label: '隐藏', disabled: false }
  const denied = actionDenyReason(row.auditStatus as AuditStatus, 'show') !== null
  return { label: denied ? '设为展示（仅审核通过可展示）' : '设为展示', disabled: denied }
}

defineExpose({ refresh: (resetPage?: boolean) => tableRef.value?.refresh(resetPage) })
</script>
<style scoped lang="scss">
.artist-table {
  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__columns {
    display: flex;
    flex-direction: column;
  }

  &__avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
  }

  &__avatar-fallback {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    font-size: 16px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 50%;
  }

  &__name {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__tags {
    display: inline-flex;
    gap: 4px;
    align-items: center;
  }

  &__more,
  &__empty {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  // 包裹禁用按钮以承接 tooltip；inline-flex 保证与其他按钮基线对齐
  &__disabled {
    display: inline-flex;
    align-items: center;
    margin-left: 12px;
  }
}
</style>
