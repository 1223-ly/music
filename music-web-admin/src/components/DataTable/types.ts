export interface DataTableFormatter {
  (row: unknown, column: unknown, cellValue: unknown): string
}

/** DataTable 的列定义（传给 el-table-column 的常用属性 + 自定义插槽标记） */
export interface DataTableColumn {
  /** 字段名。type 列（selection/index）无需 */
  prop?: string
  label: string
  width?: number | string
  minWidth?: number | string
  fixed?: 'left' | 'right' | boolean
  /** true 表示服务端排序（custom）；false/'custom' 原样传给 el-table */
  sortable?: boolean | 'custom'
  align?: 'left' | 'center' | 'right'
  /** 自定义单元格插槽名：页面中 <template #slotName="{ row }"> */
  slot?: string
  /** 默认：内容列开启溢出省略，插槽列关闭 */
  showOverflowTooltip?: boolean
  formatter?: DataTableFormatter
}
