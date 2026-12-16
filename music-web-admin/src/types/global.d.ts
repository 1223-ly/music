import type { Directive } from 'vue'
import type { PermissionValue } from '@/utils/permission'
declare module 'vue' {
  export interface GlobalDirectives {
    /** v-permission：当前用户无对应权限时移除元素 */
    vPermission: Directive<HTMLElement, PermissionValue>
  }
}

declare module 'vue-router' {
  export interface RouteMeta {
    /** 菜单标题（面包屑、页签、document.title） */
    title?: string
    /** 菜单图标（@element-plus/icons-vue 组件名，见 src/config/icons.ts） */
    icon?: string
    /** 是否在侧边栏隐藏 */
    hidden?: boolean
    /** 是否缓存页面，需保证页面组件 name 与路由 name 一致 */
    keepAlive?: boolean
    /** 隐藏页面在侧边栏中高亮的菜单路径 */
    activeMenu?: string
    /** 访问所需权限标识，任一满足即可 */
    permissions?: string[]
  }
}
