import { HyRequest } from '@/api/business/http'
import type { SysMenu, SysRole, SysRoleForm } from '@/types/system'

/**
 * 角色列表（含 menuIds / deptIds，供编辑回显）
 */
export function retrieve() {
  return HyRequest.requestP<SysRole[]>({
    url: 'system/roles',
    method: 'GET',
  })
}

/**
 * 查询角色详情
 */
export function detail(id: number) {
  return HyRequest.requestP<SysRole>({
    url: `system/roles/${id}`,
    method: 'GET',
  })
}

/**
 * 新增角色（后端校验 system:role:add + 编码唯一，写操作日志）
 */
export function save(dataArr: SysRoleForm) {
  return HyRequest.requestP({
    url: 'system/roles',
    data: dataArr,
  })
}

/**
 * 修改角色（dataArr 需包含 id；后端校验 system:role:edit，写操作日志）
 */
export function update(dataArr: SysRoleForm) {
  return HyRequest.requestP({
    url: `system/roles/${dataArr.id}`,
    method: 'PUT',
    data: dataArr,
  })
}

/**
 * 启用/禁用角色（内置 admin 角色后端拒绝禁用；写操作日志）
 */
export function updateStatus(id: number, status: number) {
  return HyRequest.requestP({
    url: `system/roles/${id}/status`,
    method: 'PUT',
    data: { status },
  })
}

/**
 * 批量删除角色（ids 为角色 ID 数组；内置角色后端跳过；写操作日志）
 */
export function remove(ids: number[]) {
  return HyRequest.requestP({
    url: 'system/roles',
    method: 'DELETE',
    data: { ids: ids.join(',') },
  })
}

/**
 * 角色可分配的权限树（菜单 + 按钮；按钮节点携带 permission 编码，即接口权限）
 */
export function getMenuTree() {
  return HyRequest.requestP<SysMenu[]>({
    url: 'system/menus',
    method: 'GET',
  })
}
