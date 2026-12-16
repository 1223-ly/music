<template>
  <div class="result-panel">
    <!-- 筛选区：用户 ID / 时间范围 / 推荐场景 / 推荐来源 -->
    <el-form inline class="result-panel__filter" @submit.prevent>
      <el-form-item label="用户ID">
        <el-input
          v-model.trim="filters.userId"
          placeholder="用户 ID"
          clearable
          style="width: 140px"
          @keyup.enter="handleSearch"
        />
      </el-form-item>
      <el-form-item label="时间范围">
        <el-date-picker
          v-model="filters.timeRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          range-separator="至"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          style="width: 320px"
        />
      </el-form-item>
      <el-form-item label="推荐场景">
        <el-select v-model="filters.scene" placeholder="全部" clearable style="width: 160px">
          <el-option v-for="scene in RECOMMEND_SCENES" :key="scene" :label="scene" :value="scene" />
        </el-select>
      </el-form-item>
      <el-form-item label="推荐来源">
        <el-select v-model="filters.source" placeholder="全部" clearable style="width: 130px">
          <el-option
            v-for="item in RECOMMEND_SOURCE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 工具条：右上角导出（需 export 权限） -->
    <div class="result-panel__toolbar">
      <el-button v-if="canExport" type="success" :loading="exporting" @click="handleExport">
        导出结果
      </el-button>
    </div>

    <!-- 区块错误：单区块隔离，可重试 -->
    <el-alert v-if="error" type="error" :title="error" show-icon closable @close="error = ''">
      <el-button link type="primary" @click="load">点击重试</el-button>
    </el-alert>

    <el-table v-loading="loading" :data="resultData.list" border stripe>
      <el-table-column label="用户ID" prop="userId" width="100" align="center" />
      <el-table-column label="推荐场景" prop="scene" min-width="130" />
      <el-table-column label="推荐内容" min-width="180">
        <template #default="{ row }">
          <span>{{ (row as RecommendResult).contentTitle || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="排序位置" prop="position" width="90" align="center">
        <template #default="{ row }">
          <span>{{ (row as RecommendResult).position ?? '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="推荐来源" width="110" align="center">
        <template #default="{ row }">
          <el-tag
            :type="RECOMMEND_SOURCE_META[(row as RecommendResult).source]?.tag ?? 'info'"
            size="small"
          >
            {{
              RECOMMEND_SOURCE_META[(row as RecommendResult).source]?.label ??
              (row as RecommendResult).source ??
              '-'
            }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="排序分数" prop="score" width="100" align="center">
        <template #default="{ row }">
          <span>{{ (row as RecommendResult).score ?? '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="曝光时间" min-width="160">
        <template #default="{ row }">
          <span>{{ formatDateTime((row as RecommendResult).exposeTime) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="点击状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="(row as RecommendResult).clicked ? 'success' : 'info'" size="small">
            {{ (row as RecommendResult).clicked ? '是' : '否' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openReason(row as RecommendResult)"
            >查看原因</el-button
          >
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="没有符合条件的推荐结果" />
      </template>
    </el-table>

    <!-- 分页 -->
    <div class="result-panel__pagination">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="resultData.total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="load"
        @size-change="handleSizeChange"
      />
    </div>

    <!-- 推荐原因追踪弹窗 -->
    <RecommendReasonDialog v-model="reasonVisible" :result-id="reasonResultId" />
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { BizError } from '@/api/request'
import { exportRecommendResults, getRecommendResults } from '@/api/recommend'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'
import type { RecommendPageResult } from '@/views/recommend/types'
import type {
  RecommendResult,
  RecommendResultQuery,
  RecommendSource,
} from '@/views/recommend/types'
import {
  RECOMMEND_PERMS,
  RECOMMEND_SCENES,
  RECOMMEND_SOURCE_META,
  RECOMMEND_SOURCE_OPTIONS,
} from '@/views/recommend/constants'
import RecommendReasonDialog from './RecommendReasonDialog.vue'

/**
 * 推荐结果 Tab：曝光流水查询 + 推荐原因追踪 + 结果导出。
 * 查询走 useBlock（区块级错误隔离）；导出拿 Blob 后 a 标签下载。
 */
defineOptions({ name: 'RecommendResultPanel' })

const canExport = hasPermission(RECOMMEND_PERMS.export)

// ---------- 列表查询 ----------

const page = ref(1)
const pageSize = ref(10)

const filters = reactive<{
  userId: string
  timeRange: [string, string] | undefined
  scene: string
  source: RecommendSource | ''
}>({
  userId: '',
  timeRange: undefined,
  scene: '',
  source: '',
})

/** 组装查询参数：时间范围拆为 startTime/endTime，空值不下发 */
function buildQuery(): RecommendResultQuery {
  const query: RecommendResultQuery = { page: page.value, pageSize: pageSize.value }
  if (filters.userId) query.userId = filters.userId
  if (filters.timeRange?.[0]) query.startTime = filters.timeRange[0]
  if (filters.timeRange?.[1]) query.endTime = filters.timeRange[1]
  if (filters.scene) query.scene = filters.scene
  if (filters.source) query.source = filters.source
  return query
}

const {
  data: resultData,
  loading,
  error,
  load,
} = useBlock<RecommendPageResult<RecommendResult>>(() => getRecommendResults(buildQuery()), {
  list: [],
  total: 0,
  page: 1,
  pageSize: 10,
})

/** 查询：筛选条件变更后回到第 1 页 */
function handleSearch(): void {
  page.value = 1
  void load()
}

/** 重置：清空条件并回第 1 页 */
function handleReset(): void {
  filters.userId = ''
  filters.timeRange = undefined
  filters.scene = ''
  filters.source = ''
  page.value = 1
  void load()
}

/** pageSize 变更：回到第 1 页再查 */
function handleSizeChange(): void {
  page.value = 1
  void load()
}

// ---------- 推荐原因 ----------

const reasonVisible = ref(false)
const reasonResultId = ref<number | null>(null)

function openReason(row: RecommendResult): void {
  reasonResultId.value = row.id
  reasonVisible.value = true
}

// ---------- 导出 ----------

const exporting = ref(false)

/** 导出当前筛选条件的推荐结果（不含分页），Blob 下载为 CSV */
async function handleExport(): Promise<void> {
  exporting.value = true
  try {
    const blob = await exportRecommendResults(buildQuery())
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'recommend-results.csv'
    link.click()
    URL.revokeObjectURL(link.href)
    ElMessage.success('导出成功')
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    exporting.value = false
  }
}

defineExpose({
  reload: () => load(),
})
</script>

<style scoped lang="scss">
.result-panel {
  &__filter {
    margin-bottom: 8px;
  }

  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__pagination {
    display: flex;
    justify-content: flex-end;
    margin-top: 12px;
  }
}
</style>
