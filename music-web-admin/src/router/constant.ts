import type { RouteRecordRaw } from 'vue-router'

const Layout = () => import('@/layouts/index.vue')

/** 静态路由：无需权限，应用启动时就注册 */
export const constantRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录', hidden: true },
  },
  {
    // 页签"刷新"使用：先跳到这里，再重定向回原页面，以销毁并重建页面组件
    path: '/redirect',
    component: Layout,
    meta: { hidden: true },
    children: [
      {
        path: '/redirect/:path(.*)',
        name: 'Redirect',
        component: () => import('@/views/redirect/index.vue'),
        meta: { hidden: true },
      },
    ],
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/error/403.vue'),
    meta: { title: '403', hidden: true },
  },
  {
    path: '/404',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '404', hidden: true },
  },
  {
    // 兜底：动态路由的优先级高于它，未匹配的路径都会落到 404 页面
    // 注意：这里不能用 redirect，否则会在全局守卫之前把未登录用户直接送到 404，
    // 导致"未登录访问任意路径 -> 登录页"与"登录后注册动态路由"的逻辑失效
    path: '/:pathMatch(.*)*',
    name: 'CatchAll',
    component: () => import('@/views/error/404.vue'),
    meta: { hidden: true },
  },
]
