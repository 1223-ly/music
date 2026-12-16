<template>
  <div class="experiment-panel">
    <!-- 工具栏：新建实验（recommend:publish） -->
    <div class="experiment-panel__toolbar">
      <el-button v-if="canOperate" type="primary" @click="dialogVisible = true">新建实验</el-button>
    </div>

    <!-- 区块级错误：仅本 Tab 展示，可重试 -->
    <el-alert
      v-if="error"
      type="error"
      :title="error"
      show-icon
      :closable="false"
      class="experiment-panel__error"
    />

    <el-table
      ref="tableRef"
      v-loading="loading"
      :data="experiments"
      row-key="id"
      class="experiment-panel__table"
    >
      <!-- 行展开：实验结果明细 -->
      <el-table-column type="expand" width="48">
        <template #default="{ row }">
          <div class="experiment-panel__expand">
            <template v-if="row.results && row.results.length">
              <el-table :data="row.results" border size="small">
                <el-table-column prop="groupName" label="组名" min-width="150" />
                <el-table-column label="类型" width="90">
                  <template #default="scope">
                    <el-tag
                      :type="
                        (scope.row as ABExperimentGroupResult).groupType === 'experiment'
                          ? 'primary'
                          : 'info'
                      "
                      size="small"
                    >
                      {{
                        (scope.row as ABExperimentGroupResult).groupType === 'experiment'
                          ? '实验组'
                          : '对照组'
                      }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="曝光" width="110" align="right">
                  <template #default="scope">
                    {{ formatNumber((scope.row as ABExperimentGroupResult).exposure) }}
                  </template>
                </el-table-column>
                <el-table-column label="点击率" width="100" align="right">
                  <template #default="scope">
                    {{ formatRate((scope.row as ABExperimentGroupResult).ctr) }}
                  </template>
                </el-table-column>
                <el-table-column label="播放完成率" width="110" align="right">
                  <template #default="scope">
                    {{ formatRate((scope.row as ABExperimentGroupResult).playCompleteRate) }}
                  </template>
                </el-table-column>
                <el-table-column label="收藏率" width="100" align="right">
                  <template #default="scope">
                    {{ formatRate((scope.row as ABExperimentGroupResult).favoriteRate) }}
                  </template>
                </el-table-column>
                <el-table-column label="提升 uplift" width="110" align="right">
                  <template #default="scope">
                    <span :class="upliftClass((scope.row as ABExperimentGroupResult).uplift)">
                      {{ formatUplift((scope.row as ABExperimentGroupResult).uplift) }}
                    </span>
                  </template>
                </el-table-column>
              </el-table>

              <!-- 已结束且有结果：核心指标对比小结 -->
              <div v-if="row.status === 'finished'" class="experiment-panel__summary">
                <h4 class="experiment-panel__summary-title">核心指标对比</h4>
                <el-descriptions :column="4" size="small" border>
                  <el-descriptions-item label="优胜组">
                    {{ winnerOf(row as ABExperiment)?.groupName ?? '-' }}
                  </el-descriptions-item>
                  <el-descriptions-item label="提升幅度">
                    <span :class="upliftClass(winnerOf(row as ABExperiment)?.uplift ?? null)">
                      {{ formatUplift(winnerOf(row as ABExperiment)?.uplift ?? null) }}
                    </span>
                  </el-descriptions-item>
                  <el-descriptions-item label="p 值">
                    {{ formatPValue(row.pValue as number | null) }}
                  </el-descriptions-item>
                  <el-descriptions-item label="结论">
                    {{ conclusionOf(row as ABExperiment) }}
                  </el-descriptions-item>
                </el-descriptions>
              </div>
            </template>
            <el-empty
              v-else
              description="暂无实验结果（实验结束后由系统计算各组指标与提升）"
              :image-size="60"
            />
          </div>
        </template>
      </el-table-column>

      <el-table-column prop="name" label="实验名称" min-width="170" show-overflow-tooltip />
      <el-table-column prop="strategyName" label="关联策略" min-width="140" show-overflow-tooltip />

      <el-table-column label="状态" width="92">
        <template #default="{ row }">
          <el-tag :type="EXPERIMENT_STATUS_META[(row as ABExperiment).status].tag" size="small">
            {{ EXPERIMENT_STATUS_META[(row as ABExperiment).status].label }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column label="流量分配" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          {{ formatGroups((row as ABExperiment).groups) }}
        </template>
      </el-table-column>

      <el-table-column label="开始时间" width="160">
        <template #default="{ row }">
          {{ formatDateTime((row as ABExperiment).startTime) }}
        </template>
      </el-table-column>

      <el-table-column label="结束时间" width="160">
        <template #default="{ row }">
          {{ formatDateTime((row as ABExperiment).endTime) }}
        </template>
      </el-table-column>

      <el-table-column label="核心指标" width="100">
        <template #default="{ row }">
          {{ CORE_METRIC_META[(row as ABExperiment).coreMetric].label }}
        </template>
      </el-table-column>

      <el-table-column label="核心指标对比" width="130">
        <template #default="{ row }">
          <span
            v-if="winnerOf(row as ABExperiment)"
            :class="upliftClass(winnerOf(row as ABExperiment)?.uplift ?? null)"
          >
            {{ winnerOf(row as ABExperiment)?.groupName }}（{{
              formatUplift(winnerOf(row as ABExperiment)?.uplift ?? null)
            }}）
          </span>
          <span v-else>-</span>
        </template>
      </el-table-column>

      <el-table-column label="显著性" width="92">
        <template #default="{ row }">
          <el-tag v-if="isSignificant((row as ABExperiment).pValue)" type="success" size="small">
            显著
          </el-tag>
          <el-tag v-else-if="(row as ABExperiment).pValue !== null" type="info" size="small">
            不显著
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>

      <el-table-column label="操作" width="210" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="toggleDetail(row as ABExperiment)">详情</el-button>
          <el-button
            v-if="canOperate && (row as ABExperiment).status === 'running'"
            link
            type="warning"
            @click="handlePause(row as ABExperiment)"
          >
            暂停
          </el-button>
          <el-button
            v-if="
              canOperate &&
              ((row as ABExperiment).status === 'running' ||
                (row as ABExperiment).status === 'paused')
            "
            link
            type="danger"
            @click="handleFinish(row as ABExperiment)"
          >
            结束
          </el-button>
          <el-button
            v-if="canOperate && canAdopt(row as ABExperiment)"
            link
            type="success"
            @click="handleAdopt(row as ABExperiment)"
          >
            采纳优胜
          </el-button>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty description="暂无实验数据">
          <el-button v-if="error" type="primary" @click="load">重试</el-button>
        </el-empty>
      </template>
    </el-table>

    <!-- 新建实验弹窗 -->
    <ExperimentFormDialog v-model="dialogVisible" @created="load" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { TableInstance } from 'element-plus'
import { adoptExperiment, finishExperiment, getExperiments, pauseExperiment } from '@/api/recommend'
import { BizError } from '@/api/request'
import { hasPermission } from '@/composables/permission'
import { useBlock } from '@/composables/useBlock'
import { formatDateTime, formatNumber } from '@/utils/format'
import {
  CORE_METRIC_META,
  EXPERIMENT_STATUS_META,
  RECOMMEND_PERMS,
  canAdopt,
} from '@/views/recommend/constants'
import type {
  ABExperiment,
  ABExperimentGroup,
  ABExperimentGroupResult,
} from '@/views/recommend/types'
import ExperimentFormDialog from './ExperimentFormDialog.vue'

/**
 * A/B 实验面板：实验列表、行展开结果明细、暂停/结束/采纳优胜等敏感操作。
 * 所有写操作（recommend:publish）均二次确认后执行，失败就地提示。
 */
defineOptions({ name: 'ExperimentPanel' })

const canOperate = hasPermission(RECOMMEND_PERMS.publish)

// ---------- 数据加载（区块级错误隔离） ----------

const {
  data: experiments,
  loading,
  error,
  load,
} = useBlock<ABExperiment[]>(() => getExperiments(), [])

// ---------- 展开行与详情 ----------

const tableRef = ref<TableInstance>()

/** 详情：切换该行展开，展示实验结果明细 */
function toggleDetail(row: ABExperiment): void {
  tableRef.value?.toggleRowExpansion(row)
}

/** 流量分配展示："实验组-语义召回 50% / 对照组-标签召回 50%" */
function formatGroups(groups: ABExperimentGroup[]): string {
  return groups.map((group) => `${group.name} ${group.ratio}%`).join(' / ')
}

/** 优胜组：结果中 uplift 最大（非 null）的一组；无结果返回 null */
function winnerOf(experiment: ABExperiment): ABExperimentGroupResult | null {
  const results = experiment.results ?? []
  let winner: ABExperimentGroupResult | null = null
  let maxUplift = -Infinity
  for (const item of results) {
    if (item.uplift !== null && item.uplift > maxUplift) {
      winner = item
      maxUplift = item.uplift
    }
  }
  return winner
}

// ---------- 数值格式化 ----------

/** 百分比指标（mock/后端直接给百分数值，如 8.4 表示 8.4%） */
function formatRate(value: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-'
  return `${value.toFixed(1)}%`
}

/** uplift：正值带 + 号，示例 +12.2% */
function formatUplift(value: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

/** uplift 颜色：正 success / 负 danger / 其余默认 */
function upliftClass(value: number | null): string {
  if (value === null || value === undefined) return ''
  if (value > 0) return 'experiment-panel__uplift--success'
  if (value < 0) return 'experiment-panel__uplift--danger'
  return ''
}

/** p 值：< 0.05 视为显著；null 未知 */
function isSignificant(pValue: number | null): boolean {
  return pValue !== null && pValue < 0.05
}

function formatPValue(pValue: number | null): string {
  return pValue === null || pValue === undefined ? '-' : pValue.toFixed(3)
}

/** 实验结论文案（用于核心指标对比小结） */
function conclusionOf(experiment: ABExperiment): string {
  const winner = winnerOf(experiment)
  if (!winner) return '-'
  if (isSignificant(experiment.pValue)) {
    return winner.uplift !== null && winner.uplift > 0
      ? '实验组显著优于对照组，建议采纳优胜'
      : '实验组显著低于对照组，不建议采纳'
  }
  return '差异不显著，建议延长观察或重复实验'
}

// ---------- 敏感操作（均二次确认） ----------

/** ElMessageBox 确认封装：取消返回 false，不进入后续流程 */
async function confirmAction(message: string, title: string): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
    return true
  } catch {
    return false
  }
}

/** 统一错误提示：BizError 展示后端 message */
function notifyError(err: unknown): void {
  ElMessage.error(err instanceof BizError ? err.message : '操作失败')
}

/** 暂停实验（recommend:publish） */
async function handlePause(row: ABExperiment): Promise<void> {
  const confirmed = await confirmAction(
    `确定暂停实验「${row.name}」吗？暂停期间实验流量将回落至原始策略。`,
    '暂停实验',
  )
  if (!confirmed) return
  try {
    await pauseExperiment({ id: row.id })
    ElMessage.success('实验已暂停')
    await load()
  } catch (err) {
    notifyError(err)
  }
}

/** 结束实验（recommend:publish），结束后由后端计算各组结果与提升 */
async function handleFinish(row: ABExperiment): Promise<void> {
  const confirmed = await confirmAction(
    `确定结束实验「${row.name}」吗？结束后将锁定结果，由系统计算各组指标与提升，不可恢复。`,
    '结束实验',
  )
  if (!confirmed) return
  try {
    await finishExperiment({ id: row.id })
    ElMessage.success('实验已结束，结果已生成')
    await load()
  } catch (err) {
    notifyError(err)
  }
}

/** 采纳优胜（recommend:publish）：将优胜组配置写回策略并生成新版本 */
async function handleAdopt(row: ABExperiment): Promise<void> {
  const winner = winnerOf(row)
  const confirmed = await confirmAction(
    `确定将优胜组「${winner?.groupName ?? '-'}」的配置采纳到策略「${row.strategyName}」吗？采纳后将生成新版本。`,
    '采纳优胜',
  )
  if (!confirmed) return
  try {
    const version = await adoptExperiment({ id: row.id })
    ElMessage.success(`已采纳优胜，生成新版本 ${version.versionNo}`)
    await load()
  } catch (err) {
    notifyError(err)
  }
}

// ---------- 新建实验弹窗 ----------

const dialogVisible = ref(false)

defineExpose({
  /** 供父级 Tab 刷新按钮调用 */
  reload: () => {
    void load()
  },
})
</script>

<style scoped lang="scss">
.experiment-panel {
  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__error {
    margin-bottom: 8px;
  }

  &__expand {
    padding: 4px 24px 12px 48px;
  }

  &__summary {
    margin-top: 12px;
  }

  &__summary-title {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__uplift--success {
    color: var(--el-color-success);
    font-weight: 600;
  }

  &__uplift--danger {
    color: var(--el-color-danger);
    font-weight: 600;
  }
}
</style>
