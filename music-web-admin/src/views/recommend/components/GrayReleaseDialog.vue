<template>
  <el-dialog
    v-model="visible"
    :title="`灰度发布：${props.strategy?.name ?? ''}`"
    width="640px"
    :close-on-click-modal="false"
  >
    <!-- 提交前：灰度配置表单 -->
    <template v-if="!result">
      <el-alert
        type="info"
        :title="`当前生效版本：${props.strategy?.currentVersion ?? '-'}。灰度仅对命中的用户生效，其余用户仍使用全量配置。`"
        :closable="false"
        class="gray__tip"
      />

      <el-form label-width="90px">
        <el-form-item label="灰度维度" required>
          <el-select v-model="form.dimension" style="width: 240px">
            <el-option
              v-for="(meta, key) in GRAY_DIMENSION_META"
              :key="key"
              :label="meta.label"
              :value="key"
            />
          </el-select>
          <div class="gray__hint">{{ dimensionMeta?.hint ?? '' }}</div>
        </el-form-item>

        <el-form-item v-if="form.dimension === 'ratio'" label="灰度比例" required>
          <div class="gray__ratio">
            <el-slider v-model="form.ratio" :min="0" :max="100" :step="1" class="gray__slider" />
            <el-input-number
              v-model="form.ratio"
              :min="0"
              :max="100"
              :step="5"
              controls-position="right"
              class="gray__ratio-input"
            />
            <span class="gray__ratio-unit">%</span>
          </div>
        </el-form-item>

        <el-form-item v-else label="目标清单" required>
          <el-input
            v-model="form.targets"
            type="textarea"
            :rows="5"
            :placeholder="targetPlaceholder"
          />
          <div class="gray__hint">
            每行一个目标{{ form.dimension === 'user' ? '用户 ID' : '值' }}，共
            {{ targetList.length }} 个
          </div>
        </el-form-item>
      </el-form>
    </template>

    <!-- 提交成功：灰度结果 -->
    <template v-else>
      <div class="gray__estimate">
        <div class="gray__estimate-label">灰度用户数预估</div>
        <div class="gray__estimate-value">{{ formatNumber(result.estimatedUsers) }} 人</div>
      </div>

      <div class="gray__metrics">
        <div class="gray__metric">
          <div class="gray__metric-label">曝光量</div>
          <div class="gray__metric-value">{{ formatNumber(result.metrics.exposure) }} 次</div>
        </div>
        <div class="gray__metric">
          <div class="gray__metric-label">点击率</div>
          <div class="gray__metric-value">{{ result.metrics.ctr }}%</div>
        </div>
        <div class="gray__metric">
          <div class="gray__metric-label">收藏率</div>
          <div class="gray__metric-value">{{ result.metrics.favoriteRate }}%</div>
        </div>
      </div>

      <el-alert
        type="success"
        title="灰度已启动，可在本面板执行扩大/暂停/终止/全量"
        :closable="false"
        class="gray__tip"
      />
    </template>

    <template #footer>
      <template v-if="!result">
        <el-button @click="visible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="submitting"
          :disabled="!canSubmit"
          @click="handleSubmit"
        >
          启动灰度
        </el-button>
      </template>
      <el-button v-else type="primary" @click="visible = false">完成</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { grayRelease } from '@/api/recommend'
import { BizError } from '@/api/request'
import { GRAY_DIMENSION_META } from '@/views/recommend/constants'
import type { GrayDimension, GrayReleaseResult, Strategy } from '@/views/recommend/types'
import { formatNumber } from '@/utils/format'

/**
 * 灰度发布弹窗：按比例/分群/用户 ID/地区维度发起灰度，
 * 成功后展示用户数预估与灰度期效果指标，并通知父面板刷新。
 */
defineOptions({ name: 'GrayReleaseDialog' })

const props = defineProps<{
  strategy: Strategy | null
}>()

const emit = defineEmits<{
  /** 灰度启动成功（父面板刷新灰度状态） */
  released: []
}>()

const visible = defineModel<boolean>({ required: true })

const submitting = ref(false)
const result = ref<GrayReleaseResult | null>(null)

/** 表单为本地拷贝，打开时重置 */
const form = reactive<{ dimension: GrayDimension; ratio: number; targets: string }>({
  dimension: 'ratio',
  ratio: 20,
  targets: '',
})

watch(visible, (open) => {
  if (!open) return
  result.value = null
  form.dimension = 'ratio'
  form.ratio = 20
  form.targets = ''
})

const dimensionMeta = computed(() => GRAY_DIMENSION_META[form.dimension] ?? null)

/** 目标清单：按行拆分，去空行 */
const targetList = computed(() =>
  form.targets
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0),
)

const targetPlaceholder = computed(() => {
  if (form.dimension === 'segment') return '请输入用户分群，每行一个，如：\n新注册 7 日内'
  if (form.dimension === 'user') return '请输入用户 ID，每行一个'
  return '请输入省份/城市，每行一个，如：\n广东\n上海'
})

const canSubmit = computed(() => {
  if (!props.strategy) return false
  if (form.dimension === 'ratio') return form.ratio > 0 && form.ratio <= 100
  return targetList.value.length > 0
})

async function handleSubmit(): Promise<void> {
  const strategy = props.strategy
  if (!strategy || !canSubmit.value) return
  try {
    await ElMessageBox.confirm(
      `确认对策略「${strategy.name}」启动灰度发布？灰度将仅对命中用户生效。`,
      '灰度发布确认',
      { type: 'warning', confirmButtonText: '确认启动', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  submitting.value = true
  try {
    result.value = await grayRelease({
      strategyId: strategy.id,
      dimension: form.dimension,
      ratio: form.dimension === 'ratio' ? form.ratio : undefined,
      targets: form.dimension === 'ratio' ? undefined : targetList.value,
    })
    ElMessage.success('灰度发布已启动')
    emit('released')
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped lang="scss">
.gray {
  &__tip {
    margin-bottom: 12px;
  }

  &__hint {
    width: 100%;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-placeholder);
  }

  &__ratio {
    display: flex;
    gap: 12px;
    align-items: center;
    width: 100%;
  }

  &__slider {
    flex: 1;
  }

  &__ratio-input {
    width: 110px;
  }

  &__ratio-unit {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__estimate {
    padding: 16px;
    margin-bottom: 12px;
    text-align: center;
    background: var(--el-fill-color-lighter);
    border-radius: 6px;
  }

  &__estimate-label {
    margin-bottom: 4px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__estimate-value {
    font-size: 28px;
    font-weight: 700;
    color: var(--el-color-warning);
  }

  &__metrics {
    display: flex;
    gap: 12px;
    margin-bottom: 12px;
  }

  &__metric {
    flex: 1;
    padding: 12px;
    text-align: center;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__metric-label {
    margin-bottom: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__metric-value {
    font-size: 18px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}
</style>
