import { HyRequest } from '@/api/business/http'

/**
 * 登录，返回 Token
 */
export function login(dataArr: any) {
  return HyRequest.requestP({
    url: 'auth/login',
    data: dataArr,
  })
}

/**
 * 退出登录，通知后端使 Token 失效
 */
export function logout() {
  return HyRequest.requestP({
    url: 'auth/logout',
    silent: true,
  })
}

/**
 * 当前登录用户信息、权限标识、角色
 */
export function getUserInfo() {
  return HyRequest.requestP({
    url: 'auth/user-info',
    method: 'GET',
  })
}

/**
 * 当前用户有权访问的菜单树（后端已按权限过滤）
 */
export function getMenus() {
  return HyRequest.requestP({
    url: 'auth/menus',
    method: 'GET',
  })
}

/**
 * 修改密码
 */
export function changePassword(dataArr: any) {
  return HyRequest.requestP({
    url: 'auth/password',
    data: dataArr,
  })
}
