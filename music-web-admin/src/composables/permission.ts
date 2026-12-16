import { useUserStore } from '@/stores/modules/user'
import { checkPermission, type PermissionMode, type PermissionValue } from '@/utils/permission'

/** 当前登录用户是否拥有指定权限（读取用户 store，供模板 / 指令使用） */
export function hasPermission(required?: PermissionValue, mode: PermissionMode = 'or'): boolean {
  return checkPermission(useUserStore().permissions, required, mode)
}

/** 当前登录用户是否拥有指定角色（任一满足即可） */
export function hasRole(required: PermissionValue): boolean {
  const { roles } = useUserStore()
  const needed = Array.isArray(required) ? required : [required]
  return needed.some((item) => roles.includes(item))
}
