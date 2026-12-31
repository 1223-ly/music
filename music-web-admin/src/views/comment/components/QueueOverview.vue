<template>
  <div class="queue-overview" v-loading="loading">
    <div
      v-for="meta in QUEUE_META"
      :key="meta.key"
      class="queue-overview__card"
      :class="{
        'queue-overview__card--active': active === meta.key,
        'queue-overview__card--pending': meta.key === 'pending',
        'queue-overview__card--rejected': meta.key === 'rejected',
        'queue-overview__card--handled': meta.key === 'handled',
      }"
      role="button"
      :title="`${meta.description}（点击${active === meta.key ? '取消' : '进入'}该队列）`"
      @click="emit('select', meta.key)"
    >
      <div class="queue-overview__label">
        {{ meta.label }}
        <el-tag v-if="active === meta.key" size="small" effect="plain" round>当前队列</el-tag>
      </div>
      <div class="queue-overview__count">{{ formatNumber(counts[meta.key]) }}</div>
      <div class="queue-overview__desc">{{ meta.description }}</div>
    </div>
  </div>
</template>
<script setup lang="ts">
import type { AuditStatus } from '@/views/comment/types'
import { QUEUE_META } from '@/views/comment/constants'
import { formatNumber } from '@/utils/format'

/**
 * 审核队列概览：待处理 / 已通过 / 已驳回 / 已处理四张数量卡片。
 * 点击切换队列视图 —— 切换会重置其他筛选条件（明确交互，见 index.vue 的
 * onQueueSelect），避免队列过滤与已有筛选叠加产生歧义。
 */
defineProps<{
  /** 各队列数量（由页面入口从 /comment/queue-stats 加载） */
  counts: Record<AuditStatus, number>
  /** 当前激活的队列（null = 未选择队列，展示全部评论） */
  active: AuditStatus | null
  loading?: boolean
}>()

const emit = defineEmits<{
  /** 点击卡片：携带队列 key；再次点击已激活卡片可取消（回到全部视图） */
  select: [queue: AuditStatus]
}>()
</script>
<style scoped lang="scss">
.queue-overview {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;

  &__card {
    padding: 14px 16px;
    cursor: pointer;
    background: var(--el-fill-color-light);
    border: 1px solid transparent;
    border-radius: 8px;
    transition: all 0.2s;

    &:hover {
      background: var(--el-fill-color);
    }

    &--active {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }

    // 队列语义色：待处理突出（审核工作台的第一入口），驳回 / 已处理弱化
    &--pending .queue-overview__count {
      color: var(--el-color-warning);
    }

    &--rejected .queue-overview__count {
      color: var(--el-color-danger);
    }

    &--handled .queue-overview__count {
      color: var(--el-text-color-secondary);
    }
  }

  &__label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  &__count {
    margin-top: 4px;
    font-size: 24px;
    font-weight: 700;
    color: var(--el-color-success);
  }

  &__desc {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
