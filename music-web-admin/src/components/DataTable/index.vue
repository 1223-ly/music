<template>
  <div class="data-table">
    <div v-if="$slots.toolbar" class="data-table__toolbar">
      <slot name="toolbar" />
    </div>

    <el-table
      ref="tableRef"
      v-loading="loading"
      :data="rows"
      :row-key="rowKey"
      :height="height"
      :row-class-name="rowClassName"
      border
      stripe
      @sort-change="handleSortChange"
      @selection-change="handleSelectionChange"
    >
      <el-table-column v-if="selection" type="selection" width="46" align="center" fixed="left" />

      <el-table-column
        v-for="column in columns"
        :key="column.prop ?? column.label"
        :prop="column.prop"
        :label="column.label"
        :width="column.width"
        :min-width="column.minWidth"
        :fixed="column.fixed"
        :align="column.align ?? 'center'"
        :sortable="column.sortable === true ? 'custom' : column.sortable"
        :show-overflow-tooltip="column.showOverflowTooltip ?? column.slot === undefined"
        :formatter="column.formatter"
      >
        <template v-if="column.slot" #default="scope">
          <slot :name="column.slot" v-bind="scope" />
        </template>
      </el-table-column>

      <!-- 空状态插槽：页面可覆盖默认文案（如"重置筛选"引导）；无 v-if 的命名模板，避免 v-if/v-slot 组合的边界问题 -->
      <template #empty>
        <slot name="empty">
          <el-empty description="暂无数据" :image-size="60" />
        </slot>
      </template>
    </el-table>

    <el-pagination
      v-model:current-page="pageNum"
      v-model:page-size="pageSize"
      class="data-table__pagination"
      :total="total"
      :page-sizes="[...PAGINATION.pageSizes]"
      :layout="PAGINATION.layout"
      background
      @current-change="load()"
      @size-change="
        () => {
          pageNum = 1
          load()
        }
      "
    />
  </div>
</template>
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { DataTableColumn } from './types'
import type { PageResult, SortOrder } from '@/types/api'
import { PAGINATION } from '@/config'

/**
 * DataTable：服务端分页 / 筛选 / 排序的表格封装
 *
 * - 分页、排序请求统一在这里发起，调用方只提供 fetch 函数与筛选参数；
 * - 单元格自定义内容：列声明 slot: 'xxx'，页面里用 <template #xxx="{ row }">；
 * - 刷新：通过模板 ref 调用 refresh()。
 */
const props = withDefaults(
  defineProps<{
    columns: DataTableColumn[]
    /** 服务端取数函数，参数为完整的查询对象 */
    fetch: (query: Record<string, unknown>) => Promise<PageResult<unknown>>
    /** 额外筛选参数（深监听，变化后回到第一页重新加载） */
    params?: Record<string, unknown>
    rowKey?: string
    /** 显示多选列 */
    selection?: boolean
    /** 挂载后是否立即加载 */
    immediate?: boolean
    /** 表格高度（固定高度时表头吸顶） */
    height?: number | string
    /** 行类名（透传 el-table 的 row-class-name，用于行级高亮等场景） */
    rowClassName?: string | ((data: { row: TableRow; rowIndex: number }) => string)
  }>(),
  {
    params: () => ({}),
    rowKey: 'id',
    selection: false,
    immediate: true,
    height: undefined,
    rowClassName: undefined,
  },
)

const emit = defineEmits<{
  /** 多选项变化 */
  selectionChange: [rows: unknown[]]
}>()

type TableRow = Record<PropertyKey, unknown>

const loading = ref(false)
const rows = ref<TableRow[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref<number>(PAGINATION.defaultPageSize)
const sortField = ref<string | undefined>()
const sortOrder = ref<SortOrder | undefined>()
const selectionRows = ref<TableRow[]>([])

const tableRef = ref<{ clearSelection: () => void } | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    const query: Record<string, unknown> = {
      ...props.params,
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    }
    if (sortField.value) {
      query.sortField = sortField.value
      query.sortOrder = sortOrder.value
    }
    const result = await props.fetch(query)
    rows.value = result.list as TableRow[]
    total.value = result.total
  } finally {
    loading.value = false
  }
}

/** 服务端排序：ascending -> ASC，descending -> DESC */
function handleSortChange({ prop, order }: { prop: string | null; order: string | null }) {
  if (!prop || !order) {
    sortField.value = undefined
    sortOrder.value = undefined
  } else {
    sortField.value = prop
    sortOrder.value = order === 'ascending' ? 'ASC' : 'DESC'
  }
  void load()
}

function handleSelectionChange(selected: TableRow[]) {
  selectionRows.value = selected
  emit('selectionChange', selected as unknown[])
}

/** 筛选参数变化：回到第一页重新加载 */
watch(
  () => props.params,
  (next, prev) => {
    // 深度相等则跳过：父组件勾选行等状态变化会重渲染并重建 params 对象字面量，
    // 引用不同但内容相同；若不拦截，重新加载会清空用户刚勾选的多选行
    if (JSON.stringify(next) === JSON.stringify(prev)) return
    pageNum.value = 1
    void load()
  },
  { deep: true },
)

onMounted(() => {
  if (props.immediate) void load()
})

// ---------- 对外暴露 ----------
/** 刷新列表；resetPage 为 true 时回到第一页 */
function refresh(resetPage = false): void {
  if (resetPage) pageNum.value = 1
  void load()
}
function clearSelection(): void {
  tableRef.value?.clearSelection()
}
function getSelection(): unknown[] {
  return selectionRows.value
}

defineExpose({ refresh, clearSelection, getSelection, reload: load })
</script>
<style scoped lang="scss">
.data-table {
  &__toolbar {
    margin-bottom: 12px;
  }

  &__pagination {
    justify-content: flex-end;
    margin-top: 14px;
  }
}
</style>