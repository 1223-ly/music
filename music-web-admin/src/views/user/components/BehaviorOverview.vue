<template>
  <div v-loading="block.loading.value">
    <!-- 单区块错误隔离：失败只影响本 Tab，可独立重试 -->
    <el-alert
      v-if="block.error.value"
      type="error"
      :title="`行为概览加载失败：${block.error.value}`"
      :closable="false"
    >
      <el-button size="small" :icon="RefreshRight" @click="block.load">重试</el-button>
    </el-alert>

    <template v-else>
      <div class="behavior__toolbar">
        <el-radio-group v-model="days" size="small">
          <el-radio-button v-for="item in BEHAVIOR_DAYS_OPTIONS" :key="item" :value="item">
            近 {{ item }} 天
          </el-radio-button>
        </el-radio-group>
        <span v-if="data" class="behavior__meta">
          <el-tag size="small" effect="plain" type="warning">{{
            FRESHNESS_LABELS[data.freshness] ?? 'T+1'
          }}</el-tag>
          更新时间：{{ formatDateTime(data.updateTime) }}
        </span>
      </div>

      <el-empty
        v-if="!block.loading.value && cards.length === 0"
        description="暂无行为数据"
        :image-size="80"
      />

      <div v-else class="behavior__cards">
        <div
          v-for="card in cards"
          :key="card.key"
          class="behavior__card"
          role="button"
          tabindex="0"
          @click="drill(card.key)"
          @keydown.enter="drill(card.key)"
        >
          <div class="behavior__card-value">{{ formatNumber(card.value) }}</div>
          <div class="behavior__card-footer">
            <span class="behavior__card-label">{{ card.label }}</span>
            <Sparkline
              v-if="card.trend && card.trend.length > 1"
              :values="card.trend"
              :color="card.color"
              :width="90"
              :height="26"
            />
          </div>
        </div>
      </div>

      <div class="behavior__note">统计口径：{{ data?.scopeNote ?? BEHAVIOR_SCOPE_NOTE }}</div>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import { behaviors } from '@/api/modules/user'
import type { BehaviorOverview } from '@/types/user'
import { formatDateTime, formatNumber } from '@/utils/format'
import { useBlock } from '@/composables/useBlock'
import { drillOrNotice } from '@/utils/navigation'
import { BEHAVIOR_DAYS_OPTIONS, BEHAVIOR_DRILL, BEHAVIOR_SCOPE_NOTE } from '@/views/user/constants'
import Sparkline from '@/views/user/components/Sparkline.vue'
import { useRouter } from 'vue-router'

/**
 * 行为概览（详情页 Tab）：数字卡片 + 迷你趋势线，支持 7/30/90 天切换。
 * - 独立加载 / 独立错误处理（useBlock）
 * - 标注更新频率与统计口径
 * - 卡片可下钻到对应明细页（未上线时提示）
 */
const props = defineProps<{
  userId: number
}>()

const router = useRouter()
const days = ref<number>(30)

const block = useBlock<BehaviorOverview | null>(
  () => behaviors({ id: props.userId, days: days.value }),
  null,
)

// 用户切换或时间范围变化时重新加载
watch(
  () => [props.userId, days.value],
  () => void block.load(),
  { immediate: true },
)

const data = computed(() => block.data.value)

interface CardItem {
  key: string
  label: string
  value: number
  trend?: number[]
  color?: string
}

const cards = computed<CardItem[]>(() => {
  const overview = data.value
  if (!overview) return []
  return [
    {
      key: 'playCount',
      label: '播放次数',
      value: overview.playCount,
      trend: overview.trend.map((point) => point.plays),
      color: '#6366f1',
    },
    {
      key: 'favoriteCount',
      label: '收藏数',
      value: overview.favoriteCount,
      trend: overview.trend.map((point) => point.favorites),
      color: '#10b981',
    },
    {
      key: 'commentCount',
      label: '评论数',
      value: overview.commentCount,
      trend: overview.trend.map((point) => point.comments),
      color: '#f59e0b',
    },
    { key: 'reportCount', label: '举报他人', value: overview.reportCount },
    { key: 'reportedCount', label: '被举报', value: overview.reportedCount },
  ]
})

const FRESHNESS_LABELS: Record<string, string> = { realtime: '实时', hourly: '小时级', t1: 'T+1' }

function drill(key: string): void {
  const target = BEHAVIOR_DRILL[key]
  if (!target) return
  drillOrNotice(router, {
    ...target,
    query: { userId: props.userId, days: days.value },
  })
}
</script>
<style scoped lang="scss">
.behavior {
  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  &__meta {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
  }

  &__card {
    padding: 12px 14px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    cursor: pointer;
    transition: border-color 0.2s;

    &:hover,
    &:focus-visible {
      border-color: var(--el-color-primary);
      outline: none;
    }
  }

  &__card-value {
    font-size: 22px;
    font-weight: 700;
    color: var(--el-text-color-primary);
  }

  &__card-footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-top: 6px;
  }

  &__card-label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__note {
    margin-top: 12px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>