<template>
  <div>
    <!-- 自定义显示列 -->
    <div class="comment-table__toolbar">
      <el-popover placement="bottom-end" width="180" trigger="click">
        <template #reference>
          <el-button size="small">显示列设置</el-button>
        </template>
        <el-checkbox-group v-model="visibleOptional" class="comment-table__columns">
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
      @selection-change="emit('selection-change', $event as Comment[])"
    >
      <!-- 内容摘要：显示楼层与回复标记；敏感词命中片段在命中列展示 -->
      <template #content="{ row }">
        <span class="comment-table__content">
          <el-tag v-if="(row as Comment).parentId" size="small" effect="plain" class="comment-table__reply">
            回复
          </el-tag>
          {{ row.content }}
        </span>
      </template>

      <template #commentStatus="{ row }">
        <el-tag
          :type="COMMENT_STATUS_META[row.commentStatus as CommentStatus]?.tagType ?? 'info'"
          size="small"
        >
          {{ COMMENT_STATUS_META[row.commentStatus as CommentStatus]?.label ?? row.commentStatus }}
        </el-tag>
      </template>

      <template #auditStatus="{ row }">
        <el-tag
          :type="AUDIT_STATUS_META[row.auditStatus as keyof typeof AUDIT_STATUS_META]?.tagType ?? 'info'"
          size="small"
        >
          {{ AUDIT_STATUS_META[row.auditStatus as keyof typeof AUDIT_STATUS_META]?.label ?? row.auditStatus }}
        </el-tag>
      </template>

      <!-- 举报状态：有未处理举报时红色高亮 -->
      <template #report="{ row }">
        <el-tag
          :type="(row as Comment).reportCount > 0 ? REPORT_FLAG_META.reported.tagType : REPORT_FLAG_META.none.tagType"
          size="small"
          :effect="(row as Comment).reportCount > 0 ? 'light' : 'plain'"
        >
          {{ (row as Comment).reportCount > 0 ? `有举报 ${row.reportCount}` : '无举报' }}
        </el-tag>
      </template>

      <!-- 敏感词命中：红色标签 + Popover 展示命中词（列表不做高亮展开，完整明细在详情） -->
      <template #sensitive="{ row }">
        <template v-if="(row as Comment).sensitiveHitCount > 0">
          <el-popover placement="top" width="260" trigger="hover">
            <template #reference>
              <el-tag type="danger" size="small">{{ row.sensitiveHitCount }} 个命中</el-tag>
            </template>
            <div class="comment-table__hit-hint">
              {{ row.content }}
            </div>
            <div class="comment-table__hit-note">
              命中 {{ row.sensitiveHitCount }} 个敏感词，明细与位置请在详情的"检测结果"查看
            </div>
          </el-popover>
        </template>
        <span v-else class="comment-table__muted">—</span>
      </template>

      <!-- 操作列：按流转规则禁用 + 原因提示（禁用按钮用 span 包裹承接 tooltip） -->
      <template #actions="{ row }">
        <el-button link type="primary" @click="emit('action', 'detail', row as Comment)">
          详情
        </el-button>
        <el-tooltip
          :content="denyOf(row as Comment, 'approve') ?? ''"
          :disabled="!denyOf(row as Comment, 'approve')"
          placement="top"
        >
          <span v-if="denyOf(row as Comment, 'approve')" class="comment-table__disabled">
            <el-button link type="primary" disabled>通过</el-button>
          </span>
          <el-button
            v-else
            link
            type="success"
            @click="emit('action', 'approve', row as Comment)"
          >
            通过
          </el-button>
        </el-tooltip>
        <!-- 隐藏 / 恢复：按当前状态二选一 -->
        <template v-if="(row as Comment).commentStatus === 'hidden'">
          <el-button
            link
            type="success"
            @click="emit('action', 'handle-restore', row as Comment)"
          >
            恢复
          </el-button>
        </template>
        <el-tooltip
          v-else
          :content="denyOf(row as Comment, 'hide') ?? ''"
          :disabled="!denyOf(row as Comment, 'hide')"
          placement="top"
        >
          <span v-if="denyOf(row as Comment, 'hide')" class="comment-table__disabled">
            <el-button link type="warning" disabled>隐藏</el-button>
          </span>
          <el-button
            v-else
            link
            type="warning"
            @click="emit('action', 'handle-hide', row as Comment)"
          >
            隐藏
          </el-button>
        </el-tooltip>
        <el-tooltip
          :content="denyOf(row as Comment, 'delete') ?? ''"
          :disabled="!denyOf(row as Comment, 'delete')"
          placement="top"
        >
          <span v-if="denyOf(row as Comment, 'delete')" class="comment-table__disabled">
            <el-button link type="danger" disabled>删除</el-button>
          </span>
          <el-button
            v-else
            link
            type="danger"
            @click="emit('action', 'handle-delete', row as Comment)"
          >
            删除
          </el-button>
        </el-tooltip>
        <el-dropdown
          trigger="click"
          @command="(cmd: string) => emit('action', cmd, row as Comment)"
        >
          <el-button link type="primary">更多</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="reports">
                举报处理
                <el-badge
                  v-if="(row as Comment).reportCount > 0"
                  :value="(row as Comment).reportCount"
                  class="comment-table__badge"
                />
              </el-dropdown-item>
              <el-dropdown-item command="punish">处罚用户</el-dropdown-item>
              <el-dropdown-item command="appeals">申诉复核</el-dropdown-item>
              <el-dropdown-item command="logs" divided>操作记录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>

      <template #empty>
        <el-empty description="没有符合条件的评论">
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
import type { Comment, CommentStatus } from '@/views/comment/types'
import {
  AUDIT_STATUS_META,
  COMMENT_STATUS_META,
  REPORT_FLAG_META,
  handleDenyReason,
} from '@/views/comment/constants'
import { formatDateTime } from '@/utils/format'

/**
 * 评论表格：封装列定义（内容摘要 / 三状态 / 举报 / 敏感词命中）与自定义显示列。
 * 通过 / 隐藏 / 恢复 / 删除按钮按流转规则渲染（见 constants.ts）：
 * 不满足前置状态的按钮禁用并用 tooltip 提示原因。
 * 敏感词命中列用红色标签 + Popover 展示命中词（完整检测明细在详情抽屉）。
 */
defineProps<{
  /** 服务端取数函数（DataTable 约定） */
  fetch: (query: Record<string, unknown>) => Promise<PageResult<unknown>>
  /** 筛选参数（深监听） */
  params: Record<string, unknown>
}>()

const emit = defineEmits<{
  /** 统一行动作：detail / approve / handle-hide / handle-restore / handle-delete / reports / punish / appeals / logs */
  action: [action: string, row: Comment]
  'selection-change': [rows: Comment[]]
}>()

const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)

// ---------- 自定义显示列 ----------
// 必需列始终显示（ID / 内容 / 用户 / 歌曲 / 状态组 / 操作）；可选列由用户勾选
const OPTIONAL_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'likeCount', label: '点赞数' },
  { key: 'createTime', label: '评论时间' },
  { key: 'handler', label: '处理人' },
  { key: 'handleTime', label: '处理时间' },
]

const visibleOptional = ref<string[]>(OPTIONAL_COLUMNS.map((item) => item.key))

const columns = computed<DataTableColumn[]>(() => {
  const optional: DataTableColumn[] = []
  if (visibleOptional.value.includes('likeCount')) {
    optional.push({ prop: 'likeCount', label: '点赞数', width: 86, sortable: true })
  }
  if (visibleOptional.value.includes('createTime')) {
    optional.push({ prop: 'createTime', label: '评论时间', width: 160, sortable: true })
  }
  if (visibleOptional.value.includes('handler')) {
    optional.push({ prop: 'handler', label: '处理人', width: 90, formatter: (row) => (row as Comment).handler ?? '—' })
  }
  if (visibleOptional.value.includes('handleTime')) {
    optional.push({
      prop: 'handleTime',
      label: '处理时间',
      width: 160,
      formatter: (row) => formatDateTime((row as Comment).handleTime),
    })
  }
  return [
    { prop: 'id', label: '评论 ID', width: 90 },
    { prop: 'content', label: '评论内容摘要', minWidth: 200, slot: 'content' },
    { prop: 'userNickname', label: '评论用户', width: 110 },
    { prop: 'songName', label: '关联歌曲', minWidth: 130, showOverflowTooltip: true },
    ...optional,
    { prop: 'commentStatus', label: '评论状态', width: 92, slot: 'commentStatus' },
    { prop: 'auditStatus', label: '审核状态', width: 92, slot: 'auditStatus' },
    { prop: 'reportCount', label: '举报状态', width: 92, slot: 'report' },
    { prop: 'sensitiveHitCount', label: '敏感词命中', width: 100, slot: 'sensitive' },
    { label: '操作', width: 280, fixed: 'right', slot: 'actions' },
  ]
})

// ---------- 流转规则辅助（规则见 constants.ts） ----------

/** 行内按钮的禁用原因（禁用时 tooltip 展示原因；null 表示可用） */
function denyOf(
  row: Comment,
  action: 'approve' | 'hide' | 'restore' | 'delete',
): string | null {
  return handleDenyReason({ commentStatus: row.commentStatus }, action)
}

defineExpose({ refresh: (resetPage?: boolean) => tableRef.value?.refresh(resetPage) })
</script>
<style scoped lang="scss">
.comment-table {
  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__columns {
    display: flex;
    flex-direction: column;
  }

  &__content {
    white-space: normal;
    word-break: break-all;
    color: var(--el-text-color-regular);
  }

  &__reply {
    margin-right: 6px;
  }

  &__hit-hint {
    max-height: 100px;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
  }

  &__hit-note {
    margin-top: 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__muted {
    color: var(--el-text-color-placeholder);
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