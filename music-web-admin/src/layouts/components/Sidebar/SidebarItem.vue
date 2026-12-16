<template>
  <!-- 外部链接 -->
  <a
    v-if="isExternalLink"
    class="sidebar-external-link"
    :href="menu.path"
    target="_blank"
    rel="noopener noreferrer"
  >
    <el-icon v-if="menu.icon"><component :is="resolveIcon(menu.icon)" /></el-icon>
    <span>{{ menu.title }}</span>
  </a>

  <!-- 单个子级提升显示 -->
  <template v-else-if="promotedChild">
    <el-menu-item :index="resolvePath(fullPath, promotedChild.path)">
      <el-icon v-if="promotedChild.icon || menu.icon">
        <component :is="resolveIcon(promotedChild.icon || menu.icon)" />
      </el-icon>
      <template #title>{{ promotedChild.title }}</template>
    </el-menu-item>
  </template>

  <!-- 目录 -->
  <el-sub-menu v-else-if="visibleChildren.length > 0" :index="fullPath">
    <template #title>
      <el-icon v-if="menu.icon"><component :is="resolveIcon(menu.icon)" /></el-icon>
      <span>{{ menu.title }}</span>
    </template>
    <sidebar-item
      v-for="child in visibleChildren"
      :key="child.id"
      :menu="child"
      :base-path="fullPath"
    />
  </el-sub-menu>

  <!-- 叶子页面 -->
  <el-menu-item v-else :index="fullPath">
    <el-icon v-if="menu.icon"><component :is="resolveIcon(menu.icon)" /></el-icon>
    <template #title>{{ menu.title }}</template>
  </el-menu-item>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { resolveIcon } from '@/config/icons'
import { isExternal } from '@/utils/validate'
import type { SysMenu } from '@/types/system'

const props = defineProps<{
  menu: SysMenu
  /** 父级菜单的完整路径，如 /system */
  basePath: string
}>()

/** 拼接父子路径；子路径是绝对路径或外部链接时直接使用 */
function resolvePath(basePath: string, path?: string): string {
  if (!path) return basePath
  if (isExternal(path) || path.startsWith('/')) return path
  return basePath ? `${basePath.replace(/\/$/, '')}/${path}` : `/${path}`
}

const fullPath = computed(() => resolvePath(props.basePath, props.menu.path))
const isExternalLink = computed(() => isExternal(props.menu.path))

/** 参与渲染的子项：按钮不显示，显式隐藏的不显示 */
const visibleChildren = computed<SysMenu[]>(() =>
  (props.menu.children ?? []).filter((child) => child.type !== 'button' && child.visible !== false),
)

/**
 * 只有一个可见子级、自身不是页面的目录：
 * 直接把子级提升到当前层级显示，减少一层无意义的展开
 */
const promotedChild = computed<SysMenu | null>(() => {
  if (props.menu.component || visibleChildren.value.length !== 1) return null
  const child = visibleChildren.value[0]
  if (!child) return null
  if (resolvePath(fullPath.value, child.path) !== child.path && isExternal(child.path)) return null
  return child
})
</script>
<style scoped lang="scss">
.sidebar-external-link {
  display: flex;
  align-items: center;
  height: 48px;
  line-height: 48px;
  padding: 0 20px;
  color: var(--sidebar-text);
  cursor: pointer;

  &:hover {
    background-color: var(--sidebar-hover-bg);
    color: var(--sidebar-active-text);
  }

  .el-icon {
    margin-right: 8px;
    font-size: 18px;
  }
}
</style>