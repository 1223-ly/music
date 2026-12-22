import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getUserInfo, login as loginApi, logout as logoutApi } from '@/api/modules/auth'
import { getToken, removeToken, setToken } from '@/utils/auth'
import { usePermissionStore } from './permission'
import { useTabsStore } from './tabs'
import { DataScope } from '@/constants'
import type { LoginParams, LoginResult, UserProfile, UserInfo } from '@/types/auth'

/**
 * 管理员信息、权限标识、角色、数据范围
 * Token 以 localStorage 为唯一数据源（见 utils/auth.ts），store 中的 token 只是它的镜像
 */
export const useUserStore = defineStore('user', () => {
  const token = ref<string | null>(getToken())
  const userInfo = ref<UserInfo | null>(null)
  const permissions = ref<string[]>([])
  const roles = ref<string[]>([])
  /** 数据范围（多角色取最宽松）：仅用于"部分数据视图"等 UI 提示，数据过滤由后端完成 */
  const dataScope = ref<DataScope>(DataScope.ALL)

  const isLoggedIn = computed(() => !!token.value)
  const isAdmin = computed(() => roles.value.includes('admin'))
  const displayName = computed(
    () => userInfo.value?.nickname || userInfo.value?.username || '未知用户',
  )
  /** 数据范围权限生效标记：非"全部数据"时为 true，统计页据此展示"部分数据视图" */
  const isPartialData = computed(() => dataScope.value !== DataScope.ALL)

  /** 登录并保存 Token */
  async function login(params: LoginParams) {
    const { token: newToken }: LoginResult = await loginApi(params)
    token.value = newToken
    setToken(newToken)
  }

  /** 获取当前登录用户信息、权限标识、角色、数据范围 */
  async function fetchProfile() {
    const profile: UserProfile = await getUserInfo()
    userInfo.value = profile.user
    permissions.value = profile.permissions
    roles.value = profile.roles
    dataScope.value = profile.dataScope as DataScope
  }

  /** 清空本地登录态：用户信息、权限、数据范围、动态路由、页签 */
  function clearLoginState() {
    token.value = null
    userInfo.value = null
    permissions.value = []
    roles.value = []
    dataScope.value = DataScope.ALL
    removeToken()
    usePermissionStore().resetRoutes()
    useTabsStore().reset()
  }

  /** 退出登录：先通知后端使 Token 失效，无论成功与否都清理本地登录态 */
  async function logout() {
    try {
      await logoutApi()
    } finally {
      clearLoginState()
    }
  }

  return {
    token,
    userInfo,
    permissions,
    roles,
    dataScope,
    isLoggedIn,
    isAdmin,
    isPartialData,
    displayName,
    login,
    fetchProfile,
    logout,
    clearLoginState,
  }
})
