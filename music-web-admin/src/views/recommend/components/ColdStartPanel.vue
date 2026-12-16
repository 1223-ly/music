<template>
  <div v-loading="configLoading" class="cold-panel">
    <!-- 区块级加载错误：隔离展示 + 重试 -->
    <el-alert
      v-if="configError"
      type="error"
      :title="configError"
      :closable="false"
      class="cold-panel__error"
    >
      <el-button size="small" type="primary" plain @click="reload">重试</el-button>
    </el-alert>

    <template v-else>
      <!-- 校验结果：列出问题并禁用发布按钮 -->
      <el-alert
        v-if="problems.length > 0"
        type="error"
        title="配置存在以下问题，发布前需修正"
        :closable="false"
        show-icon
        class="cold-panel__error"
      >
        <div v-for="problem in problems" :key="problem" class="cold-panel__problem">
          · {{ problem }}
        </div>
      </el-alert>

      <!-- 1. 新用户冷启动 -->
      <el-card shadow="never" class="cold-panel__card">
        <template #header>
          <div class="cold-panel__card-header">
            <span>新用户冷启动</span>
            <span class="cold-panel__card-desc">无历史行为用户的首日推荐链路</span>
          </div>
        </template>
        <el-form label-width="110px">
          <el-form-item label="默认策略">
            <el-select
              v-model="defaultStrategyIdModel"
              clearable
              placeholder="未采集到兴趣时使用的策略（发布前必配）"
              style="width: 320px"
            >
              <el-option
                v-for="strategy in strategies"
                :key="strategy.id"
                :label="strategy.name"
                :value="strategy.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="探索比例">
            <div class="cold-panel__inline">
              <el-slider
                v-model="form.newUser.exploreRatio"
                :min="0"
                :max="COLD_START_EXPLORE_LIMIT"
                :step="1"
                class="cold-panel__slider"
              />
              <el-input-number
                v-model="form.newUser.exploreRatio"
                :min="0"
                :max="COLD_START_EXPLORE_LIMIT"
                :precision="0"
                controls-position="right"
                style="width: 120px"
              />
              <span class="cold-panel__unit">%</span>
              <span class="cold-panel__hint"
                >随机探索流量占比，上限 {{ COLD_START_EXPLORE_LIMIT }}%</span
              >
            </div>
          </el-form-item>
          <el-form-item label="兴趣引导">
            <el-input
              v-model.trim="form.newUser.interestGuide"
              type="textarea"
              :rows="3"
              maxlength="200"
              show-word-limit
              placeholder="引导文案 / 引导页配置描述（选填）"
            />
          </el-form-item>
        </el-form>
      </el-card>

      <!-- 2. 新歌曲冷启动 -->
      <el-card shadow="never" class="cold-panel__card">
        <template #header>
          <div class="cold-panel__card-header">
            <span>新歌曲冷启动</span>
            <span class="cold-panel__card-desc">新入库歌曲的曝光扶持与流量探索</span>
          </div>
        </template>
        <el-form label-width="110px">
          <el-form-item label="初始曝光策略">
            <el-input
              v-model.trim="form.newSong.initialExposure"
              type="textarea"
              :rows="3"
              maxlength="200"
              show-word-limit
              placeholder="如：首发池保底 500 次曝光（发布前必填）"
            />
          </el-form-item>
          <el-form-item label="探索流量比例">
            <div class="cold-panel__inline">
              <el-slider
                v-model="form.newSong.exploreRatio"
                :min="0"
                :max="COLD_START_EXPLORE_LIMIT"
                :step="1"
                class="cold-panel__slider"
              />
              <el-input-number
                v-model="form.newSong.exploreRatio"
                :min="0"
                :max="COLD_START_EXPLORE_LIMIT"
                :precision="0"
                controls-position="right"
                style="width: 120px"
              />
              <span class="cold-panel__unit">%</span>
              <span class="cold-panel__hint"
                >投入新歌曲探索的流量占比，上限 {{ COLD_START_EXPLORE_LIMIT }}%</span
              >
            </div>
          </el-form-item>
          <el-form-item label="冷启动周期">
            <div class="cold-panel__inline">
              <el-input-number
                v-model="form.newSong.cycleDays"
                :min="1"
                :max="90"
                :precision="0"
                controls-position="right"
                style="width: 120px"
              />
              <span class="cold-panel__unit">天</span>
              <span class="cold-panel__hint">周期结束后歌曲转入常规推荐竞争</span>
            </div>
          </el-form-item>
        </el-form>
      </el-card>

      <!-- 3. 按场景配置 -->
      <el-card shadow="never" class="cold-panel__card">
        <template #header>
          <div class="cold-panel__card-header">
            <span>按场景配置</span>
            <span class="cold-panel__card-desc">分场景指定冷启动策略与坑位分配优先级</span>
          </div>
        </template>
        <div v-for="(row, index) in form.sceneConfigs" :key="index" class="cold-panel__scene-row">
          <el-select v-model="row.scene" placeholder="选择场景" style="width: 180px">
            <el-option
              v-for="scene in RECOMMEND_SCENES"
              :key="scene"
              :label="scene"
              :value="scene"
            />
          </el-select>
          <el-select
            v-model="row.strategyId"
            clearable
            placeholder="关联策略（可清空）"
            style="width: 220px"
            @change="(val: unknown) => normalizeStrategyId(row, val)"
          >
            <el-option
              v-for="strategy in strategies"
              :key="strategy.id"
              :label="strategy.name"
              :value="strategy.id"
            />
          </el-select>
          <div class="cold-panel__inline">
            <el-input-number
              v-model="row.priority"
              :min="0"
              :max="100"
              :precision="0"
              controls-position="right"
              style="width: 120px"
            />
            <span class="cold-panel__unit">优先级</span>
          </div>
          <span v-if="isSceneDuplicate(index)" class="cold-panel__dup">场景重复</span>
          <el-button link type="danger" @click="removeSceneRow(index)">删除</el-button>
        </div>
        <el-button @click="addSceneRow">添加场景配置</el-button>
      </el-card>

      <!-- 底部操作：保存草稿 / 校验 / 发布 -->
      <div v-if="canOperate" class="cold-panel__footer">
        <el-button :loading="saving" @click="handleSaveDraft">保存草稿</el-button>
        <el-button :loading="publishing" @click="handleValidate">校验</el-button>
        <el-button
          type="primary"
          :loading="publishing"
          :disabled="problems.length > 0"
          @click="handlePublish"
        >
          发布
        </el-button>
        <span class="cold-panel__hint"
          >草稿仅保存不生效；发布通过校验后立即生效并记录操作审计。</span
        >
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { getColdStartConfig, getStrategies, saveColdStartConfig } from '@/api/recommend'
import { BizError } from '@/api/request'
import {
  COLD_START_EXPLORE_LIMIT,
  RECOMMEND_PERMS,
  RECOMMEND_SCENES,
} from '@/views/recommend/constants'
import type { ColdStartConfig, ColdStartSceneConfig, Strategy } from '@/views/recommend/types'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'

/**
 * 冷启动配置面板：新用户 / 新歌曲 / 按场景三个配置区块。
 * 前端强校验（探索比例上限、周期下限、默认策略、场景重复）通过后才允许发布；
 * 草稿仅保存，发布走二次确认，成功后重新拉取配置。
 */

defineOptions({ name: 'ColdStartPanel' })

// ---------- 权限 ----------

const canOperate = computed(() => hasPermission(RECOMMEND_PERMS.operate))

// ---------- 配置加载（useBlock） ----------

function emptyConfig(): ColdStartConfig {
  return {
    newUser: { defaultStrategyId: null, exploreRatio: 10, interestGuide: '' },
    newSong: { initialExposure: '', exploreRatio: 10, cycleDays: 7 },
    sceneConfigs: [],
  }
}

const {
  data: configData,
  loading: configLoading,
  error: configError,
  load: loadConfig,
} = useBlock<ColdStartConfig>(() => getColdStartConfig(), emptyConfig())

/** 本地 reactive 表单拷贝：弹窗/表单不直接改接口数据 */
const form = reactive<ColdStartConfig>(emptyConfig())

function applyConfig(config: ColdStartConfig): void {
  form.newUser = { ...config.newUser }
  form.newSong = { ...config.newSong }
  form.sceneConfigs = (config.sceneConfigs ?? []).map((row) => ({ ...row }))
}

/** 供父组件（推荐管理页刷新按钮）与错误重试调用 */
async function reload(): Promise<void> {
  await loadConfig()
  applyConfig(configData.value)
}

onMounted(() => {
  void reload()
  void loadStrategies()
})

defineExpose({
  reload: (): void => {
    void reload()
  },
})

// ---------- 策略选项 ----------

const strategies = ref<Strategy[]>([])

async function loadStrategies(): Promise<void> {
  try {
    const result = await getStrategies({ page: 1, pageSize: 100 })
    strategies.value = result?.list ?? []
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

/** 默认策略下拉：可清空，清空归一化为 null */
const defaultStrategyIdModel = computed<number | null>({
  get: () => form.newUser.defaultStrategyId,
  set: (val) => {
    form.newUser.defaultStrategyId = typeof val === 'number' && val > 0 ? val : null
  },
})

/** 场景行关联策略下拉：可清空，清空归一化为 null */
function normalizeStrategyId(row: ColdStartSceneConfig, val: unknown): void {
  row.strategyId = typeof val === 'number' && val > 0 ? val : null
}

// ---------- 场景配置行 ----------

function addSceneRow(): void {
  form.sceneConfigs.push({
    scene: RECOMMEND_SCENES[0],
    strategyId: null,
    priority: 0,
  })
}

function removeSceneRow(index: number): void {
  form.sceneConfigs.splice(index, 1)
}

/** 同场景出现多于一次时行内标红提示 */
function isSceneDuplicate(index: number): boolean {
  const current = form.sceneConfigs[index]
  if (!current) return false
  return form.sceneConfigs.filter((row) => row.scene === current.scene).length > 1
}

function duplicateSceneNames(): string[] {
  const counts = new Map<string, number>()
  form.sceneConfigs.forEach((row) => {
    counts.set(row.scene, (counts.get(row.scene) ?? 0) + 1)
  })
  return [...counts.entries()].filter(([, count]) => count > 1).map(([scene]) => scene)
}

// ---------- 前端校验 ----------

/** 发布前强校验：探索比例上限 / 周期下限 / 默认策略 / 场景重复 */
const problems = computed<string[]>(() => {
  const list: string[] = []
  if (form.newUser.exploreRatio < 0 || form.newUser.exploreRatio > COLD_START_EXPLORE_LIMIT) {
    list.push(`新用户探索比例须在 0~${COLD_START_EXPLORE_LIMIT} 之间`)
  }
  if (form.newSong.exploreRatio < 0 || form.newSong.exploreRatio > COLD_START_EXPLORE_LIMIT) {
    list.push(`新歌曲探索流量比例须在 0~${COLD_START_EXPLORE_LIMIT} 之间`)
  }
  if (form.newSong.cycleDays < 1) {
    list.push('冷启动周期至少为 1 天')
  }
  if (!form.newUser.defaultStrategyId) {
    list.push('新用户默认策略未配置，发布前必须配置')
  }
  const dups = duplicateSceneNames()
  if (dups.length > 0) {
    list.push(`场景配置存在重复场景：${dups.join('、')}`)
  }
  return list
})

function buildConfig(): ColdStartConfig {
  return {
    newUser: { ...form.newUser, defaultStrategyId: form.newUser.defaultStrategyId ?? null },
    newSong: { ...form.newSong },
    sceneConfigs: form.sceneConfigs.map((row) => ({ ...row, strategyId: row.strategyId ?? null })),
  }
}

// ---------- 保存 / 校验 / 发布 ----------

const saving = ref(false)
const publishing = ref(false)

async function handleSaveDraft(): Promise<void> {
  saving.value = true
  try {
    await saveColdStartConfig({ config: buildConfig(), publish: false })
    ElMessage.success('冷启动配置草稿已保存')
    await reload()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    saving.value = false
  }
}

function handleValidate(): void {
  if (problems.value.length > 0) {
    ElMessage.error(`校验未通过：${problems.value.join('；')}`)
    return
  }
  ElMessage.success('校验通过，配置可以发布')
}

async function handlePublish(): Promise<void> {
  if (problems.value.length > 0) return
  try {
    await ElMessageBox.confirm('发布后立即生效，确认发布？', '发布冷启动配置', {
      type: 'warning',
      confirmButtonText: '确认发布',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  publishing.value = true
  try {
    await saveColdStartConfig({ config: buildConfig(), publish: true })
    ElMessage.success('冷启动配置已发布生效')
    await reload()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    publishing.value = false
  }
}
</script>

<style scoped lang="scss">
.cold-panel {
  &__error {
    margin-bottom: 12px;
  }

  &__problem {
    line-height: 20px;
  }

  &__card {
    margin-bottom: 16px;
  }

  &__card-header {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }

  &__card-desc {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__inline {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    width: 100%;
  }

  &__slider {
    flex: 1;
    max-width: 360px;
  }

  &__unit {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__hint {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__scene-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }

  &__dup {
    font-size: 12px;
    color: var(--el-color-danger);
  }

  &__footer {
    display: flex;
    align-items: center;
    gap: 4px;
    padding-top: 4px;
  }
}
</style>
