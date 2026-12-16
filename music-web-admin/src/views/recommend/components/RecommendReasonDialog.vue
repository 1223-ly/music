<template>
  <el-dialog
    v-model="visible"
    title="推荐原因追踪"
    width="640px"
    destroy-on-close
    @open="handleOpen"
  >
    <div v-loading="loading" class="reason-dialog">
      <!-- 区块错误：可重试 -->
      <template v-if="error">
        <el-alert type="error" :title="error" show-icon closable @close="error = ''" />
        <div class="reason-dialog__retry">
          <el-button type="primary" @click="fetchReason">重试</el-button>
        </div>
      </template>

      <template v-else-if="reason">
        <!-- 来源 + 最终得分 -->
        <div class="reason-dialog__header">
          <div class="reason-dialog__source">
            <span class="reason-dialog__label">推荐来源：</span>
            <el-tag :type="RECOMMEND_SOURCE_META[reason.source]?.tag ?? 'info'" size="small">
              {{ RECOMMEND_SOURCE_META[reason.source]?.label ?? reason.source ?? '-' }}
            </el-tag>
          </div>
          <div class="reason-dialog__score">
            <span class="reason-dialog__label">最终得分</span>
            <span class="reason-dialog__score-value">{{ reason.finalScore ?? '-' }}</span>
          </div>
        </div>

        <!-- 主要特征摘要 -->
        <div class="reason-dialog__section">
          <div class="reason-dialog__label">主要特征</div>
          <div v-if="(reason.mainFeatures ?? []).length" class="reason-dialog__features">
            <el-tag
              v-for="(feature, index) in reason.mainFeatures"
              :key="`${feature}-${index}`"
              class="reason-dialog__feature-tag"
              type="primary"
              effect="plain"
            >
              {{ feature }}
            </el-tag>
          </div>
          <span v-else class="reason-dialog__empty">暂无特征摘要</span>
        </div>

        <!-- 特征贡献明细 -->
        <div class="reason-dialog__section">
          <div class="reason-dialog__label">特征贡献明细</div>
          <el-table :data="reason.contributions ?? []" border size="small">
            <el-table-column label="特征" prop="label" min-width="120">
              <template #default="{ row }">
                <span>{{
                  (row as FeatureContribution).label ?? (row as FeatureContribution).key ?? '-'
                }}</span>
              </template>
            </el-table-column>
            <el-table-column label="贡献值" prop="value" width="90" align="center">
              <template #default="{ row }">
                <span
                  :class="{ 'reason-dialog__negative': (row as FeatureContribution).value < 0 }"
                >
                  {{ (row as FeatureContribution).value ?? '-' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="占总分比例" min-width="180">
              <template #default="{ row }">
                <div class="reason-dialog__contribution">
                  <span class="reason-dialog__percent">{{
                    percentOf((row as FeatureContribution).value)
                  }}</span>
                  <el-progress
                    class="reason-dialog__bar"
                    :percentage="barPercent((row as FeatureContribution).value)"
                    :color="(row as FeatureContribution).value < 0 ? '#f56c6c' : '#409eff'"
                    :stroke-width="8"
                  />
                </div>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="无特征贡献数据" :image-size="60" />
            </template>
          </el-table>
          <!-- 贡献求和与最终得分存在小误差时的口径说明 -->
          <div v-if="hasResidual" class="reason-dialog__residual">（含模型融合残差）</div>
        </div>
      </template>

      <el-empty v-else-if="!loading && !error" description="暂无推荐原因数据" />
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BizError } from '@/api/request'
import { getRecommendReason } from '@/api/recommend'
import type { FeatureContribution, RecommendReason } from '@/views/recommend/types'
import { RECOMMEND_SOURCE_META } from '@/views/recommend/constants'

/**
 * 推荐原因追踪弹窗：解释"为什么把这条内容推荐给这个用户"。
 * 打开时按 resultId 拉取原因数据；展示来源、主要特征、
 * 各特征贡献（占比 + 条形图）与最终得分。
 * 贡献求和与 finalScore 有小误差（模型融合取整等）时提示口径说明。
 */
defineOptions({ name: 'RecommendReasonDialog' })

const props = defineProps<{
  /** 目标推荐结果 ID；为 null 时不加载 */
  resultId: number | null
  /** 显隐（v-model） */
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

/** 显隐代理：父组件 v-model 控制；resultId 为空时始终关闭 */
const visible = computed({
  get: () => props.resultId !== null && props.modelValue,
  set: (value: boolean) => {
    emit('update:modelValue', value)
  },
})

// ---------- 数据加载 ----------

const loading = ref(false)
const error = ref('')
const reason = ref<RecommendReason | null>(null)

async function fetchReason(): Promise<void> {
  if (props.resultId === null) return
  loading.value = true
  error.value = ''
  try {
    reason.value = await getRecommendReason({ id: props.resultId })
  } catch (err) {
    reason.value = null
    error.value = err instanceof BizError ? err.message : '加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

/** 弹窗打开 / resultId 变化时重新拉取 */
function handleOpen(): void {
  void fetchReason()
}

watch(
  () => props.resultId,
  (resultId) => {
    // 已打开状态下换一条结果查看：重新拉取
    if (visible.value && resultId !== null) void fetchReason()
  },
)

// ---------- 贡献占比 ----------

/** 单特征贡献占总分比例（百分比文本，保留 1 位小数） */
function percentOf(value?: number): string {
  const finalScore = reason.value?.finalScore
  if (value === null || value === undefined || !finalScore) return '-'
  return `${((value / finalScore) * 100).toFixed(1)}%`
}

/** 进度条数值：el-progress 要求 0~100，负贡献取绝对值展示（文本保留正负） */
function barPercent(value?: number): number {
  const finalScore = reason.value?.finalScore
  if (value === null || value === undefined || !finalScore) return 0
  return Math.min(100, Math.abs((value / finalScore) * 100))
}

/** 贡献求和与最终得分的小误差（> 0.01 视为含残差） */
const hasResidual = computed<boolean>(() => {
  const data = reason.value
  if (!data) return false
  const sum = (data.contributions ?? []).reduce((acc, item) => acc + (item?.value ?? 0), 0)
  return Math.abs(sum - (data.finalScore ?? 0)) > 0.01
})
</script>

<style scoped lang="scss">
.reason-dialog {
  min-height: 160px;

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
  }

  &__source {
    display: flex;
    align-items: center;
  }

  &__score {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  &__score-value {
    font-size: 26px;
    font-weight: 700;
    color: var(--el-color-primary);
  }

  &__label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__section {
    margin-bottom: 16px;
  }

  &__features {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }

  &__feature-tag {
    margin: 0;
  }

  &__empty {
    font-size: 13px;
    color: var(--el-text-color-placeholder);
  }

  &__contribution {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__percent {
    flex-shrink: 0;
    min-width: 52px;
    font-size: 12px;
    text-align: right;
  }

  &__bar {
    flex: 1;
  }

  &__negative {
    color: var(--el-color-danger);
  }

  &__residual {
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__retry {
    margin-top: 12px;
  }
}
</style>
