<template>
  <el-dialog
    v-model="visible"
    title="新建 A/B 实验"
    width="640px"
    :close-on-click-modal="false"
    @open="handleOpen"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="92px" class="experiment-form">
      <el-form-item label="实验名称" prop="name">
        <el-input
          v-model="form.name"
          placeholder="请输入实验名称，如「语义召回 vs 标签召回」"
          maxlength="50"
          show-word-limit
        />
      </el-form-item>

      <el-form-item label="关联策略" prop="strategyId">
        <el-select
          v-model="form.strategyId"
          placeholder="请选择参与实验的策略"
          filterable
          :loading="strategyLoading"
          class="experiment-form__full"
        >
          <el-option
            v-for="strategy in strategies"
            :key="strategy.id"
            :label="strategy.name"
            :value="strategy.id"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="核心指标" prop="coreMetric">
        <el-select v-model="form.coreMetric" class="experiment-form__full">
          <el-option
            v-for="(meta, key) in CORE_METRIC_META"
            :key="key"
            :label="meta.label"
            :value="key"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="实验周期" prop="range">
        <el-date-picker
          v-model="form.range"
          type="datetimerange"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          value-format="YYYY-MM-DD HH:mm:ss"
          class="experiment-form__full"
        />
      </el-form-item>

      <el-form-item label="分组配置">
        <div class="experiment-form__groups">
          <div v-for="group in form.groups" :key="group.type" class="experiment-form__group">
            <el-tag
              :type="group.type === 'experiment' ? 'primary' : 'info'"
              size="small"
              class="experiment-form__group-tag"
            >
              {{ group.type === 'experiment' ? '实验组' : '对照组' }}
            </el-tag>
            <el-input
              v-model="group.name"
              :placeholder="group.type === 'experiment' ? '实验组-A' : '对照组-B'"
              maxlength="30"
              class="experiment-form__group-name"
            />
            <el-input-number
              v-model="group.ratio"
              :min="0"
              :max="100"
              :step="5"
              :controls="false"
              class="experiment-form__group-ratio"
            />
            <span class="experiment-form__group-unit">%</span>
          </div>
          <div class="experiment-form__ratio-hint">
            <el-text v-if="ratioTotal === 100" type="success" size="small">
              两组流量占比合计 100%，符合要求
            </el-text>
            <el-text v-else type="danger" size="small">
              两组流量占比合计须为 100%（当前 {{ ratioTotal }}%），修正后才能提交
            </el-text>
          </div>
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button
        type="primary"
        :loading="submitting"
        :disabled="ratioTotal !== 100"
        @click="handleSubmit"
      >
        创建实验
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { createExperiment, getStrategies } from '@/api/recommend'
import { BizError } from '@/api/request'
import { CORE_METRIC_META } from '@/views/recommend/constants'
import type { CoreMetricKey, Strategy } from '@/views/recommend/types'

/**
 * 新建 A/B 实验弹窗：名称 / 关联策略 / 核心指标 / 实验周期 / 分组配置。
 * 分组固定两组（实验组 / 对照组），前端校验占比合计须为 100；
 * 提交成功后 emit('created')，由父级刷新列表。
 */
defineOptions({ name: 'ExperimentFormDialog' })

const props = defineProps<{
  /** 弹窗显隐（v-model） */
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** 创建成功，通知父级刷新 */
  created: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

// ---------- 表单状态 ----------

interface GroupForm {
  type: 'experiment' | 'control'
  name: string
  ratio: number
}

const formRef = ref<FormInstance>()

const form = reactive<{
  name: string
  strategyId: number | null
  coreMetric: CoreMetricKey
  range: [string, string] | null
  groups: GroupForm[]
}>({
  name: '',
  strategyId: null,
  coreMetric: 'ctr',
  range: null,
  groups: [
    { type: 'experiment', name: '实验组-A', ratio: 50 },
    { type: 'control', name: '对照组-B', ratio: 50 },
  ],
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入实验名称', trigger: 'blur' }],
  strategyId: [{ required: true, message: '请选择关联策略', trigger: 'change' }],
  range: [{ required: true, message: '请选择实验周期', trigger: 'change' }],
}

/** 两组占比合计，须等于 100 才可提交 */
const ratioTotal = computed(() =>
  form.groups.reduce((sum, group) => sum + (Number(group.ratio) || 0), 0),
)

// ---------- 关联策略下拉 ----------

const strategies = ref<Strategy[]>([])
const strategyLoading = ref(false)

async function loadStrategies(): Promise<void> {
  strategyLoading.value = true
  try {
    const result = await getStrategies({ page: 1, pageSize: 100 })
    strategies.value = result.list
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '加载策略列表失败')
  } finally {
    strategyLoading.value = false
  }
}

// ---------- 打开时重置 ----------

function defaultGroups(): GroupForm[] {
  return [
    { type: 'experiment', name: '实验组-A', ratio: 50 },
    { type: 'control', name: '对照组-B', ratio: 50 },
  ]
}

function handleOpen(): void {
  form.name = ''
  form.strategyId = null
  form.coreMetric = 'ctr'
  form.range = null
  form.groups = defaultGroups()
  formRef.value?.clearValidate()
  void loadStrategies()
}

// ---------- 提交 ----------

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  // 占比合计必须为 100（提交按钮已禁用，这里兜底）
  if (ratioTotal.value !== 100) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  submitting.value = true
  try {
    await createExperiment({
      name: form.name.trim(),
      strategyId: form.strategyId as number,
      groups: form.groups.map((group) => ({
        name: group.name.trim() || (group.type === 'experiment' ? '实验组' : '对照组'),
        type: group.type,
        ratio: group.ratio,
      })),
      startTime: form.range?.[0] ?? '',
      endTime: form.range?.[1] ?? '',
      coreMetric: form.coreMetric,
    })
    ElMessage.success('实验创建成功')
    emit('created')
    visible.value = false
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped lang="scss">
.experiment-form {
  &__full {
    width: 100%;
  }

  &__groups {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
  }

  &__group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__group-tag {
    flex-shrink: 0;
    width: 56px;
    justify-content: center;
  }

  &__group-name {
    flex: 1;
  }

  &__group-ratio {
    flex-shrink: 0;
    width: 90px;
    text-align: left;
  }

  &__group-unit {
    flex-shrink: 0;
    color: var(--el-text-color-secondary);
  }

  &__ratio-hint {
    line-height: 1.6;
  }
}
</style>
