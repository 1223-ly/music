<template>
  <el-card class="page-card ranking-list">
    <template #header>
      <span>{{ RANKING_TYPE_LABELS[type] }} TOP {{ items.length || 10 }}</span>
    </template>

    <el-alert v-if="error" type="error" :title="`排行数据加载失败：${error}`" :closable="false">
      <el-button size="small" :icon="RefreshRight" @click="emit('retry')">重试</el-button>
    </el-alert>

    <el-empty
      v-else-if="!loading && items.length === 0"
      :description="`该时间段暂无${RANKING_TYPE_LABELS[type]}数据`"
    />

    <el-skeleton v-else-if="loading" :rows="6" animated />

    <ul v-else class="ranking-list__items">
      <li
        v-for="(item, index) in items"
        :key="item.id"
        class="ranking-list__item"
        role="button"
        tabindex="0"
        @click="emit('itemClick', item)"
        @keydown.enter="emit('itemClick', item)"
      >
        <!-- 前三名彩色徽标，其余灰色数字 -->
        <span
          class="ranking-list__rank"
          :class="{ 'ranking-list__rank--top': index < 3 }"
          :style="index < 3 ? { background: RANKING_TOP_COLORS[index] } : undefined"
        >
          {{ index + 1 }}
        </span>
        <span class="ranking-list__name" :title="item.name">{{ item.name }}</span>
        <span class="ranking-list__value">
          {{ formatNumber(item.value) }}
          <em
            class="ranking-list__change"
            :style="{ color: changeStyle(item.changeRatio).color }"
          >
            <el-icon v-if="changeStyle(item.changeRatio).icon === 'up'"><CaretTop /></el-icon>
            <el-icon v-else-if="changeStyle(item.changeRatio).icon === 'down'">
              <CaretBottom />
            </el-icon>
            {{ Math.abs(item.changeRatio * 100).toFixed(1) }}%
          </em>
        </span>
      </li>
    </ul>

    <div class="ranking-list__hint">排序依据：{{ metricLabel }}，与顶部时间范围联动</div>
  </el-card>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { CaretTop, CaretBottom, RefreshRight } from '@element-plus/icons-vue'
import type { RankingItem, RankingMetric } from '@/api/modules/dashboard'
import { formatNumber } from '@/utils/format'
import {
  CHANGE_COLORS,
  CHANGE_EPSILON,
  RANKING_TOP_COLORS,
  RANKING_TYPE_LABELS,
} from '@/views/dashboard/constants'

/**
 * 热门排行单栏：排名 + 名称 + 关键指标值 + 环比变化
 * 三栏并排由页面布局，排序指标（播放量/收藏量）由页面统一切换
 */
const props = defineProps<{
  type: 'song' | 'artist' | 'playlist'
  items: RankingItem[]
  loading: boolean
  error: string
  metric: RankingMetric
}>()

const emit = defineEmits<{
  retry: []
  /** 点击条目下钻到详情页 */
  itemClick: [item: RankingItem]
}>()

const metricLabel = computed(() => (props.metric === 'play' ? '播放量' : '收藏量'))

/** 环比展示：上升红 / 下降绿 / 持平灰（语义与指标卡片一致） */
function changeStyle(ratio: number): { color: string; icon: 'up' | 'down' | 'flat' } {
  if (Math.abs(ratio) < CHANGE_EPSILON) return { color: CHANGE_COLORS.flat, icon: 'flat' }
  return ratio > 0
    ? { color: CHANGE_COLORS.up, icon: 'up' }
    : { color: CHANGE_COLORS.down, icon: 'down' }
}
</script>
<style scoped lang="scss">
.ranking-list {
  &__items {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__item {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 6px 8px;
    border-radius: 6px;
    cursor: pointer;
    transition: background-color 0.2s;

    &:hover,
    &:focus-visible {
      background-color: var(--el-fill-color-light);
      outline: none;
    }
  }

  &__rank {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    font-size: 12px;
    font-weight: 700;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color);
    border-radius: 4px;

    &--top {
      color: #fff;
    }
  }

  &__name {
    flex: 1;
    overflow: hidden;
    font-size: 14px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__value {
    display: inline-flex;
    flex-shrink: 0;
    gap: 4px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-primary);
  }

  &__change {
    display: inline-flex;
    gap: 1px;
    align-items: center;
    font-size: 12px;
    font-style: normal;
  }

  &__hint {
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>