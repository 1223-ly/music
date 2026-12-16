import { HyRequest } from '@/api/business/http'

/**
 * 菜单树（完整，含按钮）
 */
export function retrieve() {
  return HyRequest.requestP({
    url: 'system/menus',
    method: 'GET',
  })
}

/**
 * 新增菜单
 */
export function save(dataArr: any) {
  return HyRequest.requestP({
    url: 'system/menus',
    data: dataArr,
  })
}

/**
 * 修改菜单（dataArr 需包含 id）
 */
export function update(dataArr: any) {
  return HyRequest.requestP({
    url: `system/menus/${dataArr.id}`,
    method: 'PUT',
    data: dataArr,
  })
}

/**
 * 删除菜单
 */
export function remove(id: number) {
  return HyRequest.requestP({
    url: `system/menus/${id}`,
    method: 'DELETE',
  })
}
