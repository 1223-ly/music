<template>
  <div class="stats-panel" v-loading="loading">
    <!-- 筛选行：统计天数 + 推荐位 + 刷新 / 导出 -->
    <div class="stats-panel__toolbar">
      <el-radio-group v-model="days" size="small">
        <el-radio-button :value="7">近 7 天</el-radio-button>
        <el-radio-button :value="30">近 30 天</el-radio-button>
        <el-radio-button :value="90">近 90 天</el-radio-button>
      </el-radio-group>
      <el-select v-model="position" placeholder="全部推荐位" clearable style="width: 150px">
        <el-option v-for="item in FEATURE_POSITIONS" :key="item" :label="item" :value="item" />
      </el-select>
      <div class="stats-panel__actions">
        <el-button size="small" :icon="Refresh" @click="load">刷新</el-button>
        <el-button v-if="canExport" size="small" :icon="Download" :loading="exporting" @click="handleExport">
          导出
        </el-button>
      </div>
    </div>

    <!-- 错误态：区块内展示重试，避免整页失败 -->
    <el-alert
      v-if="loadError"
      type="error"
      :title="loadError"
      show-icon
      :closable="false"
      class="stats-panel__alert"
    >
      <el-button size="small" type="primary" @click="load">重试</el-button>
    </el-alert>

    <template v-if="stats">
      <!-- 漏斗指标卡片 -->
      <div class="stats-panel__metrics">
        <div v-for="card in metricCards" :key="card.key" class="stats-panel__metric">
          <div class="stats-panel__metric-label">{{ card.label }}</div>
          <div class="stats-panel__metric-value">{{ card.value }}</div>
        </div>
      </div>

      <!-- 趋势图 -->
      <div class="stats-panel__chart-title">趋势图</div>
      <BaseChart :option="trendOption" :height="300" />

      <!-- 推荐位对比：按推荐位过滤时隐藏 -->
      <template v-if="position === '' && (stats.positionBreakdown?.length ?? 0) > 0">
        <div class="stats-panel__chart-title">推荐位效果对比</div>
        <BaseChart :option="breakdownOption" :height="300" />
      </template>

      <!-- 统计口径说明：保证"每个数字都能回答口径" -->
      <div class="stats-panel__scope">
        {{ stats.scopeNote }}；数据更新时间 {{ stats.updateTime }}
      </div>
    </template>
    <el-empty v-else-if="!loadError && !loading" description="暂无统计数据" :image-size="60" />
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Download, Refresh } from '@element-plus/icons-vue'
import BaseChart from '@/components/BaseChart/index.vue'
import type { ECOption } from '@/plugins/echarts'
import { exportStats, getPlaylistStats } from '@/api/playlist'
import type { PlaylistStats } from '@/views/playlist/types'
import { FEATURE_POSITIONS } from '@/views/playlist/constants'
import { hasPermission } from '@/composables/permission'
import { errorText } from '@/views/playlist/utils'
import { formatNumber, formatPercent } from '@/utils/format'

/**
 * 运营效果统计：曝光 → 点击 → 播放 → 收藏漏斗指标 + 趋势折线图 + 推荐位对比柱状图。
 * 支持统计天数与推荐位筛选；导出需要 playlist:export 权限（前端隐藏不等于权限安全，
 * 后端同样校验）。既用于详情抽屉"运营数据"Tab，也可独立嵌入页面。
 */
const props = defineProps<{
  playlistId: number
}>()

const canExport = hasPermission('playlist:export')

// ---------- 筛选与数据 ----------

const days = ref<7 | 30 | 90>(7)
const position = ref('')

const loading = ref(false)
/** 区块加载失败标记（silent 接口报错由本区块展示，支持重试） */
const loadError = ref('')
const stats = ref<PlaylistStats | null>(null)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    stats.value = (await getPlaylistStats({
      id: props.playlistId,
      days: days.value,
      position: position.value,
    })) as PlaylistStats
  } catch (err) {
    loadError.value = errorText(err)
    stats.value = null
  } finally {
    loading.value = false
  }
}

// 歌单切换或筛选变化时重新加载
watch(
  () => [props.playlistId, days.value, position.value],
  () => void load(),
)
onMounted(() => void load())

// ---------- 指标卡片 ----------

const metricCards = computed(() => {
  const data = stats.value
  return [
    { key: 'expose', label: '曝光量', value: formatNumber(data?.exposeCount) },
    { key: 'click', label: '点击量', value: formatNumber(data?.clickCount) },
    { key: 'play', label: '播放量', value: formatNumber(data?.playCount) },
    { key: 'collect', label: '收藏量', value: formatNumber(data?.collectCount) },
    { key: 'ctr', label: '点击率', value: formatPercent(data?.ctr, 1) },
    { key: 'playRate', label: '播放转化', value: formatPercent(data?.playRate, 1) },
  ]
})

// ---------- 趋势折线图 ----------

const trendOption = computed<ECOption>(() => {
  const data = stats.value
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: 48, right: 24, top: 32, bottom: 48 },
    xAxis: {
      type: 'category',
      data: data?.trend.map((point) => point.date.slice(5)) ?? [],
      axisLabel: { fontSize: 11 },
    },
    yAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    series: [
      {
        name: '曝光',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: data?.trend.map((point) => point.expose) ?? [],
      },
      {
        name: '点击',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: data?.trend.map((point) => point.click) ?? [],
      },
      {
        name: '播放',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: data?.trend.map((point) => point.play) ?? [],
      },
      {
        name: '收藏',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: data?.trend.map((point) => point.collect) ?? [],
      },
    ],
  }
})

// ---------- 推荐位对比柱状图（按推荐位过滤时不返回分布） ----------

const breakdownOption = computed<ECOption>(() => {
  const rows = stats.value?.positionBreakdown ?? []
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: 48, right: 24, top: 32, bottom: 48 },
    xAxis: {
      type: 'category',
      data: rows.map((row) => row.position),
      axisLabel: { fontSize: 11 },
    },
    yAxis: { type: 'value', axisLabel: { fontSize: 11 } },
    series: [
      { name: '曝光', type: 'bar', data: rows.map((row) => row.expose) },
      { name: '点击', type: 'bar', data: rows.map((row) => row.click) },
      { name: '播放', type: 'bar', data: rows.map((row) => row.play) },
    ],
  }
})

// ---------- 导出 ----------

const exporting = ref(false)

async function handleExport(): Promise<void> {
  exporting.value = true
  try {
    const { fileUrl } = (await exportStats({
      id: props.playlistId,
      days: days.value,
      position: position.value,
    })) as { fileUrl: string }
    // Mock 环境返回占位地址；真实环境为对象存储签名 URL，可直接触发下载
    ElMessage.success(`导出任务已提交，文件地址：${fileUrl}`)
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    exporting.value = false
  }
}
</script>
<style scoped lang="scss">
.stats-panel {
  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    margin-bottom: 12px;
  }

  &__actions {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
  }

  &__alert {
    margin-bottom: 12px;
  }

  &__metrics {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 10px;
    margin-bottom: 16px;
  }

  &__metric {
    padding: 12px;
    text-align: center;
    background: var(--el-fill-color-light);
    border-radius: 6px;

    &-label {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }

    &-value {
      margin-top: 4px;
      font-size: 18px;
      font-weight: 700;
      color: var(--el-text-color-primary);
    }
  }

  &__chart-title {
    margin: 8px 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__scope {
    margin-top: 8px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-placeholder);
  }
}
</style>