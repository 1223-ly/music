import { HyRequest } from '@/api/business/http'

/**
 * 分页查询用户列表（支持用户名/状态/注册时间范围筛选）
 */
export function retrieve(dataArr: any) {
  return HyRequest.requestP({
    url: 'system/users',
    method: 'GET',
    data: dataArr,
  })
}

/**
 * 查询用户详情
 */
export function detail(id: number) {
  return HyRequest.requestP({
    url: `system/users/${id}`,
    method: 'GET',
  })
}

/**
 * 新增用户
 */
export function save(dataArr: any) {
  return HyRequest.requestP({
    url: 'system/users',
    data: dataArr,
  })
}

/**
 * 修改用户（dataArr 需包含 id）
 */
export function update(dataArr: any) {
  return HyRequest.requestP({
    url: `system/users/${dataArr.id}`,
    method: 'PUT',
    data: dataArr,
  })
}

/**
 * 批量删除用户（ids 为用户 ID 数组）
 */
export function remove(ids: number[]) {
  return HyRequest.requestP({
    url: 'system/users',
    method: 'DELETE',
    data: { ids: ids.join(',') },
  })
}

/**
 * 启用 / 禁用用户（dataArr: { id, status }）
 */
export function updateStatus(dataArr: any) {
  return HyRequest.requestP({
    url: `system/users/${dataArr.id}/status`,
    method: 'PUT',
    data: { status: dataArr.status },
  })
}

/**
 * 部门树（用户归属部门选择）
 */
export function getDeptTree() {
  return HyRequest.requestP({
    url: 'system/depts/tree',
    method: 'GET',
  })
}
