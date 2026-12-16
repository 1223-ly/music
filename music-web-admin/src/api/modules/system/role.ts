import { HyRequest } from '@/api/business/http'

/**
 * 角色列表
 */
export function retrieve() {
  return HyRequest.requestP({
    url: 'system/roles',
    method: 'GET',
  })
}

/**
 * 查询角色详情
 */
export function detail(id: number) {
  return HyRequest.requestP({
    url: `system/roles/${id}`,
    method: 'GET',
  })
}

/**
 * 新增角色
 */
export function save(dataArr: any) {
  return HyRequest.requestP({
    url: 'system/roles',
    data: dataArr,
  })
}

/**
 * 修改角色（dataArr 需包含 id）
 */
export function update(dataArr: any) {
  return HyRequest.requestP({
    url: `system/roles/${dataArr.id}`,
    method: 'PUT',
    data: dataArr,
  })
}

/**
 * 批量删除角色（ids 为角色 ID 数组）
 */
export function remove(ids: number[]) {
  return HyRequest.requestP({
    url: 'system/roles',
    method: 'DELETE',
    data: { ids: ids.join(',') },
  })
}

/**
 * 角色可分配的权限树（菜单 + 按钮）
 */
export function getMenuTree() {
  return HyRequest.requestP({
    url: 'system/menus',
    method: 'GET',
  })
}
