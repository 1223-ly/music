import type { Router } from 'vue-router'

export interface NavigationTarget {
  moduleName: string
  path: string
  query?: Record<string, string | number | undefined>
}

/**
 * 下钻跳转：目标路由存在时正常跳转（携带 query 筛选条件）；
 * 目标模块尚未上线时兜底提示，避免用户落到 404 页。
 * （router.resolve 命中兜底路由 CatchAll 说明动态路由中没有该页面）
 */
export function drillOrNotice(router: Router, target: NavigationTarget): void {
  const query = Object.fromEntries(
    Object.entries(target.query ?? {}).map(([key, value]) => [
      key,
      value === undefined ? '' : String(value),
    ]),
  )
  const resolved = router.resolve({ path: target.path, query })
  if (resolved.name === 'CatchAll') {
    ElMessage.info(`「${target.moduleName}」模块尚未上线，敬请期待`)
    return
  }
  void router.push({ path: target.path, query })
}
