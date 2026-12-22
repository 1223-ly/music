/**
 * 数据范围权限（角色维度）
 *
 * 决定某个角色能看到哪些数据：全部 / 本部门及以下 / 本部门 / 仅本人 / 指定范围（自定义部门集合）。
 * 真正的数据过滤由后端在 SQL 层完成，前端只负责在角色管理中选择与展示；
 * 选择「指定范围」时角色需携带 deptIds（可见部门 id 集合）。
 */
export const DataScope = {
  /** 全部数据 */
  ALL: 1,
  /** 本部门及以下部门数据 */
  DEPT_AND_CHILD: 2,
  /** 本部门数据 */
  DEPT: 3,
  /** 仅本人数据 */
  SELF: 4,
  /** 指定范围：自定义部门集合（角色携带 deptIds） */
  CUSTOM: 5,
} as const

export type DataScope = (typeof DataScope)[keyof typeof DataScope]

export const DATA_SCOPE_LABELS: Record<DataScope, string> = {
  [DataScope.ALL]: '全部数据',
  [DataScope.DEPT_AND_CHILD]: '本部门及以下',
  [DataScope.DEPT]: '本部门',
  [DataScope.SELF]: '仅本人',
  [DataScope.CUSTOM]: '指定范围',
}

export const DATA_SCOPE_TAG_TYPES: Record<DataScope, 'primary' | 'success' | 'warning' | 'info'> = {
  [DataScope.ALL]: 'primary',
  [DataScope.DEPT_AND_CHILD]: 'success',
  [DataScope.DEPT]: 'warning',
  [DataScope.SELF]: 'info',
  [DataScope.CUSTOM]: 'success',
}

export const DATA_SCOPE_OPTIONS: ReadonlyArray<{ value: DataScope; label: string }> = (
  Object.keys(DataScope) as Array<keyof typeof DataScope>
).map((key) => ({ value: DataScope[key], label: DATA_SCOPE_LABELS[DataScope[key]] }))
