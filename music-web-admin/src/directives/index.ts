import type { App, Directive } from 'vue'
import { hasPermission } from '@/composables/permission'
import type { PermissionValue } from '@/utils/permission'

/**
 * v-permission：按钮级权限控制
 *
 * 用法：
 *   <el-button v-permission="'system:user:add'">新增</el-button>
 *   <el-button v-permission="['system:user:edit', 'system:user:remove']">操作</el-button>
 *   <el-button v-permission.has="'system:user:edit'">编辑</el-button>  ← 多值时必须全部满足
 *
 * 无权限时直接移除元素（简单可靠）；需要"禁用而非隐藏"的场景请在页面内用 hasPermission() 控制。
 */
export const permission: Directive<HTMLElement, PermissionValue> = {
  mounted(el, binding) {
    const mode = binding.modifiers.has ? 'and' : 'or'
    if (!hasPermission(binding.value, mode)) {
      el.parentNode?.removeChild(el)
    }
  },
}

export function setupDirectives(app: App): void {
  app.directive('permission', permission)
}
