import type { RouteMeta, RouteRecordRaw } from 'vue-router'
import type { SysMenu } from '@/types/system'

const Layout = () => import('@/layouts/index.vue')

/**
 * 视图组件映射
 * key 为相对 src/views 的路径（即菜单的 component 字段），如 system/user/index
 */
const VIEWS_DIR = '/views/'
const viewComponentMap = new Map<string, RouteRecordRaw['component']>()
for (const [path, loader] of Object.entries(import.meta.glob('../views/**/*.vue'))) {
  const start = path.lastIndexOf(VIEWS_DIR) + VIEWS_DIR.length
  viewComponentMap.set(path.slice(start, -'.vue'.length), loader)
}

/** 根据菜单的 component 字段查找视图组件，找不到时返回 undefined 并打印警告 */
export function resolveViewComponent(component?: string): RouteRecordRaw['component'] | undefined {
  if (!component) return undefined
  const key = component.replace(/\.vue$/, '').replace(/^\/+/, '')
  const loader = viewComponentMap.get(key)
  if (!loader) {
    console.warn(`[router] 未找到视图组件 src/views/${key}.vue，请确认文件是否存在`)
  }
  return loader
}

function joinPath(parent: string, child: string): string {
  if (!child) return parent
  if (child.startsWith('/')) return child
  if (!parent) return `/${child}`
  return `${parent.replace(/\/$/, '')}/${child}`
}

function isRouteMenu(menu: SysMenu): boolean {
  // 按钮只用于分配权限，不参与路由
  return menu.type !== 'button'
}

function buildMeta(menu: SysMenu, isLeaf: boolean): RouteMeta {
  const meta: RouteMeta = {
    title: menu.title,
    icon: menu.icon,
    hidden: menu.visible === false,
  }
  if (isLeaf) {
    meta.keepAlive = menu.keepAlive
    meta.activeMenu = menu.activeMenu
  }
  return meta
}

/** 单个页面（叶子菜单）转为路由记录 */
function buildLeaf(menu: SysMenu, fullPath: string): RouteRecordRaw | null {
  const component = resolveViewComponent(menu.component)
  if (!component) return null
  return {
    path: fullPath,
    name: menu.name || undefined,
    component,
    meta: buildMeta(menu, true),
  }
}

/** 递归收集菜单下的所有页面，统一打平为 Layout 的直接子路由，便于缓存与过渡动画 */
function collectLeaves(menu: SysMenu, parentPath: string): RouteRecordRaw[] {
  const currentPath = joinPath(parentPath, menu.path ?? '')
  const children = (menu.children ?? []).filter(isRouteMenu)
  if (children.length === 0) {
    const leaf = buildLeaf(menu, currentPath)
    return leaf ? [leaf] : []
  }
  // 目录自身配置了组件（带子页面的页面）时也注册为可访问页面
  const own = menu.component ? buildLeaf(menu, currentPath) : null
  const nested = children.flatMap((child) => collectLeaves(child, currentPath))
  return own ? [own, ...nested] : nested
}

/**
 * 后端菜单树 -> 动态路由
 *
 * 每个顶层菜单对应一条 Layout 路由，其下所有页面打平为 children：
 *   { path: '/system', component: Layout, children: [{ path: '/system/user', ... }] }
 * 顶层菜单本身是页面时（如数据总览），子路由 path 留空以继承父级路径。
 */
export function transformMenusToRoutes(menus: SysMenu[]): RouteRecordRaw[] {
  const routes: RouteRecordRaw[] = []
  for (const menu of menus.filter(isRouteMenu)) {
    const topPath = joinPath('', menu.path ?? menu.name)
    const children = (menu.children ?? []).filter(isRouteMenu)

    let childRoutes: RouteRecordRaw[]
    if (children.length === 0) {
      const leaf = buildLeaf(menu, '')
      childRoutes = leaf ? [leaf] : []
    } else {
      childRoutes = children.flatMap((child) => collectLeaves(child, topPath))
    }

    // 没有任何可访问页面的菜单（组件缺失等）不生成路由，避免出现空白目录
    if (childRoutes.length === 0) continue

    routes.push({
      path: topPath,
      // 顶层页面的路由名称留给子路由使用，避免重名
      name: children.length === 0 ? undefined : menu.name || undefined,
      component: Layout,
      // 访问目录路径时跳转到第一个页面
      redirect: childRoutes[0]?.path || undefined,
      meta: buildMeta(menu, false),
      children: childRoutes,
    })
  }
  return routes
}
