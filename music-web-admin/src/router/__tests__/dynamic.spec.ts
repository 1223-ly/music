import { describe, expect, it } from 'vitest'
import { resolveViewComponent, transformMenusToRoutes } from '../dynamic'
import type { SysMenu } from '@/types/system'

const sampleMenus: SysMenu[] = [
  {
    id: 100,
    parentId: 0,
    name: 'Dashboard',
    path: '/',
    component: 'dashboard/index',
    title: '数据总览',
    icon: 'Odometer',
    sort: 1,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 200,
    parentId: 0,
    name: 'System',
    path: '/system',
    title: '系统管理',
    icon: 'Setting',
    sort: 2,
    type: 'directory',
    visible: true,
    keepAlive: false,
    children: [
      {
        id: 210,
        parentId: 200,
        name: 'SystemUser',
        path: 'user',
        component: 'system/user/index',
        title: '用户管理',
        icon: 'User',
        sort: 1,
        type: 'menu',
        visible: true,
        keepAlive: true,
      },
      {
        id: 211,
        parentId: 210,
        name: 'SystemUserAdd',
        title: '新增用户',
        sort: 1,
        type: 'button',
        permission: 'system:user:add',
        visible: true,
        keepAlive: false,
      },
      {
        id: 220,
        parentId: 200,
        name: 'HiddenPage',
        path: 'hidden',
        component: 'error/404',
        title: '隐藏页',
        sort: 2,
        type: 'menu',
        visible: false,
        keepAlive: false,
      },
    ],
  },
]

describe('transformMenusToRoutes', () => {
  it('顶层页面生成为 Layout 的空 path 子路由', () => {
    const routes = transformMenusToRoutes(sampleMenus)
    const dashboard = routes.find((route) => route.path === '/')
    expect(dashboard).toBeDefined()
    expect(dashboard?.children).toHaveLength(1)
    expect(dashboard?.children?.[0]?.name).toBe('Dashboard')
    expect(dashboard?.children?.[0]?.meta?.keepAlive).toBe(true)
  })

  it('目录下所有页面打平为 Layout 的直接子路由，按钮与隐藏项被剔除', () => {
    const routes = transformMenusToRoutes(sampleMenus)
    const system = routes.find((route) => route.path === '/system')
    expect(system?.redirect).toBe('/system/user')
    expect(system?.children?.map((child) => child.path)).toEqual(['/system/user', '/system/hidden'])
    // 按钮不生成路由
    expect(system?.children?.some((child) => child.name === 'SystemUserAdd')).toBe(false)
  })

  it('隐藏菜单 meta.hidden 为 true', () => {
    const routes = transformMenusToRoutes(sampleMenus)
    const system = routes.find((route) => route.path === '/system')
    expect(system?.children?.find((child) => child.name === 'HiddenPage')?.meta?.hidden).toBe(true)
  })

  it('组件不存在时该菜单被跳过且不抛错', () => {
    const menus = [{ ...sampleMenus[0]!, component: 'not/exist' }]
    expect(transformMenusToRoutes(menus)).toHaveLength(0)
  })

  it('resolveViewComponent 支持 .vue 后缀与开头斜杠', () => {
    expect(resolveViewComponent('dashboard/index')).toBeDefined()
    expect(resolveViewComponent('/dashboard/index.vue')).toBeDefined()
    expect(resolveViewComponent('no/such/view')).toBeUndefined()
  })
})
