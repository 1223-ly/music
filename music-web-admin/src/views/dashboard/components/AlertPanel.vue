<template>
  <div class="alert-panel">
    <!-- 错误态：仅本区块显示重试，不影响其他区块 -->
    <el-alert
      v-if="error"
      type="error"
      :title="`异常提醒加载失败：${error}`"
      :closable="false"
    >
      <el-button size="small" :icon="RefreshRight" @click="emit('retry')">重试</el-button>
    </el-alert>

    <el-skeleton v-else-if="loading" :rows="1" animated />

    <!-- 无异常：折叠为一行绿色提示 -->
    <el-alert
      v-else-if="sortedAlerts.length === 0"
      type="success"
      title="当前无异常指标"
      :closable="false"
      show-icon
    />

    <template v-else>
      <div class="alert-panel__list">
        <el-alert
          v-for="alert in sortedAlerts"
          :key="alert.id"
          :type="alertType(alert.level)"
          :closable="false"
          show-icon
        >
          <template #title>
            <div class="alert-panel__item">
              <span class="alert-panel__title">
                <el-tag :type="ALERT_LEVEL_META[alert.level].tagType" size="small" effect="dark">
                  {{ ALERT_LEVEL_META[alert.level].label }}
                </el-tag>
                {{ alert.title }}
              </span>
              <span class="alert-panel__meta">
                触发时间：{{ formatDateTime(alert.triggerTime) }}
                <el-button size="small" text type="primary" @click="emit('handle', alert)">
                  去处理（{{ alert.targetName }}）
                </el-button>
              </span>
            </div>
          </template>
        </el-alert>
      </div>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import type { DashboardAlert } from '@/api/modules/dashboard'
import { formatDateTime } from '@/utils/format'
import { ALERT_LEVEL_META, ALERT_LEVEL_ORDER } from '@/views/dashboard/constants'

/**
 * 异常提醒区：按严重程度排序展示；
 * 无异常时折叠为一行绿色提示，不占空间
 */
const props = defineProps<{
  alerts: DashboardAlert[]
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  retry: []
  /** 去处理：由页面统一执行下钻（目标不存在时兜底提示） */
  handle: [alert: DashboardAlert]
}>()

/** 严重 > 警告 > 提示；同级别按触发时间倒序 */
const sortedAlerts = computed(() =>
  [...props.alerts].sort((a, b) => {
    const diff = ALERT_LEVEL_ORDER[b.level] - ALERT_LEVEL_ORDER[a.level]
    return diff !== 0 ? diff : b.triggerTime.localeCompare(a.triggerTime)
  }),
)

// el-alert 的 type 枚举不含 danger，critical 对应 error；el-tag 用 tagType（含 danger）
function alertType(level: DashboardAlert['level']): 'error' | 'warning' | 'info' {
  return level === 'critical' ? 'error' : level === 'warning' ? 'warning' : 'info'
}
</script>
<style scoped lang="scss">
.alert-panel {
  margin-bottom: 16px;

  &__list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__item {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    width: 100%;
  }

  &__title {
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }

  &__meta {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>