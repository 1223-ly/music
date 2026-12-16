import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

import App from './App.vue'
import router from './router'
import { setupRouterGuard } from './router/guard'
import { setupDirectives } from './directives'
import { appEmitter } from '@/utils/emitter'
import { useUserStore } from '@/stores/modules/user'
import { getToken } from '@/utils/auth'
import routerRaw from '@/router'
import './assets/styles/index.scss'

const app = createApp(App)

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

app.use(pinia)
app.use(router)
setupDirectives(app)
setupRouterGuard(router)

// 登录态失效（Token 过期 / 被踢下线）：清理本地状态并跳转登录页
appEmitter.on('unauthorized', () => {
  const userStore = useUserStore()
  userStore.clearLoginState()
  const current = routerRaw.currentRoute.value
  void routerRaw.push({
    name: 'Login',
    query: current.fullPath ? { redirect: current.fullPath } : {},
  })
})

// 已有 Token（刷新页面）时预热用户信息，让守卫的第一屏更快；失败时由守卫兜底处理
if (getToken()) {
  void useUserStore()
    .fetchProfile()
    .catch(() => undefined)
}

app.mount('#app')
