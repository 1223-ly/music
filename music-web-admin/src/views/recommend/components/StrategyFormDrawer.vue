<template>
  <el-drawer v-model="visible" :title="drawerTitle" size="640px" :close-on-click-modal="false">
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="92px"
      :disabled="readonly"
      @submit.prevent
    >
      <el-form-item label="策略名称" prop="name">
        <el-input v-model.trim="form.name" placeholder="策略名称" maxlength="60" />
      </el-form-item>

      <el-form-item label="策略类型" prop="type">
        <el-select v-model="form.type" placeholder="请选择策略类型" style="width: 100%">
          <el-option
            v-for="item in STRATEGY_TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="适用场景" prop="scene">
        <el-select v-model="form.scene" placeholder="请选择适用场景" style="width: 100%">
          <el-option v-for="scene in RECOMMEND_SCENES" :key="scene" :label="scene" :value="scene" />
        </el-select>
      </el-form-item>

      <el-form-item label="优先级">
        <el-input-number v-model="form.priority" :min="0" :max="100" />
        <span class="strategy-form__hint">数值越大越优先参与召回（0~100）</span>
      </el-form-item>

      <el-form-item label="混合比例" prop="mixRatio">
        <el-input-number v-model="form.mixRatio" :min="0" :max="100" />
        <span class="strategy-form__hint">在推荐流中所占坑位比例（0~100）</span>
      </el-form-item>

      <!-- 状态：新建固定草稿，编辑时可切换 -->
      <el-form-item v-if="isCreate" label="状态">
        <el-tag type="warning" size="small">草稿（新建默认草稿态）</el-tag>
      </el-form-item>
      <el-form-item v-else label="状态">
        <el-select v-model="form.status" style="width: 160px">
          <el-option
            v-for="item in STRATEGY_STATUS_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>

      <!-- 参数配置：动态键值对，可增删行 -->
      <el-form-item label="参数配置">
        <div class="strategy-form__params">
          <div v-for="(row, index) in paramRows" :key="index" class="strategy-form__param-row">
            <el-input v-model.trim="row.key" placeholder="参数名（如 recallSize）" maxlength="40" />
            <el-input v-model.trim="row.value" placeholder="参数值" maxlength="120" />
            <el-button
              link
              type="danger"
              :disabled="paramRows.length <= 1"
              @click="removeParamRow(index)"
            >
              删除
            </el-button>
          </div>
          <el-button size="small" @click="addParamRow">添加参数</el-button>
        </div>
      </el-form-item>

      <!-- 权重配置：内嵌 WeightConfig，异常时禁用提交 -->
      <el-form-item label="权重配置">
        <WeightConfig
          v-model:weight="weight"
          :disabled="readonly"
          @valid-change="weightValid = $event"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button
        v-if="!readonly"
        type="primary"
        :loading="submitting"
        :disabled="!weightValid"
        @click="handleSubmit"
      >
        保存
      </el-button>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { BizError } from '@/api/request'
import { createStrategy, updateStrategy } from '@/api/recommend'
import {
  RECOMMEND_SCENES,
  STRATEGY_STATUS_OPTIONS,
  STRATEGY_TYPE_OPTIONS,
  WEIGHT_FEATURE_DEFS,
} from '@/views/recommend/constants'
import type {
  Strategy,
  StrategyPayload,
  StrategyStatus,
  StrategyType,
  WeightConfig as WeightConfigData,
} from '@/views/recommend/types'
import WeightConfig from './WeightConfig.vue'

/**
 * 新建 / 编辑策略抽屉（复用同一表单）：
 * - strategy 为 null 时新建（固定草稿态），否则回显数据编辑
 * - 参数配置为动态键值对行，提交时合并为 Record
 * - 权重配置内嵌 WeightConfig（v-model:weight），权重异常（全 0/总和超限）时禁用提交
 * - readonly 为 true 时整表禁用、隐藏保存按钮（详情查看）
 */
defineOptions({ name: 'StrategyFormDrawer' })

const props = defineProps<{
  /** 编辑目标：null 表示新建 */
  strategy: Strategy | null
  /** 只读模式（详情查看） */
  readonly?: boolean
}>()

const emit = defineEmits<{
  saved: []
}>()

const visible = defineModel<boolean>({ required: true })

const formRef = ref<FormInstance | null>(null)
const submitting = ref(false)

const form = reactive({
  name: '',
  type: '' as StrategyType | '',
  scene: '',
  priority: 50,
  mixRatio: 50,
  status: 'draft' as StrategyStatus,
})

/** 参数配置动态键值对行（提交时合并为 Record，跳过空参数名） */
const paramRows = ref<Array<{ key: string; value: string }>>([{ key: '', value: '' }])

const weight = ref<WeightConfigData>({ items: defaultWeightItems() })
const weightValid = ref(true)

/** 新建时的默认权重：全部特征为 0（WeightConfig 会提示异常，引导用户配置） */
function defaultWeightItems(): WeightConfigData['items'] {
  return WEIGHT_FEATURE_DEFS.map((def) => ({ key: def.key, label: def.label, weight: 0 }))
}

const isCreate = computed(() => !props.strategy)

const drawerTitle = computed(() => {
  if (props.readonly) return `策略详情：${props.strategy?.name ?? ''}`
  return isCreate.value ? '新建策略' : `编辑策略：${props.strategy?.name ?? ''}`
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入策略名称', trigger: 'blur' }],
  type: [{ required: true, message: '请选择策略类型', trigger: 'change' }],
  scene: [{ required: true, message: '请选择适用场景', trigger: 'change' }],
  mixRatio: [
    { required: true, message: '请输入混合比例', trigger: 'blur' },
    { type: 'number', min: 0, max: 100, message: '混合比例须在 0~100 之间', trigger: 'blur' },
  ],
}

// ---------- 打开时初始化 ----------

watch(visible, (open) => {
  if (!open) return
  const strategy = props.strategy
  form.name = strategy?.name ?? ''
  form.type = strategy?.type ?? ''
  form.scene = strategy?.scene ?? ''
  form.priority = strategy?.priority ?? 50
  form.mixRatio = strategy?.mixRatio ?? 50
  form.status = strategy?.status ?? 'draft'
  paramRows.value =
    strategy && Object.keys(strategy.params ?? {}).length > 0
      ? Object.entries(strategy.params).map(([key, value]) => ({ key, value: String(value) }))
      : [{ key: '', value: '' }]
  weight.value = strategy?.weight?.items?.length
    ? { items: strategy.weight.items.map((item) => ({ ...item })) }
    : { items: defaultWeightItems() }
  formRef.value?.clearValidate()
})

function addParamRow(): void {
  paramRows.value.push({ key: '', value: '' })
}

function removeParamRow(index: number): void {
  paramRows.value.splice(index, 1)
}

// ---------- 保存 ----------

async function handleSubmit(): Promise<void> {
  if (!formRef.value) return
  const valid = await formRef.value
    .validate()
    .then(() => true)
    .catch(() => false)
  if (!valid) return
  if (!weightValid.value) {
    ElMessage.error('权重配置异常：全部为 0 或总和超过 100，请调整后再保存')
    return
  }
  // 合并参数键值对：可数字化的值转 number，其余按字符串
  const params: Record<string, string | number> = {}
  for (const row of paramRows.value) {
    if (!row.key) continue
    const num = Number(row.value)
    params[row.key] = row.value !== '' && !Number.isNaN(num) ? num : row.value
  }
  const payload: StrategyPayload = {
    ...(props.strategy ? { id: props.strategy.id } : {}),
    name: form.name,
    type: form.type as StrategyType,
    scene: form.scene,
    priority: form.priority,
    mixRatio: form.mixRatio,
    params,
    weight: { items: weight.value.items.map((item) => ({ ...item })) },
    status: isCreate.value ? 'draft' : form.status,
  }
  submitting.value = true
  try {
    if (isCreate.value) {
      await createStrategy(payload)
      ElMessage.success('策略已创建（草稿态），发布版本后生效')
    } else {
      await updateStrategy(payload)
      ElMessage.success('策略已保存，修改需重新发布版本后才生效')
    }
    visible.value = false
    emit('saved')
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.strategy-form {
  &__hint {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__params {
    width: 100%;
  }

  &__param-row {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 8px;

    .el-input {
      flex: 1;
    }
  }
}
</style>
