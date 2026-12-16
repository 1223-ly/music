<template>
  <div class="strategy-panel">
    <!-- 顶部筛选：名称 / 类型 / 状态 + 查询/重置 -->
    <el-form inline class="strategy-panel__filters" @submit.prevent>
      <el-form-item label="策略名称">
        <el-input
          v-model.trim="filter.name"
          placeholder="按策略名称模糊查询"
          clearable
          maxlength="60"
          style="width: 200px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
      </el-form-item>
      <el-form-item label="策略类型">
        <el-select
          v-model="filter.type"
          placeholder="全部类型"
          clearable
          style="width: 150px"
          @change="handleSearch"
        >
          <el-option
            v-for="item in STRATEGY_TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select
          v-model="filter.status"
          placeholder="全部状态"
          clearable
          style="width: 130px"
          @change="handleSearch"
        >
          <el-option
            v-for="item in STRATEGY_STATUS_OPTIONS"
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

    <!-- 工具栏：右上角新建策略 + 操作记录 -->
    <div class="strategy-panel__toolbar">
      <div class="strategy-panel__actions">
        <el-button v-if="canView" @click="logVisible = true">操作记录</el-button>
        <el-button v-if="canOperate" type="primary" @click="openCreate">新建策略</el-button>
      </div>
    </div>

    <!-- 区块级错误隔离：加载失败仅本区块提示，点击重试 -->
    <div
      v-if="error"
      class="strategy-panel__error"
      role="button"
      tabindex="0"
      @click="handleSearch"
    >
      加载失败，点击重试
    </div>
    <el-table v-else v-loading="loading" :data="strategyPage.list">
      <el-table-column prop="id" label="策略ID" width="80" />
      <el-table-column prop="name" label="策略名称" min-width="150" show-overflow-tooltip />
      <el-table-column label="策略类型" width="100">
        <template #default="{ row }">
          <el-tag :type="typeMetaOf(row)?.tag ?? 'info'" size="small">
            {{ typeMetaOf(row)?.label ?? (row as Strategy)?.type ?? '-' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="statusMetaOf(row)?.tag ?? 'info'" size="small">
            {{ statusMetaOf(row)?.label ?? (row as Strategy)?.status ?? '-' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="当前版本" width="90">
        <template #default="{ row }">{{ (row as Strategy)?.currentVersion ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="灰度状态" width="100">
        <template #default="{ row }">
          <el-tag :type="grayMetaOf(row)?.tag ?? 'info'" size="small">
            {{ grayMetaOf(row)?.label ?? (row as Strategy)?.grayStatus ?? '-' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="最近生效时间" width="160">
        <template #default="{ row }">{{
          formatDateTime((row as Strategy)?.lastEffectiveTime)
        }}</template>
      </el-table-column>
      <el-table-column prop="modifier" label="修改人" width="100" />
      <el-table-column prop="updateTime" label="更新时间" width="160" />
      <el-table-column label="操作" width="310" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDetail(asStrategy(row))">详情</el-button>
          <el-button v-if="canOperate" link type="primary" @click="openEdit(asStrategy(row))">
            编辑
          </el-button>
          <el-button link type="primary" @click="openWeight(asStrategy(row))">权重配置</el-button>
          <el-button
            v-if="canPublish"
            link
            :type="(row as Strategy)?.status === 'enabled' ? 'warning' : 'success'"
            @click="toggleStatus(asStrategy(row))"
          >
            {{ (row as Strategy)?.status === 'enabled' ? '停用' : '启用' }}
          </el-button>
          <el-button link type="primary" @click="hintVersions(asStrategy(row))">版本管理</el-button>
          <el-button v-if="canOperate" link type="danger" @click="handleRemove(asStrategy(row))">
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无策略数据" />
      </template>
    </el-table>

    <!-- 分页：change 时重新查询 -->
    <div class="strategy-panel__pagination">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="strategyPage.total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="handlePageChange"
        @size-change="handlePageSizeChange"
      />
    </div>

    <!-- 新建/编辑/详情抽屉（详情为只读） -->
    <StrategyFormDrawer
      v-model="drawerVisible"
      :strategy="editingStrategy"
      :readonly="drawerReadonly"
      @saved="handleSaved"
    />

    <!-- 权重配置弹窗层 -->
    <el-dialog
      v-model="weightVisible"
      :title="`权重配置：${weightStrategy?.name ?? ''}`"
      width="640px"
      :close-on-click-modal="false"
    >
      <div
        v-if="weightError"
        class="strategy-panel__error"
        role="button"
        tabindex="0"
        @click="loadWeight"
      >
        加载失败，点击重试
      </div>
      <template v-else>
        <div v-loading="weightLoading">
          <WeightConfig v-model:weight="weightDraft" @valid-change="weightValid = $event" />
        </div>
        <p class="strategy-panel__hint">
          仅草稿/停用策略可保存权重；总和超过 {{ WEIGHT_TOTAL_LIMIT }} 或全部为 0 时后端将拒绝保存。
        </p>
      </template>
      <template #footer>
        <el-button @click="weightVisible = false">取消</el-button>
        <el-button
          v-if="canOperate"
          type="primary"
          :loading="weightSaving"
          :disabled="!weightValid || weightLoading"
          @click="saveWeight"
        >
          保存
        </el-button>
      </template>
    </el-dialog>

    <!-- 操作记录弹窗 -->
    <OperationLogDialog v-model="logVisible" />
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { BizError } from '@/api/request'
import {
  disableStrategy,
  enableStrategy,
  getStrategies,
  getWeights,
  removeStrategy,
  saveWeights,
} from '@/api/recommend'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'
import {
  GRAY_STATUS_META,
  RECOMMEND_PERMS,
  STRATEGY_STATUS_META,
  STRATEGY_STATUS_OPTIONS,
  STRATEGY_TYPE_META,
  STRATEGY_TYPE_OPTIONS,
  WEIGHT_TOTAL_LIMIT,
} from '@/views/recommend/constants'
import type {
  RecommendPageResult,
  Strategy,
  StrategyQuery,
  StrategyStatus,
  StrategyType,
  WeightConfig as WeightConfigData,
} from '@/views/recommend/types'
import OperationLogDialog from './OperationLogDialog.vue'
import StrategyFormDrawer from './StrategyFormDrawer.vue'
import WeightConfig from './WeightConfig.vue'

/**
 * 策略管理 Tab 主面板：
 * - 筛选（名称/类型/状态）+ 分页列表 + 新建/编辑/详情抽屉
 * - 启用/停用/删除为敏感操作，ElMessageBox 二次确认后调用接口
 * - 权重配置：面板内弹窗层加载当前权重并保存（仅草稿/停用可保存，由后端校验）
 * - 版本管理：提示切换到「版本与发布」Tab，并把策略 ID 写入
 *   localStorage('recommend:lastStrategyId') 供 VersionPanel 初始化选中策略
 * - 操作记录：打开 OperationLogDialog（分页审计日志）
 */
defineOptions({ name: 'StrategyPanel' })

const canOperate = computed(() => hasPermission(RECOMMEND_PERMS.operate))
const canPublish = computed(() => hasPermission(RECOMMEND_PERMS.publish))
const canView = computed(() => hasPermission(RECOMMEND_PERMS.view))

// ---------- 查询（useBlock：失败区块内展示"加载失败，点击重试"） ----------

const filter = reactive<{ name: string; type: StrategyType | ''; status: StrategyStatus | '' }>({
  name: '',
  type: '',
  status: '',
})
const page = ref(1)
const pageSize = ref(10)

const {
  data: strategyPage,
  loading,
  error,
  load,
} = useBlock<RecommendPageResult<Strategy>>(
  () =>
    getStrategies({
      page: page.value,
      pageSize: pageSize.value,
      name: filter.name || undefined,
      type: filter.type || undefined,
      status: filter.status || undefined,
    } as StrategyQuery),
  { list: [], total: 0, page: 1, pageSize: 10 },
)

/** 查询/筛选后回到第 1 页 */
function handleSearch(): void {
  page.value = 1
  void load()
}

function handleReset(): void {
  filter.name = ''
  filter.type = ''
  filter.status = ''
  page.value = 1
  void load()
}

function handlePageChange(): void {
  void load()
}

function handlePageSizeChange(): void {
  page.value = 1
  void load()
}

onMounted(() => {
  void load()
})

// ---------- 行展示辅助（DefaultRow 容忍字段 undefined） ----------

type TypeMeta = { label: string; tag: 'primary' | 'success' | 'warning' | 'info' | 'danger' }
type StatusMeta = { label: string; tag: 'success' | 'info' | 'warning' }
type GrayMeta = { label: string; tag: 'success' | 'info' | 'warning' | 'danger' }

function asStrategy(row: unknown): Strategy {
  return row as Strategy
}

function typeMetaOf(row: unknown): TypeMeta | undefined {
  return STRATEGY_TYPE_META[asStrategy(row)?.type]
}

function statusMetaOf(row: unknown): StatusMeta | undefined {
  return STRATEGY_STATUS_META[asStrategy(row)?.status]
}

function grayMetaOf(row: unknown): GrayMeta | undefined {
  return GRAY_STATUS_META[asStrategy(row)?.grayStatus]
}

// ---------- 抽屉（新建/编辑/详情） ----------

const drawerVisible = ref(false)
const drawerReadonly = ref(false)
const editingStrategy = ref<Strategy | null>(null)

function openCreate(): void {
  editingStrategy.value = null
  drawerReadonly.value = false
  drawerVisible.value = true
}

function openEdit(strategy: Strategy): void {
  editingStrategy.value = strategy
  drawerReadonly.value = false
  drawerVisible.value = true
}

function openDetail(strategy: Strategy): void {
  editingStrategy.value = strategy
  drawerReadonly.value = true
  drawerVisible.value = true
}

function handleSaved(): void {
  void load()
}

// ---------- 敏感操作：启用/停用/删除（二次确认） ----------

async function toggleStatus(strategy: Strategy): Promise<void> {
  const disabling = strategy.status === 'enabled'
  const action = disabling ? '停用' : '启用'
  try {
    await ElMessageBox.confirm(
      `确定要${action}策略「${strategy.name}」吗？${
        disabling ? '停用后该策略不再参与推荐排序。' : '启用前将校验权重配置，异常将被拒绝。'
      }`,
      `${action}确认`,
      { type: 'warning', confirmButtonText: action, cancelButtonText: '取消' },
    )
  } catch {
    return // 用户取消
  }
  try {
    await (disabling ? disableStrategy({ id: strategy.id }) : enableStrategy({ id: strategy.id }))
    ElMessage.success(`${action}成功`)
    void load()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

async function handleRemove(strategy: Strategy): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定要删除策略「${strategy.name}」吗？删除后不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return // 用户取消
  }
  try {
    await removeStrategy({ id: strategy.id })
    ElMessage.success('删除成功')
    void load()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

/** 版本管理入口：记录策略 ID 并提示切换 Tab（VersionPanel 读取该 key 初始化选中策略） */
function hintVersions(strategy: Strategy): void {
  try {
    localStorage.setItem('recommend:lastStrategyId', String(strategy.id))
  } catch {
    // localStorage 不可用时忽略，不影响提示
  }
  ElMessage.info('请切换到「版本与发布」Tab 查看版本')
}

// ---------- 权重配置弹窗层 ----------

const weightVisible = ref(false)
const weightStrategy = ref<Strategy | null>(null)
const weightDraft = ref<WeightConfigData>({ items: [] })
const weightValid = ref(true)
const weightLoading = ref(false)
const weightError = ref('')
const weightSaving = ref(false)

async function loadWeight(): Promise<void> {
  if (!weightStrategy.value) return
  weightLoading.value = true
  weightError.value = ''
  try {
    weightDraft.value = await getWeights({ id: weightStrategy.value.id })
  } catch (err) {
    weightError.value = err instanceof BizError ? err.message : '加载失败，点击重试'
  } finally {
    weightLoading.value = false
  }
}

function openWeight(strategy: Strategy): void {
  weightStrategy.value = strategy
  weightDraft.value = { items: [] }
  weightValid.value = true
  weightVisible.value = true
  void loadWeight()
}

async function saveWeight(): Promise<void> {
  if (!weightStrategy.value) return
  weightSaving.value = true
  try {
    weightDraft.value = await saveWeights({
      id: weightStrategy.value.id,
      weight: weightDraft.value,
    })
    ElMessage.success('权重配置已保存')
    weightVisible.value = false
    void load()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    weightSaving.value = false
  }
}

// ---------- 操作记录 ----------

const logVisible = ref(false)

defineExpose({
  reload: (): void => {
    void load()
  },
  openCreate,
})
</script>
<style scoped lang="scss">
.strategy-panel {
  &__filters {
    margin-bottom: 4px;
  }

  &__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__actions {
    display: flex;
    gap: 8px;
  }

  &__error {
    padding: 48px 0;
    font-size: 14px;
    color: var(--el-color-danger);
    text-align: center;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__pagination {
    display: flex;
    justify-content: flex-end;
    margin-top: 12px;
  }

  &__hint {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
