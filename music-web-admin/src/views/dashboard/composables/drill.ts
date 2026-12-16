import type { Router } from 'vue-router'
import type { DrillTarget } from '@/views/dashboard/constants'

/**
 * 下钻跳转：目标路由存在时正常跳转（携带 query 筛选条件）；
 * 目标模块尚未上线时兜底提示，避免用户落到 404 页。
 *
 * 判断方式：router.resolve 命中兜底路由 CatchAll 说明动态路由中没有该页面
 * （本项目路由由后端菜单动态生成，音乐管理 / 数据分析等模块暂未注册）。
 *
 * @param extraQuery 追加的筛选条件（与 target.query 合并，后者可被覆盖）
 */
export function drillTo(
  router: Router,
  target: DrillTarget,
  extraQuery?: Record<string, string>,
): void {
  const query = { ...target.query, ...extraQuery }
  const resolved = router.resolve({ path: target.path, query })
  if (resolved.name === 'CatchAll') {
    ElMessage.info(`「${target.moduleName}」模块尚未上线，敬请期待`)
    return
  }
  void router.push({ path: target.path, query })
}
