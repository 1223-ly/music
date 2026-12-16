<template>
  <el-card class="page-card content-overview">
    <template #header>
      <div class="content-overview__header">
        <span>内容概况</span>
        <span v-if="data" class="content-overview__meta">
          <el-tag v-if="data.delayed" type="warning" size="small">数据延迟</el-tag>
          <el-tag type="warning" size="small" effect="plain">T+1</el-tag>
        </span>
      </div>
    </template>

    <el-alert v-if="error" type="error" :title="`内容概况加载失败：${error}`" :closable="false">
      <el-button size="small" :icon="RefreshRight" @click="emit('retry')">重试</el-button>
    </el-alert>

    <el-empty v-else-if="empty" description="暂无内容数据">
      <el-button type="primary" @click="emit('drill', 'song')">去音乐管理查看</el-button>
    </el-empty>

    <template v-else>
      <BaseChart :option="overviewOption" :height="240" :loading="loading" />

      <!-- 状态分布明细 + 下钻入口：图表负责趋势感知，数字列表保证可追溯 -->
      <div class="content-overview__list">
        <div
          v-for="category in categories"
          :key="category.type"
          class="content-overview__item"
          role="button"
          tabindex="0"
          @click="emit('drill', category.type)"
          @keydown.enter="emit('drill', category.type)"
        >
          <div class="content-overview__item-head">
            <span class="content-overview__item-title">
              {{ CONTENT_TYPE_META[category.type]?.label ?? category.type }}
              <span class="content-overview__total">{{ formatNumber(category.total) }}</span>
            </span>
            <!-- 待审核积压标红，点击直达审核队列（带状态筛选下钻） -->
            <el-tag
              v-if="pendingCount(category) > 0"
              :type="isBacklog(category) ? 'danger' : 'warning'"
              size="small"
              class="content-overview__pending"
              @click.stop="emit('drill', category.type, 'pending')"
            >
              待审核 {{ pendingCount(category) }}
              <template v-if="isBacklog(category)">
                （{{ (category.oldestPendingHours ?? 0) > PENDING_STALE_HOURS ? `最久停留 ${category.oldestPendingHours}h` : '积压超阈值' }}）
              </template>
            </el-tag>
          </div>
          <div class="content-overview__statuses">
            <span
              v-for="item in category.statuses"
              :key="item.status"
              class="content-overview__status"
              @click.stop="emit('drill', category.type, item.status)"
            >
              <i
                class="content-overview__dot"
                :style="{ background: CONTENT_STATUS_META[item.status].color }"
              />
              {{ CONTENT_STATUS_META[item.status].label }} {{ formatNumber(item.count) }}
            </span>
          </div>
        </div>
      </div>
    </template>
  </el-card>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import type { ECOption } from '@/plugins/echarts'
import type { ContentCategoryOverview, ContentOverviewData, ContentStatus } from '@/api/modules/dashboard'
import { formatNumber } from '@/utils/format'
import {
  CONTENT_STATUS_META,
  CONTENT_TYPE_META,
  PENDING_BACKLOG_THRESHOLD,
  PENDING_STALE_HOURS,
} from '@/views/dashboard/constants'

/**
 * 内容概况：歌曲 / 歌手 / 专辑 / 歌单四类内容的数量与状态分布
 *
 * - 堆叠条形图展示状态分布，颜色全站统一（见 CONTENT_STATUS_META）
 * - 待审核积压超过阈值（条数或停留时长）时标红，点击进入对应审核队列
 * - 每类内容块可下钻到对应管理列表并按状态筛选
 */
const props = defineProps<{
  data: ContentOverviewData | null
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  retry: []
  /** 下钻到该类型的管理列表（可带状态筛选） */
  drill: [type: string, status?: ContentStatus]
}>()

const categories = computed(() => props.data?.categories ?? [])

/** 堆叠条形图：Y 轴为内容类型，X 轴为数量，系列为状态 */
const overviewOption = computed<ECOption>(() => {
  // 从下到上排列：第一类内容显示在最上方
  const reversed = [...categories.value].reverse()
  return {
    tooltip: { trigger: 'axis', axisType: 'y' },
    legend: { bottom: 0 },
    grid: { left: 48, right: 32, top: 24, bottom: 40 },
    xAxis: { type: 'value' },
    yAxis: {
      type: 'category',
      data: reversed.map((item) => CONTENT_TYPE_META[item.type]?.label ?? item.type),
    },
    series: (Object.keys(CONTENT_STATUS_META) as ContentStatus[]).map((status) => ({
      name: CONTENT_STATUS_META[status].label,
      type: 'bar',
      stack: 'total',
      barMaxWidth: 18,
      itemStyle: { color: CONTENT_STATUS_META[status].color },
      emphasis: { focus: 'series' },
      data: reversed.map(
        (category) => category.statuses.find((item) => item.status === status)?.count ?? 0,
      ),
    })),
  }
})

const empty = computed(() => !props.loading && !props.error && categories.value.length === 0)

/** 待审核积压是否需要标红（数量超阈值 或 最久停留超 24 小时） */
function isBacklog(category: ContentCategoryOverview): boolean {
  const pending = category.statuses.find((item) => item.status === 'pending')?.count ?? 0
  return pending > PENDING_BACKLOG_THRESHOLD || (category.oldestPendingHours ?? 0) > PENDING_STALE_HOURS
}

function pendingCount(category: ContentCategoryOverview): number {
  return category.statuses.find((item) => item.status === 'pending')?.count ?? 0
}
</script>
<style scoped lang="scss">
.content-overview {
  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__meta {
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }

  &__list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
    margin-top: 12px;
  }

  &__item {
    padding: 8px 10px;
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

  &__item-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__item-title {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__total {
    margin-left: 4px;
    font-size: 16px;
    font-weight: 700;
    color: var(--el-text-color-primary);
  }

  &__statuses {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-top: 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__status {
    display: inline-flex;
    gap: 4px;
    align-items: center;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  &__dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
}
</style>