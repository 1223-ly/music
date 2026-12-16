/** 后端统一响应结构。字段名不同时，修改 src/api/request.ts 的响应拦截器即可 */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T
}

export type SortOrder = 'ASC' | 'DESC'

/** 分页查询参数：各业务的查询对象在此基础上扩展 */
export interface PageQuery {
  pageNum: number
  pageSize: number
  /** 服务端排序字段 */
  sortField?: string
  sortOrder?: SortOrder
}

/** 分页响应数据 */
export interface PageResult<T> {
  list: T[]
  total: number
}
