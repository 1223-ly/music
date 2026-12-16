<template>
  <el-card class="page-card">
    <template #header>
      <div class="trend-chart__header">
        <span>
          用户 / 播放趋势
          <!-- 粒度随时间范围联动，标题注明 -->
          <el-tag v-if="data" size="small" effect="plain" class="ml-8">
            按{{ GRANULARITY_LABELS[data.granularity] }}展示
          </el-tag>
        </span>
        <!-- 区块级更新时间与 T+1 延迟提示 -->
        <span v-if="data" class="trend-chart__meta">
          <el-tag v-if="data.delayed" type="warning" size="small">数据延迟</el-tag>
          更新时间：{{ data.updateTime }}
        </span>
      </div>
    </template>

    <el-alert v-if="error" type="error" :title="`趋势数据加载失败：${error}`" :closable="false">
      <el-button size="small" :icon="RefreshRight" @click="emit('retry')">重试</el-button>
    </el-alert>

    <el-empty v-else-if="empty" description="该时间段暂无数据" />

    <template v-else>
      <BaseChart :option="trendOption" :height="340" :loading="loading" />
      <!-- 口径说明：保证"每个数字都能回答统计口径" -->
      <div v-if="data" class="trend-chart__note">
        <el-icon><InfoFilled /></el-icon>
        口径说明：{{ data.scopeNote }}
      </div>
    </template>
  </el-card>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { RefreshRight, InfoFilled } from '@element-plus/icons-vue'
import type { ECOption } from '@/plugins/echarts'
import type { TrendData } from '@/api/modules/dashboard'
import { formatNumber } from '@/utils/format'
import { GRANULARITY_LABELS } from '@/views/dashboard/constants'

/**
 * 趋势主图：新增用户 / 活跃用户 / 播放量 三指标折线图
 *
 * - 双 Y 轴：用户数（左轴）与播放量（右轴）量级差异大，图例中标注所属轴
 * - 粒度联动：今日→小时 / ≤30 天→日 / >30 天→周，标题注明当前粒度（粒度由后端返回）
 * - 空数据 / 加载 / 错误三种状态独立处理
 */
const props = defineProps<{
  data: TrendData | null
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  retry: []
}>()

const points = computed(() => props.data?.points ?? [])

/** 图表 option：数据与粒度变化时由 BaseChart 深监听整体替换 */
const trendOption = computed<ECOption>(() => ({
  tooltip: {
    trigger: 'axis',
    // 千分位格式化；口径提示以文本形式常驻图表下方，避免 tooltip 过长
    valueFormatter: (value) => formatNumber(Number(value)),
  },
  legend: {
    data: ['播放量（右轴）', '新增用户（左轴）', '活跃用户（左轴）'],
  },
  grid: { left: 56, right: 64, top: 40, bottom: 32 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: points.value.map((item) => item.label),
  },
  yAxis: [
    { type: 'value', name: '用户数', axisLine: { show: true }, splitLine: { show: false } },
    { type: 'value', name: '播放量', axisLine: { show: true }, splitLine: { show: false } },
  ],
  series: [
    {
      name: '播放量（右轴）',
      type: 'line',
      smooth: true,
      yAxisIndex: 1,
      emphasis: { focus: 'series' },
      data: points.value.map((item) => item.playCount),
    },
    {
      name: '新增用户（左轴）',
      type: 'line',
      smooth: true,
      yAxisIndex: 0,
      emphasis: { focus: 'series' },
      data: points.value.map((item) => item.newUsers),
    },
    {
      name: '活跃用户（左轴）',
      type: 'line',
      smooth: true,
      yAxisIndex: 0,
      emphasis: { focus: 'series' },
      data: points.value.map((item) => item.activeUsers),
    },
  ],
}))

const empty = computed(() => !props.loading && !props.error && points.value.length === 0)
</script>
<style scoped lang="scss">
.trend-chart {
  &__header {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
  }

  &__meta {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    font-size: 13px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__note {
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.ml-8 {
  margin-left: 8px;
}
</style>