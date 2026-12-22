<template>
  <div class="app-container system-health">
    <!-- 顶部：标题 + 状态汇总 + 手动刷新 + 更新时间 -->
    <div class="system-health__header">
      <div class="system-health__title-row">
        <span class="system-health__title">系统健康</span>
        <el-tag v-if="store.errorCount > 0" type="danger" size="small" effect="dark">
          {{ store.errorCount }} 项异常
        </el-tag>
        <el-tag v-else-if="store.hasWarn" type="warning" size="small" effect="light">
          存在警告项
        </el-tag>
        <el-tag v-else-if="!store.fetching && store.items.length > 0" type="success" size="small" effect="light">
          全部正常
        </el-tag>
        <span class="system-health__poll-tip">每 30 秒自动刷新</span>
      </div>
      <div class="system-health__meta">
        <span class="system-health__update-time">
          数据更新时间：{{ formatDateTime(store.updatedAt, 'YYYY-MM-DD HH:mm:ss') }}
        </span>
        <el-button :icon="Refresh" :loading="store.fetching" @click="store.fetchHealth()">刷新</el-button>
      </div>
    </div>

    <!-- 健康接口自身故障：保留旧快照并显著提示（监控自身也要兜底） -->
    <el-alert
      v-if="store.fetchError"
      :title="store.fetchError"
      type="warning"
      :closable="false"
      show-icon
      class="system-health__stale-alert"
    />

    <!-- 四类检查项卡片：error 红色边框高亮，warn 橙色左边条 -->
    <el-row :gutter="16">
      <el-col v-for="item in store.items" :key="item.key" :xs="24" :sm="12" :lg="6">
        <el-card
          shadow="never"
          class="system-health__card"
          :class="`system-health__card--${item.status}`"
        >
          <div class="system-health__card-head">
            <span class="system-health__card-label">{{ item.label }}</span>
            <el-tag :type="STATUS_META[item.status].tagType" size="small" disable-transitions>
              {{ STATUS_META[item.status].label }}
            </el-tag>
          </div>
          <div class="system-health__card-detail">{{ item.detail }}</div>
          <div class="system-health__card-time">检查时间：{{ item.checkedAt }}</div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 空状态 / 首次加载骨架 -->
    <el-empty v-if="!store.fetching && store.items.length === 0" description="暂无健康检查数据" />
  </div>
</template>
<script setup lang="ts">
import { onActivated, onDeactivated, onMounted, onUnmounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import type { HealthStatus } from '@/api/modules/system/health'
import { useSystemHealthStore } from '@/stores/modules/systemHealth'
import { formatDateTime } from '@/utils/format'

defineOptions({ name: 'SystemHealth' })

const store = useSystemHealthStore()

/** 状态展示配置：卡片 tag 颜色与文案（error 卡片另有红色边框） */
const STATUS_META: Record<HealthStatus, { label: string; tagType: 'success' | 'warning' | 'danger' }> = {
  ok: { label: '正常', tagType: 'success' },
  warn: { label: '警告', tagType: 'warning' },
  error: { label: '异常', tagType: 'danger' },
}

// ---------- 生命周期：进入页面开启 30s 轮询，离开即停止（keepAlive 兼容） ----------

onMounted(() => store.startHealthPoll())
onUnmounted(() => store.stopHealthPoll())
onActivated(() => store.startHealthPoll())
onDeactivated(() => store.stopHealthPoll())
</script>
<style scoped lang="scss">
.system-health {
  &__header {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
  }

  &__title-row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }

  &__title {
    font-size: 16px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__poll-tip {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__meta {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  &__update-time {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__stale-alert {
    margin-bottom: 16px;
  }

  &__card {
    margin-bottom: 16px;

    // error 红色边框高亮；warn 左侧橙色边条
    &--error {
      border-color: var(--el-color-danger);
    }

    &--warn {
      border-left: 3px solid var(--el-color-warning);
    }
  }

  &__card-head {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
  }

  &__card-label {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__card-detail {
    margin-top: 10px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
  }

  &__card-time {
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
