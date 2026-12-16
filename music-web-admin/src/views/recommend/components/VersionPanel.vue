<template>
  <div class="version-panel">
    <!-- 策略选择 -->
    <div class="version-panel__toolbar">
      <span class="version-panel__label">目标策略：</span>
      <el-select
        v-model="strategyId"
        class="version-panel__select"
        placeholder="请选择要管理版本的策略"
        filterable
        clearable
        :loading="strategyBlock.loading.value"
      >
        <el-option
          v-for="item in strategyBlock.data.value.list"
          :key="item.id"
          :label="item.name"
          :value="item.id"
        >
          <span>{{ item.name }}</span>
          <span class="version-panel__option-scene">{{ item.scene }}</span>
        </el-option>
      </el-select>
      <el-button :loading="versionBlock.loading.value" @click="reload">刷新</el-button>
    </div>

    <el-alert
      v-if="strategyBlock.error.value"
      type="error"
      :title="`策略列表加载失败：${strategyBlock.error.value}`"
      :closable="false"
      class="version-panel__tip"
    >
      <el-button size="small" @click="strategyBlock.load">重试</el-button>
    </el-alert>

    <template v-if="selectedStrategy">
      <!-- 灰度状态与灰度入口 -->
      <div class="version-panel__gray">
        <div class="version-panel__gray-info">
          <span class="version-panel__gray-title">灰度状态：</span>
          <el-tag v-if="grayMeta" :type="grayMeta.tag" size="small">
            {{ grayMeta.label }}
          </el-tag>
          <span class="version-panel__gray-strategy">
            当前生效版本：{{ selectedStrategy.currentVersion ?? '-' }}
          </span>
        </div>
        <div class="version-panel__gray-actions">
          <el-button
            v-if="isGrayIdle"
            type="warning"
            size="small"
            :disabled="
              !canPublishOperate ||
              !selectedStrategy.currentVersion ||
              !canPublish(selectedStrategy)
            "
            @click="grayDialogVisible = true"
          >
            灰度发布
          </el-button>
          <template v-else>
            <el-button
              type="warning"
              size="small"
              :disabled="!canPublishOperate"
              @click="handleGrayAction('expand')"
            >
              扩大
            </el-button>
            <el-button
              size="small"
              :disabled="!canPublishOperate || selectedStrategy.grayStatus === 'paused'"
              @click="handleGrayAction('pause')"
            >
              暂停
            </el-button>
            <el-button
              type="danger"
              size="small"
              :disabled="!canPublishOperate"
              @click="handleGrayAction('terminate')"
            >
              终止
            </el-button>
            <el-button
              type="success"
              size="small"
              :disabled="!canPublishOperate"
              @click="handleGrayAction('full')"
            >
              全量
            </el-button>
          </template>
        </div>
      </div>
      <el-alert
        v-if="isGrayIdle && !canPublishOperate"
        type="info"
        :title="'灰度发布需要 recommend:publish 权限，当前账号无权操作。'"
        :closable="false"
        class="version-panel__tip"
      />

      <!-- 对比基准提示 -->
      <el-alert
        v-if="baseline"
        type="info"
        :title="`对比基准：${baseline.versionNo}。请点击另一版本操作列的「对比」完成对比；点击当前基准的「对比」可取消。`"
        :closable="false"
        class="version-panel__tip"
      >
        <el-button size="small" text type="primary" @click="baseline = null">取消基准</el-button>
      </el-alert>

      <!-- 版本列表 -->
      <el-alert
        v-if="versionBlock.error.value"
        type="error"
        :title="`版本列表加载失败：${versionBlock.error.value}`"
        :closable="false"
        class="version-panel__tip"
      >
        <el-button size="small" @click="versionBlock.load">重试</el-button>
      </el-alert>

      <el-table
        v-else
        v-loading="versionBlock.loading.value"
        :data="versionBlock.data.value"
        border
        size="small"
      >
        <el-table-column prop="versionNo" label="版本号" width="90" />
        <el-table-column
          prop="strategyName"
          label="策略名称"
          min-width="160"
          show-overflow-tooltip
        />
        <el-table-column
          prop="paramSummary"
          label="参数摘要"
          min-width="220"
          show-overflow-tooltip
        />
        <el-table-column prop="modifier" label="修改人" width="110" />
        <el-table-column label="创建时间" width="160">
          <template #default="{ row }">
            {{ formatDateTime((row as StrategyVersion).createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="生效时间" width="160">
          <template #default="{ row }">
            {{ formatDateTime((row as StrategyVersion).effectiveTime) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag
              v-if="statusMeta(row as StrategyVersion)"
              :type="statusMeta(row as StrategyVersion)?.tag"
              size="small"
            >
              {{ statusMeta(row as StrategyVersion)?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              link
              type="primary"
              size="small"
              @click="handleCompare(row as StrategyVersion)"
            >
              对比
            </el-button>
            <el-button
              v-if="(row as StrategyVersion).status === 'draft' && canPublishOperate"
              link
              type="success"
              size="small"
              @click="handlePublish(row as StrategyVersion)"
            >
              发布
            </el-button>
            <el-button
              v-if="canRollbackTarget(row as StrategyVersion) && canPublishOperate"
              link
              type="warning"
              size="small"
              @click="openRollback(row as StrategyVersion)"
            >
              回滚
            </el-button>
            <el-button
              v-if="canOperate"
              link
              type="primary"
              size="small"
              @click="handleCopy(row as StrategyVersion)"
            >
              复制
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty
            :description="strategyId ? '该策略暂无版本记录' : '请先选择策略'"
            :image-size="60"
          />
        </template>
      </el-table>
    </template>
    <el-empty
      v-else-if="!strategyBlock.loading.value"
      description="请先选择策略以查看版本与灰度状态"
      :image-size="80"
    />

    <!-- 版本对比 -->
    <VersionCompareDialog v-model="compareVisible" :from-id="compareFromId" :to-id="compareToId" />

    <!-- 灰度发布 -->
    <GrayReleaseDialog
      v-model="grayDialogVisible"
      :strategy="selectedStrategy"
      @released="reload"
    />

    <!-- 回滚确认 -->
    <RollbackDialog
      v-model="rollbackVisible"
      :strategy="selectedStrategy"
      :target-version="rollbackTarget"
      @rolled-back="reload"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  copyVersion,
  getStrategies,
  getVersions,
  grayAction,
  publishVersion,
} from '@/api/recommend'
import { BizError } from '@/api/request'
import {
  GRAY_STATUS_META,
  RECOMMEND_PERMS,
  VERSION_STATUS_META,
  canPublish,
} from '@/views/recommend/constants'
import type {
  GrayStatus,
  RecommendPageResult,
  Strategy,
  StrategyVersion,
  VersionStatus,
} from '@/views/recommend/types'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'
import VersionCompareDialog from './VersionCompareDialog.vue'
import GrayReleaseDialog from './GrayReleaseDialog.vue'
import RollbackDialog from './RollbackDialog.vue'

/**
 * 版本与发布面板：按策略查看版本列表，支持版本对比、发布、回滚、复制，
 * 以及灰度发布与灰度操作（扩大/暂停/终止/全量）。
 * 所有发布类操作均需 recommend:publish 权限并二次确认。
 */
defineOptions({ name: 'VersionPanel' })

const LAST_STRATEGY_KEY = 'recommend:lastStrategyId'

// ---------- 策略选择 ----------

const strategyBlock = useBlock<RecommendPageResult<Strategy>>(
  () => getStrategies({ page: 1, pageSize: 100 }),
  { list: [], total: 0, page: 1, pageSize: 100 },
)

const strategyId = ref<number | null>(null)

const selectedStrategy = computed<Strategy | null>(
  () => strategyBlock.data.value.list.find((item) => item.id === strategyId.value) ?? null,
)

/** 初始化：拉取策略全量，并按 localStorage 记录预选上次操作的策略 */
async function init(): Promise<void> {
  await strategyBlock.load()
  const saved = localStorage.getItem(LAST_STRATEGY_KEY)
  const savedId = saved !== null ? Number(saved) : Number.NaN
  if (
    Number.isInteger(savedId) &&
    strategyBlock.data.value.list.some((item) => item.id === savedId)
  ) {
    strategyId.value = savedId
  }
}

// ---------- 版本列表 ----------

const versionBlock = useBlock<StrategyVersion[]>(
  () => getVersions({ strategyId: strategyId.value }),
  [],
)

watch(strategyId, (value) => {
  baseline.value = null
  if (value === null) {
    versionBlock.data.value = []
    return
  }
  void versionBlock.load()
})

/** 版本状态元信息（插槽行需容忍未匹配状态） */
function statusMeta(
  row: StrategyVersion,
): { label: string; tag: 'success' | 'primary' | 'warning' | 'info' } | null {
  return VERSION_STATUS_META[row.status as VersionStatus] ?? null
}

/** 是否可作为回滚目标：草稿不可回滚，当前版本无需回滚 */
function canRollbackTarget(row: StrategyVersion): boolean {
  return row.status === 'published' || row.status === 'archived'
}

// ---------- 版本对比 ----------

const baseline = ref<StrategyVersion | null>(null)
const compareVisible = ref(false)
const compareFromId = ref<number | null>(null)
const compareToId = ref<number | null>(null)

watch(compareVisible, (open) => {
  if (!open) baseline.value = null
})

/**
 * 对比流程：第一次点击记录基准版本（须非草稿），
 * 再点另一版本的「对比」打开对比弹窗（from = 早创建，to = 晚创建）。
 */
function handleCompare(row: StrategyVersion): void {
  if (!baseline.value) {
    if (row.status === 'draft') {
      ElMessage.warning('请先选择一个非草稿版本作为对比基准')
      return
    }
    baseline.value = row
    ElMessage.info(`已选择基准版本 ${row.versionNo}，请点击另一版本的「对比」完成对比`)
    return
  }
  if (row.id === baseline.value.id) {
    baseline.value = null
    return
  }
  const [from, to] = [baseline.value, row].sort((a, b) => a.createTime.localeCompare(b.createTime))
  if (!from || !to) return
  compareFromId.value = from.id
  compareToId.value = to.id
  compareVisible.value = true
}

// ---------- 发布 / 复制 / 回滚 ----------

const canPublishOperate = hasPermission(RECOMMEND_PERMS.publish)
const canOperate = hasPermission(RECOMMEND_PERMS.operate)

/** 发布草稿版本（二次确认后发布生效） */
async function handlePublish(version: StrategyVersion): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确认发布版本 ${version.versionNo}？发布后将立即对所有用户生效，原当前版本将归档。`,
      '发布确认',
      { type: 'warning', confirmButtonText: '确认发布', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await publishVersion({ id: version.id })
    ElMessage.success(`版本 ${version.versionNo} 已发布生效`)
    await reload()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

/** 复制历史版本为新草稿（二次确认） */
async function handleCopy(version: StrategyVersion): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确认复制版本 ${version.versionNo} 为新草稿？复制后可编辑参数再发布。`,
      '复制确认',
      { type: 'info', confirmButtonText: '确认复制', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    const draft = await copyVersion({ id: version.id })
    ElMessage.success(`已复制为草稿版本 ${draft.versionNo}`)
    await reload()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

const rollbackVisible = ref(false)
const rollbackTarget = ref<StrategyVersion | null>(null)

function openRollback(version: StrategyVersion): void {
  rollbackTarget.value = version
  rollbackVisible.value = true
}

// ---------- 灰度状态与灰度操作 ----------

const grayMeta = computed(() => {
  const strategy = selectedStrategy.value
  if (!strategy) return null
  return GRAY_STATUS_META[strategy.grayStatus as GrayStatus] ?? null
})

/** 未在灰度（none/full）时可发起新的灰度发布 */
const isGrayIdle = computed(() => {
  const status = selectedStrategy.value?.grayStatus
  return status === 'none' || status === 'full'
})

const grayDialogVisible = ref(false)

/** 灰度操作（扩大/暂停/终止/全量）：全部二次确认；扩大需输入目标比例 */
async function handleGrayAction(action: 'expand' | 'pause' | 'terminate' | 'full'): Promise<void> {
  const strategy = selectedStrategy.value
  if (!strategy) return
  let ratio: number | undefined
  if (action === 'expand') {
    let input: string | undefined
    try {
      const { value } = await ElMessageBox.prompt(
        '请输入扩大后的灰度比例（0~100 的整数）',
        '灰度扩大',
        {
          type: 'warning',
          confirmButtonText: '确认扩大',
          cancelButtonText: '取消',
          inputPattern: /^(100|[1-9]?\d)$/,
          inputErrorMessage: '请输入 0~100 的整数',
          inputPlaceholder: '如：30',
        },
      )
      input = value
    } catch {
      return
    }
    ratio = Number(input)
  } else {
    const textMap: Record<Exclude<typeof action, 'expand'>, string> = {
      pause: '确认暂停灰度放量？暂停期间灰度分群保持当前配置，不再扩大。',
      terminate: '确认终止灰度？终止后灰度分群将恢复当前生效版本的全量配置。',
      full: '确认全量发布？全量后该策略对所有用户生效，灰度结束。',
    }
    try {
      await ElMessageBox.confirm(textMap[action], '灰度操作确认', {
        type: action === 'terminate' ? 'warning' : 'info',
        confirmButtonText: '确认',
        cancelButtonText: '取消',
      })
    } catch {
      return
    }
  }
  try {
    await grayAction({ strategyId: strategy.id, action, ratio })
    ElMessage.success('灰度操作成功')
    await reload()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

// ---------- 对外暴露 ----------

/** 刷新策略与版本数据（父级 Tab 刷新按钮 / 变更成功后调用） */
async function reload(): Promise<void> {
  await Promise.all([
    strategyBlock.load(),
    strategyId.value !== null ? versionBlock.load() : Promise.resolve(),
  ])
}

defineExpose({ reload })

onMounted(() => {
  void init()
})
</script>

<style scoped lang="scss">
.version-panel {
  &__toolbar {
    display: flex;
    gap: 10px;
    align-items: center;
    margin-bottom: 12px;
  }

  &__label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__select {
    width: 320px;
  }

  &__option-scene {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__tip {
    margin-bottom: 12px;
  }

  &__gray {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    margin-bottom: 12px;
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__gray-info {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  &__gray-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__gray-strategy {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__gray-actions {
    display: flex;
    gap: 8px;
  }
}
</style>
