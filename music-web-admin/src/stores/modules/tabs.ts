import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { HOME_PATH, TAB_EXCLUDED } from '@/config'

export interface TabView {
  /** 页签名称，同时是页面组件的 name（KeepAlive 通过它匹配） */
  name: string
  /** 路由路径（不含 query），作为页签的唯一标识 */
  path: string
  /** 完整路径（含 query），用于跳转 */
  fullPath: string
  title: string
  /** 固定页签，不可关闭 */
  affix: boolean
  /** 是否缓存页面 */
  keepAlive: boolean
}

/** 判断某路由是否需要显示为页签 */
export function isTabRoute(route: RouteLocationNormalizedLoaded): boolean {
  const { name } = route
  return !!name && !TAB_EXCLUDED.includes(String(name))
}

export const useTabsStore = defineStore('tabs', () => {
  const views = ref<TabView[]>([])
  /** 需要 KeepAlive 缓存的页面组件 name 列表 */
  const cachedViews = ref<string[]>([])

  const count = computed(() => views.value.length)

  /** 仅开启 keepAlive 的页签会被缓存 */
  function syncCache() {
    cachedViews.value = views.value.filter((view) => view.keepAlive).map((view) => view.name)
  }

  /** 进入页面时记录页签；首页固定显示 */
  function addView(route: RouteLocationNormalizedLoaded) {
    if (!isTabRoute(route)) return
    const view: TabView = {
      name: String(route.name),
      path: route.path,
      fullPath: route.fullPath,
      title: route.meta.title || String(route.name),
      affix: route.path === HOME_PATH,
      keepAlive: route.meta.keepAlive === true,
    }
    const index = views.value.findIndex((item) => item.path === view.path)
    if (index === -1) {
      views.value.push(view)
    } else {
      // 同一路径不同 query 时更新 fullPath / 标题
      views.value[index] = view
    }
    syncCache()
  }

  /** 关闭页签；返回建议激活的相邻页签（优先右侧，其次左侧），关闭当前页签时使用 */
  function removeView(view: TabView): TabView | undefined {
    const index = views.value.findIndex((item) => item.path === view.path)
    if (index === -1) return undefined
    views.value.splice(index, 1)
    syncCache()
    return views.value[index] ?? views.value[index - 1]
  }

  /** 关闭其他页签（保留固定页签） */
  function closeOthers(view: TabView) {
    views.value = views.value.filter((item) => item.affix || item.path === view.path)
    syncCache()
  }

  /** 关闭所有页签（保留固定页签） */
  function closeAll() {
    views.value = views.value.filter((item) => item.affix)
    syncCache()
  }

  /** 移除某个页签的缓存（刷新页签时使用） */
  function removeCache(view: TabView) {
    cachedViews.value = cachedViews.value.filter((name) => name !== view.name)
  }

  /** 清空全部页签（退出登录时调用） */
  function reset() {
    views.value = []
    cachedViews.value = []
  }

  return {
    views,
    cachedViews,
    count,
    addView,
    removeView,
    closeOthers,
    closeAll,
    removeCache,
    reset,
  }
})
