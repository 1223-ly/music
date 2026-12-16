<template>
  <div class="sidebar-logo" :class="{ 'sidebar-logo--collapsed': isCollapse }">
    <router-link to="/">
      <img src="@/assets/logo.svg" alt="logo" class="sidebar-logo__img" />
      <h1 v-if="!isCollapse" class="sidebar-logo__title">MusicSmart</h1>
    </router-link>
  </div>

  <el-scrollbar class="sidebar-scrollbar">
    <el-menu
      class="app-sidebar-menu"
      :collapse="isCollapse"
      :collapse-transition="false"
      :default-active="activeMenu"
      router
    >
      <sidebar-item v-for="menu in visibleMenus" :key="menu.id" :menu="menu" base-path="" />
    </el-menu>
  </el-scrollbar>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '@/stores/modules/app'
import { usePermissionStore } from '@/stores/modules/permission'
import SidebarItem from './SidebarItem.vue'
import type { SysMenu } from '@/types/system'

const appStore = useAppStore()
const route = useRoute()
const permissionStore = usePermissionStore()

/** 桌面端支持收起；移动端固定展开（以抽屉形式显示） */
const isCollapse = computed(() => appStore.device === 'desktop' && appStore.sidebarCollapsed)

/** 侧边栏数据来自后端菜单（已按权限过滤），只过滤掉显式隐藏的项 */
const visibleMenus = computed<SysMenu[]>(() =>
  permissionStore.menus.filter((menu) => menu.visible !== false),
)

/** 隐藏页面高亮其所属菜单（meta.activeMenu），否则高亮当前路径 */
const activeMenu = computed(() => (route.meta.activeMenu as string) || route.path)
</script>
<style scoped lang="scss">
.sidebar-logo {
  display: flex;
  align-items: center;
  height: var(--navbar-height);
  padding: 0 14px;
  background: var(--sidebar-logo-bg);
  overflow: hidden;
  white-space: nowrap;

  a {
    display: flex;
    align-items: center;
    width: 100%;
  }

  &__img {
    width: 28px;
    height: 28px;
    flex-shrink: 0;
  }

  &__title {
    margin: 0 0 0 10px;
    font-size: 16px;
    font-weight: 600;
    color: var(--sidebar-active-text);
  }

  &--collapsed {
    padding: 0;

    a {
      justify-content: center;
    }
  }
}

.sidebar-scrollbar {
  height: calc(100% - var(--navbar-height));
}
</style>