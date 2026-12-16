<template>
  <div :class="wrapperClass">
    <div class="app-sidebar">
      <Sidebar />
    </div>

    <!-- 移动端侧边栏遮罩 -->
    <div
      v-show="appStore.device === 'mobile' && appStore.mobileSidebarOpen"
      class="app-sidebar-mask"
      @click="appStore.closeMobileSidebar()"
    />

    <div class="app-fixed-header">
      <Navbar />
      <TagsView />
    </div>

    <div class="app-main-container">
      <AppMain />
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useAppStore } from '@/stores/modules/app'
import Sidebar from './components/Sidebar/index.vue'
import Navbar from './components/Navbar.vue'
import TagsView from './components/TagsView.vue'
import AppMain from './components/AppMain.vue'

const appStore = useAppStore()

const wrapperClass = computed(() => ({
  'app-wrapper': true,
  'app-wrapper--collapsed': appStore.device === 'desktop' && appStore.sidebarCollapsed,
  'app-wrapper--mobile': appStore.device === 'mobile',
  'app-wrapper--mobile-opened': appStore.device === 'mobile' && appStore.mobileSidebarOpen,
}))

/** 窗口宽度变化时同步设备类型，并在进入桌面端时收起移动端抽屉 */
function handleResize() {
  appStore.setDevice(document.body.clientWidth)
}

onMounted(() => {
  handleResize()
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>
<style scoped lang="scss">
.app-fixed-header {
  background: var(--app-bg-card);
}
</style>