<template>
  <div class="tags-view">
    <el-scrollbar>
      <div class="tags-view__inner">
        <span
          v-for="view in tabsStore.views"
          :key="view.path"
          class="tag"
          :class="{ 'tag--active': isActive(view), 'tag--affix': view.affix }"
          @click="handleClick(view)"
          @contextmenu.prevent="openContextMenu($event, view)"
        >
          <span class="tag__dot" />
          <span class="tag__title">{{ view.title }}</span>
          <el-icon v-if="!view.affix" class="tag__close" @click.stop="closeView(view)">
            <Close />
          </el-icon>
        </span>
      </div>
    </el-scrollbar>

    <teleport to="body">
      <ul
        v-if="contextMenu.visible"
        class="tags-context-menu"
        :style="{ left: `${contextMenu.left}px`, top: `${contextMenu.top}px` }"
      >
        <li @click="handleContextMenuAction('refresh')">刷新页面</li>
        <li
          v-if="contextMenu.view && !contextMenu.view.affix"
          @click="handleContextMenuAction('close')"
        >
          关闭页签
        </li>
        <li @click="handleContextMenuAction('closeOthers')">关闭其他</li>
        <li @click="handleContextMenuAction('closeAll')">关闭全部</li>
      </ul>
    </teleport>
  </div>
</template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Close } from '@element-plus/icons-vue'
import { useTabsStore, type TabView } from '@/stores/modules/tabs'

const route = useRoute()
const router = useRouter()
const tabsStore = useTabsStore()

const isActive = (view: TabView) => view.path === route.path

interface ContextMenuState {
  visible: boolean
  left: number
  top: number
  view: TabView | null
}

const contextMenu = reactive<ContextMenuState>({ visible: false, left: 0, top: 0, view: null })

/** 右键页签：弹出快捷操作菜单 */
function openContextMenu(event: MouseEvent, view: TabView) {
  const menuWidth = 120
  contextMenu.visible = true
  contextMenu.left = Math.min(event.clientX, window.innerWidth - menuWidth - 8)
  contextMenu.top = event.clientY
  contextMenu.view = view
}

function closeContextMenu() {
  contextMenu.visible = false
  contextMenu.view = null
}

function handleClick(view: TabView) {
  if (isActive(view)) return
  void router.push(view.fullPath)
}

/** 刷新：去掉缓存后经 redirect 页重建当前组件 */
function refreshView(view: TabView) {
  tabsStore.removeCache(view)
  // query 保留在 URL 上，由 redirect 页带回
  void router.replace(`/redirect${view.fullPath}`)
}

async function closeView(view: TabView) {
  if (view.affix) return
  const next = tabsStore.removeView(view)
  // 关闭的是当前页签时跳到相邻页签
  if (isActive(view)) {
    await router.push(next?.fullPath ?? '/')
  }
}

function closeOthers(view: TabView) {
  tabsStore.closeOthers(view)
  if (!isActive(view)) void router.push(view.fullPath)
}

function closeAll() {
  tabsStore.closeAll()
  // 固定页签（首页）保留，回到首页
  void router.push('/')
}

function handleContextMenuAction(action: 'refresh' | 'close' | 'closeOthers' | 'closeAll') {
  const view = contextMenu.view
  closeContextMenu()
  if (!view) return
  if (action === 'refresh') refreshView(view)
  if (action === 'close') void closeView(view)
  if (action === 'closeOthers') closeOthers(view)
  if (action === 'closeAll') closeAll()
}

onMounted(() => {
  document.addEventListener('click', closeContextMenu)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', closeContextMenu)
})
</script>
<style scoped lang="scss">
.tags-view {
  height: var(--tagsview-height);
  background: var(--app-bg-card);
  border-top: 1px solid var(--app-border-color);
  box-shadow: 0 1px 3px rgb(0 21 41 / 6%);

  &__inner {
    display: flex;
    align-items: center;
    gap: 6px;
    height: calc(var(--tagsview-height) - 1px);
    padding: 0 12px;
  }
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border: 1px solid var(--app-border-color);
  border-radius: 3px;
  font-size: 12px;
  color: var(--app-text-regular);
  background: var(--app-bg-page);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: transparent;
    flex-shrink: 0;
  }

  &:hover {
    color: var(--app-primary-color);
    border-color: var(--el-color-primary-light-5);
  }

  &--active {
    color: var(--app-primary-color);
    border-color: var(--el-color-primary-light-5);
    background: var(--el-color-primary-light-9);

    .tag__dot {
      background: var(--app-primary-color);
    }
  }

  &__close {
    font-size: 12px;
    border-radius: 50%;
    transition:
      background-color 0.15s,
      color 0.15s;

    &:hover {
      background: rgb(0 0 0 / 15%);
      color: #fff;
    }
  }
}
</style>
<style lang="scss">
.tags-context-menu {
  position: fixed;
  z-index: 3000;
  margin: 0;
  padding: 4px 0;
  list-style: none;
  background: var(--app-bg-card);
  border: 1px solid var(--app-border-color);
  border-radius: 4px;
  box-shadow: var(--el-box-shadow-light);
  font-size: 12px;

  li {
    padding: 7px 16px;
    cursor: pointer;
    color: var(--app-text-regular);

    &:hover {
      background: var(--app-bg-hover);
      color: var(--app-primary-color);
    }
  }
}
</style>