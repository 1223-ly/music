import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { useTabsStore, type TabView } from '../tabs'
import { HOME_PATH } from '@/config'

/** 供 addView 使用的最小路由对象 */
function makeRoute(
  name: string,
  path: string,
  title: string,
  keepAlive = false,
): RouteLocationNormalizedLoaded {
  return {
    name,
    path,
    fullPath: path,
    meta: { title, keepAlive },
  } as unknown as RouteLocationNormalizedLoaded
}

/** 供 removeView / closeOthers / closeAll 使用的页签对象 */
function makeView(path: string, title = path): TabView {
  return {
    name: title,
    path,
    fullPath: path,
    title,
    affix: path === HOME_PATH,
    keepAlive: false,
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('tabs store', () => {
  it('addView 记录页签，重复添加按 path 去重', () => {
    const store = useTabsStore()
    store.addView(makeRoute('SystemUser', '/system/user', '用户管理'))
    store.addView(makeRoute('SystemUser', '/system/user', '用户管理'))
    expect(store.views).toHaveLength(1)
    expect(store.cachedViews).toEqual([]) // 未开启 keepAlive
  })

  it('开启 keepAlive 的页签进入缓存列表', () => {
    const store = useTabsStore()
    store.addView(makeRoute('Dashboard', HOME_PATH, '数据总览', true))
    expect(store.cachedViews).toEqual(['Dashboard'])
  })

  it('首页为固定页签', () => {
    const store = useTabsStore()
    store.addView(makeRoute('Dashboard', HOME_PATH, '数据总览'))
    expect(store.views[0]?.affix).toBe(true)
  })

  it('removeView 返回相邻页签（优先右侧）', () => {
    const store = useTabsStore()
    store.addView(makeRoute('A', '/a', 'A'))
    store.addView(makeRoute('B', '/b', 'B'))
    store.addView(makeRoute('C', '/c', 'C'))
    const next = store.removeView(makeView('/b'))
    expect(next?.path).toBe('/c')
    const last = store.removeView(makeView('/c'))
    expect(last?.path).toBe('/a')
  })

  it('closeOthers 保留固定页签与指定页签', () => {
    const store = useTabsStore()
    store.addView(makeRoute('Dashboard', HOME_PATH, '数据总览'))
    store.addView(makeRoute('A', '/a', 'A'))
    store.addView(makeRoute('B', '/b', 'B'))
    store.closeOthers(makeView('/a'))
    expect(store.views.map((view) => view.path)).toEqual([HOME_PATH, '/a'])
  })

  it('closeAll 只保留固定页签', () => {
    const store = useTabsStore()
    store.addView(makeRoute('Dashboard', HOME_PATH, '数据总览', true))
    store.addView(makeRoute('A', '/a', 'A'))
    store.closeAll()
    expect(store.views.map((view) => view.path)).toEqual([HOME_PATH])
    expect(store.cachedViews).toEqual(['Dashboard'])
  })

  it('reset 清空全部（退出登录时）', () => {
    const store = useTabsStore()
    store.addView(makeRoute('A', '/a', 'A'))
    store.reset()
    expect(store.views).toHaveLength(0)
    expect(store.cachedViews).toHaveLength(0)
  })
})
