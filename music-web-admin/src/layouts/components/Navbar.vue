<template>
  <div class="navbar">
    <Hamburger class="navbar__hamburger" />

    <el-breadcrumb separator="/" class="navbar__breadcrumb">
      <el-breadcrumb-item v-for="item in breadcrumbs" :key="item.title" :to="item.path">
        {{ item.title }}
      </el-breadcrumb-item>
    </el-breadcrumb>

    <div class="navbar__right">
      <el-badge :value="alarmBadge" :hidden="!alarmBadge" class="navbar__alarm">
        <el-tooltip content="待处理告警" placement="bottom">
          <el-icon class="navbar__action" @click="handleAlarmClick"><Bell /></el-icon>
        </el-tooltip>
      </el-badge>

      <el-tooltip
        :content="appStore.isDark ? '切换到亮色模式' : '切换到暗黑模式'"
        placement="bottom"
      >
        <el-icon class="navbar__action" @click="appStore.toggleDark()">
          <Moon v-if="!appStore.isDark" />
          <Sunny v-else />
        </el-icon>
      </el-tooltip>

      <el-dropdown trigger="click" @command="handleUserCommand">
        <div class="navbar__user">
          <el-avatar :size="30" :src="avatarUrl || undefined">
            <el-icon><UserFilled /></el-icon>
          </el-avatar>
          <span class="navbar__username">{{ userStore.displayName }}</span>
          <el-icon class="navbar__caret"><ArrowDown /></el-icon>
        </div>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="profile">个人中心</el-dropdown-item>
            <el-dropdown-item divided command="logout">
              <el-icon><SwitchButton /></el-icon>
              退出登录
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { Moon, Sunny, Bell, SwitchButton, UserFilled, ArrowDown } from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/modules/app'
import { useUserStore } from '@/stores/modules/user'
import Hamburger from '@/components/Hamburger/index.vue'

const appStore = useAppStore()
const userStore = useUserStore()
const route = useRoute()
const router = useRouter()

interface BreadcrumbItem {
  title: string
  path?: string
}

/** 面包屑：来自 route.matched，去掉无标题的 Layout 层，去重相邻同名 */
const breadcrumbs = computed<BreadcrumbItem[]>(() => {
  const items: BreadcrumbItem[] = []
  route.matched.forEach((record) => {
    const title = record.meta.title as string | undefined
    if (!title) return
    if (items.length > 0 && items[items.length - 1]?.title === title) return
    items.push({ title, path: record.path })
  })
  return items
})

const alarmBadge = computed(() =>
  appStore.alarmCount > 99 ? '99+' : appStore.alarmCount > 0 ? String(appStore.alarmCount) : '',
)

function handleAlarmClick() {
  // 告警明细归属数据分析模块，这里先跳转数据总览
  void router.push('/')
}

async function handleUserCommand(command: string): Promise<void> {
  if (command === 'profile') {
    void router.push('/profile')
    return
  }
  if (command === 'logout') {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '退出',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await userStore.logout()
    void router.push({ name: 'Login' })
  }
}

const avatarUrl = computed(() => userStore.userInfo?.avatar || '')
</script>
<style scoped lang="scss">
.navbar {
  display: flex;
  align-items: center;
  height: var(--navbar-height);
  padding: 0 16px;
  box-shadow: 0 1px 4px rgb(0 21 41 / 8%);

  &__hamburger {
    margin-right: 12px;
  }

  &__breadcrumb {
    flex: 1;
    min-width: 0;
  }

  &__right {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  &__alarm {
    display: flex;
    align-items: center;
  }

  &__action {
    font-size: 18px;
    color: var(--app-text-regular);
    cursor: pointer;
    transition: color 0.2s;

    &:hover {
      color: var(--app-primary-color);
    }
  }

  &__user {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    outline: none;
  }

  &__username {
    color: var(--app-text-primary);
  }

  &__caret {
    font-size: 12px;
    color: var(--app-text-secondary);
  }
}
</style>