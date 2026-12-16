import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { globalStats, type GlobalStats } from '@/api/modules/dashboard'
// 引入持久化插件的类型，使下方 options 中的 persist 选项获得类型支持（插件安装见 main.ts）
import type {} from 'pinia-plugin-persistedstate'

/** 小于该宽度视为移动端（与 styles/variables.scss 的 $breakpoint-mobile 一致） */
export const MOBILE_WIDTH = 768

export type DeviceType = 'desktop' | 'mobile'

/** 界面偏好 + 跨页面共享的全局状态 */
export const useAppStore = defineStore(
  'app',
  () => {
    // ---------- 界面偏好（持久化） ----------
    /** 桌面端侧边栏是否收起 */
    const sidebarCollapsed = ref(false)
    /** 移动端侧边栏（抽屉）是否展开 */
    const mobileSidebarOpen = ref(false)
    const device = ref<DeviceType>('desktop')
    const isDark = ref(false)
    /** Element Plus 组件尺寸 */
    const size = ref<'' | 'large' | 'default' | 'small'>('default')

    // ---------- 全局业务状态 ----------
    /** 数据更新时间 */
    const dataUpdateTime = ref('')
    /** 待处理告警数 */
    const alarmCount = ref(0)

    function toggleSidebar() {
      if (device.value === 'mobile') {
        mobileSidebarOpen.value = !mobileSidebarOpen.value
      } else {
        sidebarCollapsed.value = !sidebarCollapsed.value
      }
    }

    function closeMobileSidebar() {
      mobileSidebarOpen.value = false
    }

    function setDevice(width: number) {
      device.value = width < MOBILE_WIDTH ? 'mobile' : 'desktop'
      if (device.value === 'desktop') {
        mobileSidebarOpen.value = false
      }
    }

    function applyDark() {
      document.documentElement.classList.toggle('dark', isDark.value)
    }

    function toggleDark() {
      isDark.value = !isDark.value
    }

    /** 拉取全局统计（数据更新时间、告警数） */
    async function fetchGlobalStats() {
      const stats: GlobalStats = await globalStats()
      dataUpdateTime.value = stats.dataUpdateTime
      alarmCount.value = stats.alarmCount
    }

    watch(isDark, applyDark, { immediate: true })

    return {
      sidebarCollapsed,
      mobileSidebarOpen,
      device,
      isDark,
      size,
      dataUpdateTime,
      alarmCount,
      toggleSidebar,
      closeMobileSidebar,
      setDevice,
      toggleDark,
      fetchGlobalStats,
    }
  },
  // 界面偏好持久化到 localStorage，业务状态不持久化
  { persist: { pick: ['sidebarCollapsed', 'isDark', 'size'] } },
)
