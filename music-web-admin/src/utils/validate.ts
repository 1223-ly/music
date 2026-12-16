/** 是否为外部链接 */
export function isExternal(path?: string): boolean {
  return /^(https?:|mailto:|tel:)/.test(path ?? '')
}

export function isEmail(value: string): boolean {
  return /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(value)
}

/** 中国大陆手机号 */
export function isMobile(value: string): boolean {
  return /^1[3-9]\d{9}$/.test(value)
}

/** 用户名：字母开头，3~20 位字母/数字/下划线 */
export function isValidUsername(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(value)
}

/** 权限标识：如 system:user:add */
export function isValidPermission(value: string): boolean {
  return /^[a-zA-Z][\w-]*(:[\w-]+)+$/.test(value)
}
