<template>
  <div class="hamburger" @click="appStore.toggleSidebar()">
    <el-icon :size="20">
      <component :is="icon" />
    </el-icon>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { Expand, Fold } from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/modules/app'

const appStore = useAppStore()

// 移动端点击展开抽屉、桌面端切换收起，展开态统一显示收起箭头
const icon = computed(() =>
  appStore.device === 'mobile'
    ? appStore.mobileSidebarOpen
      ? Fold
      : Expand
    : appStore.sidebarCollapsed
      ? Expand
      : Fold,
)
</script>
<style scoped lang="scss">
.hamburger {
  display: flex;
  align-items: center;
  padding: 0 8px;
  height: 100%;
  cursor: pointer;
  color: var(--app-text-regular);
  transition: color 0.2s;

  &:hover {
    color: var(--app-primary-color);
  }
}
</style>