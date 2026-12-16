<template>
  <section class="app-main">
    <router-view v-slot="{ Component }">
      <transition name="fade-transform" mode="out-in">
        <keep-alive :include="cachedViews">
          <component :is="Component" :key="componentKey" />
        </keep-alive>
      </transition>
    </router-view>
  </section>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useTabsStore } from '@/stores/modules/tabs'

const route = useRoute()
const tabsStore = useTabsStore()

/** KeepAlive 缓存的组件 name 列表（页面组件 name 与路由 name 一致时生效） */
const cachedViews = computed(() => tabsStore.cachedViews)

/**
 * 同一页面不同 query 复用组件实例（不重新挂载）；
 * 刷新走 /redirect 重建，key 用 route.path 即可
 */
const componentKey = computed(() => route.path)
</script>