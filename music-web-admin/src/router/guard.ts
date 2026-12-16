import NProgress from 'nprogress'
import type { Router } from 'vue-router'
import { APP_TITLE, HOME_PATH, WHITE_LIST } from '@/config'
import { useTabsStore } from '@/stores/modules/tabs'
import { useUserStore } from '@/stores/modules/user'
import { usePermissionStore } from '@/stores/modules/permission'
import { checkPermission } from '@/utils/permission'

/**
 * 全局路由守卫
 *
 * 流程：
 * 1. 白名单路由（登录页、错误页）直接放行；
 * 2. 未登录 -> 重定向到登录页（携带回跳地址）；
 * 3. 已登录但动态路由未生成 -> 拉取用户信息与菜单，注册动态路由后重放当前导航；
 * 4. 已注册 -> 校验路由 meta.permissions，无权限跳 403；
 * 5. 记录页签、设置页面标题。
 */
export function setupRouterGuard(router: Router): void {
  router.beforeEach(async (to) => {
    NProgress.start()

    const userStore = useUserStore()
    const permissionStore = usePermissionStore()
    const isWhiteListed = !!to.name && WHITE_LIST.includes(String(to.name))

    // 未登录：只允许访问白名单
    if (!userStore.isLoggedIn) {
      if (isWhiteListed) return true
      return {
        name: 'Login',
        query: to.fullPath && to.fullPath !== HOME_PATH ? { redirect: to.fullPath } : {},
      }
    }

    // 已登录访问登录页 -> 回首页
    if (to.name === 'Login') {
      return { path: HOME_PATH, replace: true }
    }

    // 动态路由尚未注册（首次进入 / 刷新页面）
    if (!permissionStore.isRoutesGenerated) {
      try {
        await userStore.fetchProfile()
        await permissionStore.generateRoutes()
        // 重新进入目标路由，让新注册的路由参与匹配
        return { path: to.fullPath, replace: true, query: to.query, hash: to.hash }
      } catch {
        // 用户信息或菜单获取失败：清空登录态，回到登录页
        userStore.clearLoginState()
        return { name: 'Login', query: { redirect: to.fullPath } }
      }
    }

    // 路由级权限校验：声明了 meta.permissions 且用户不满足时跳 403
    if (to.meta.permissions && !checkPermission(userStore.permissions, to.meta.permissions)) {
      return { name: 'Forbidden', replace: true }
    }

    return true
  })

  router.afterEach((to) => {
    // 记录页签
    useTabsStore().addView(to)
    // 页面标题：页面名 - 应用名
    document.title = to.meta.title ? `${to.meta.title} - ${APP_TITLE}` : APP_TITLE
    NProgress.done()
  })

  router.onError(() => {
    NProgress.done()
  })
}
