export type PermissionValue = string | string[]
export type PermissionMode = 'or' | 'and'

/** 超级管理员持有的通配权限标识 */
export const SUPER_PERMISSIONS = ['*', '*:*:*']

/**
 * 纯函数版权限判断，便于单元测试或在拿到权限列表的场景下使用
 * @param granted 当前用户拥有的权限标识
 * @param required 需要的权限标识，数组表示一组权限
 * @param mode or：任一满足即可（默认）；and：必须全部满足
 */
export function checkPermission(
  granted: string[],
  required?: PermissionValue,
  mode: PermissionMode = 'or',
): boolean {
  if (!required || (Array.isArray(required) && required.length === 0)) {
    // 未声明权限要求，视为不限制
    return true
  }
  if (granted.some((item) => SUPER_PERMISSIONS.includes(item))) {
    return true
  }
  const needed = Array.isArray(required) ? required : [required]
  return mode === 'and'
    ? needed.every((item) => granted.includes(item))
    : needed.some((item) => granted.includes(item))
}
