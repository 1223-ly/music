import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { RouteRecordRaw } from 'vue-router'
import { getMenus } from '@/api/modules/auth'
import router from '@/router'
import { transformMenusToRoutes } from '@/router/dynamic'
import type { SysMenu } from '@/types/system'

/** 菜单与动态路由 */
export const usePermissionStore = defineStore('permission', () => {
  /** 后端返回的菜单树（已按权限过滤），用于渲染侧边栏 */
  const menus = ref<SysMenu[]>([])
  /** 由菜单映射出的动态路由 */
  const routes = ref<RouteRecordRaw[]>([])
  /** 动态路由是否已注册（刷新页面后重置为 false，由路由守卫重新生成） */
  const isRoutesGenerated = ref(false)

  let removeRoutes: Array<() => void> = []

  /** 拉取当前用户的菜单，转换为路由并注册到路由器 */
  async function generateRoutes(): Promise<void> {
    const data: SysMenu[] = await getMenus()
    menus.value = data
    routes.value = transformMenusToRoutes(data)
    removeRoutes = routes.value.map((route) => router.addRoute(route))
    isRoutesGenerated.value = true
  }

  /** 移除动态路由并清空菜单（退出登录 / 切换账号时调用） */
  function resetRoutes(): void {
    removeRoutes.forEach((remove) => remove())
    removeRoutes = []
    menus.value = []
    routes.value = []
    isRoutesGenerated.value = false
  }

  return { menus, routes, isRoutesGenerated, generateRoutes, resetRoutes }
})
