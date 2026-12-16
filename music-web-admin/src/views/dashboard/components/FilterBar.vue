<template>
  <div class="filter-bar">
    <div class="filter-bar__main">
      <el-radio-group
        :model-value="rangeType"
        size="default"
        @update:model-value="
          emit('change-range', ($event as DashboardRangeType), null)
        "
      >
        <el-radio-button v-for="item in RANGE_OPTIONS" :key="item.value" :value="item.value">
          {{ item.label }}
        </el-radio-button>
      </el-radio-group>

      <!-- 自定义日期区间：仅选中"自定义"时可用，最大跨度 90 天 -->
      <el-date-picker
        :model-value="rangeType === 'custom' ? customRange : null"
        type="daterange"
        value-format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        :clearable="false"
        :disabled="rangeType !== 'custom'"
        :disabled-date="disableOutOfRange"
        style="width: 260px"
        @calendar-change="onCalendarChange"
        @update:model-value="onCustomChange"
      />

      <el-button
        :icon="Refresh"
        :loading="refreshing"
        @click="emit('refresh')"
      >
        刷新
      </el-button>

      <!-- 导出：异步任务，格式二选一；无权限角色前端隐藏（后端仍校验） -->
      <el-dropdown v-if="canExport" @command="(format) => emit('export', format as 'csv' | 'excel')">
        <el-button type="primary" :icon="Download">导出报表</el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="csv">导出 CSV</el-dropdown-item>
            <el-dropdown-item command="excel">导出 Excel</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <div class="filter-bar__meta">
      <!-- 数据范围权限生效时的显著标注 -->
      <el-tag v-if="partialData" type="warning" size="small" effect="light">当前为部分数据视图</el-tag>
      <span v-if="lastRefreshTime" class="filter-bar__time">数据最近刷新：{{ lastRefreshTime }}</span>
    </div>
  </div>
</template>
<script setup lang="ts">
import { Refresh, Download } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import type { DashboardRangeType } from '@/api/modules/dashboard'
import { hasPermission } from '@/composables/permission'
import { MAX_CUSTOM_SPAN_DAYS, RANGE_OPTIONS } from '@/views/dashboard/constants'

/**
 * 顶部筛选与状态栏：时间范围 + 最近刷新时间 + 手动刷新 + 导出
 *
 * 职责保持纯粹：只负责收集筛选意图并抛出事件，数据拉取由页面统一调度，
 * 这样"时间范围变化 -> 各区块同步刷新"的联动逻辑只存在于页面一处。
 */
defineProps<{
  rangeType: DashboardRangeType
  customRange: [string, string] | null
  /** 手动刷新中：按钮 loading，防止重复触发 */
  refreshing: boolean
  /** 全局最近刷新时间（YYYY-MM-DD HH:mm） */
  lastRefreshTime: string
  /** 数据范围权限生效：仅统计当前管理员可见范围 */
  partialData: boolean
}>()

const emit = defineEmits<{
  'change-range': [type: DashboardRangeType, range: [string, string] | null]
  refresh: []
  export: [format: 'csv' | 'excel']
}>()

// 导出按钮权限：前端隐藏仅是交互优化，后端仍会校验 dashboard:export 并记录审计日志
const canExport = hasPermission('dashboard:export')

// ---------- 自定义日期区间（限制最大跨度 90 天） ----------

/** 用户在日历面板上选中的第一个日期，用于联动禁用 90 天范围外的日期 */
let pickingStart: string | null = null

function onCalendarChange(dates: Array<string | Date | null>): void {
  pickingStart = dates[0] ? dayjs(dates[0]).format('YYYY-MM-DD') : null
}

function disableOutOfRange(date: Date): boolean {
  // 未开始选或已选完时，只禁用未来日期
  if (!pickingStart) return dayjs(date).isAfter(dayjs(), 'day')
  const start = dayjs(pickingStart)
  return dayjs(date).isAfter(dayjs(), 'day') || dayjs(date).isBefore(start.subtract(MAX_CUSTOM_SPAN_DAYS - 1, 'day')) || dayjs(date).isAfter(start.add(MAX_CUSTOM_SPAN_DAYS - 1, 'day'))
}

function onCustomChange(range: [string, string] | null): void {
  pickingStart = null
  // 双保险：面板禁用失效（如键盘输入）时按 90 天裁剪
  if (range?.length === 2) {
    const [start, end] = range
    const maxEnd = dayjs(start).add(MAX_CUSTOM_SPAN_DAYS - 1, 'day').format('YYYY-MM-DD')
    emit('change-range', 'custom', [start, end > maxEnd ? maxEnd : end])
    return
  }
  emit('change-range', 'custom', null)
}
</script>
<style scoped lang="scss">
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;

  &__main {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }

  &__meta {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}
</style>