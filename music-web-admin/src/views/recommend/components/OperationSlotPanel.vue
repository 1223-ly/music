<template>
  <div class="slot-panel">
    <!-- 筛选区：位置 / 内容类型 / 启用状态 -->
    <el-form inline class="slot-panel__filter" @submit.prevent>
      <el-form-item label="位置">
        <el-select v-model="filters.position" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="item in SLOT_POSITIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="内容类型">
        <el-select v-model="filters.contentType" placeholder="全部" clearable style="width: 130px">
          <el-option
            v-for="item in SLOT_CONTENT_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="启用状态">
        <el-select v-model="filters.enabled" placeholder="全部" style="width: 110px">
          <el-option label="全部" :value="''" />
          <el-option label="启用" :value="true" />
          <el-option label="停用" :value="false" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <!-- 工具条：右上角新增（需 operate 权限） -->
    <div class="slot-panel__toolbar">
      <el-button v-if="canOperate" type="primary" @click="openCreate">新增运营位</el-button>
    </div>

    <!-- 区块错误：单区块隔离，可重试 -->
    <el-alert v-if="error" type="error" :title="error" show-icon closable @close="error = ''">
      <el-button link type="primary" @click="load">点击重试</el-button>
    </el-alert>

    <el-table v-loading="loading" :data="slotsData.list" border stripe>
      <el-table-column label="位置名称" prop="position" min-width="120" />
      <el-table-column label="内容类型" width="100">
        <template #default="{ row }">
          <el-tag
            :type="SLOT_CONTENT_META[(row as OperationSlot).contentType]?.tag ?? 'info'"
            size="small"
          >
            {{
              SLOT_CONTENT_META[(row as OperationSlot).contentType]?.label ??
              (row as OperationSlot).contentType ??
              '-'
            }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="关联内容" min-width="180">
        <template #default="{ row }">
          <span>{{ (row as OperationSlot).contentTitle || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="开始时间" prop="startTime" min-width="160">
        <template #default="{ row }">
          <span>{{ formatDateTime((row as OperationSlot).startTime) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="结束时间" prop="endTime" min-width="160">
        <template #default="{ row }">
          <span>{{ formatDateTime((row as OperationSlot).endTime) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="展示顺序" prop="order" width="90" align="center" />
      <el-table-column label="启用状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="(row as OperationSlot).enabled ? 'success' : 'info'" size="small">
            {{ (row as OperationSlot).enabled ? '启用' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作人" prop="operator" width="90" />
      <el-table-column v-if="canOperate" label="操作" width="190" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row as OperationSlot)">编辑</el-button>
          <el-button
            link
            :type="(row as OperationSlot).enabled ? 'warning' : 'success'"
            @click="handleToggle(row as OperationSlot)"
          >
            {{ (row as OperationSlot).enabled ? '停用' : '启用' }}
          </el-button>
          <el-button link type="danger" @click="handleRemove(row as OperationSlot)">删除</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="没有符合条件的运营位" />
      </template>
    </el-table>

    <!-- 分页 -->
    <div class="slot-panel__pagination">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="slotsData.total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="load"
        @size-change="handleSizeChange"
      />
    </div>

    <!-- 新增/编辑运营位弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="form.id ? '编辑运营位' : '新增运营位'"
      width="560px"
      destroy-on-close
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="90px">
        <el-form-item label="位置" prop="position">
          <el-select v-model="form.position" placeholder="请选择位置" style="width: 100%">
            <el-option v-for="item in SLOT_POSITIONS" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="内容类型" prop="contentType">
          <el-select v-model="form.contentType" placeholder="请选择内容类型" style="width: 100%">
            <el-option
              v-for="item in SLOT_CONTENT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关联内容" prop="contentId">
          <div class="slot-panel__content-row">
            <el-input-number
              v-model="form.contentId"
              :min="1"
              :controls="false"
              placeholder="内容 ID"
              style="width: 160px"
            />
            <el-input v-model.trim="form.contentTitle" placeholder="内容标题" style="flex: 1" />
          </div>
        </el-form-item>
        <el-form-item label="排期" prop="dateRange">
          <el-date-picker
            v-model="form.dateRange"
            type="datetimerange"
            value-format="YYYY-MM-DD HH:mm:ss"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="展示顺序" prop="order">
          <el-input-number
            v-model="form.order"
            :min="1"
            controls-position="right"
            style="width: 160px"
          />
          <span class="slot-panel__order-hint">数值越小越靠前</span>
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="form.enabled" active-text="启用" inactive-text="停用" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { BizError } from '@/api/request'
import { getOperationSlots, removeOperationSlot, saveOperationSlot } from '@/api/recommend'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'
import type { RecommendPageResult } from '@/views/recommend/types'
import type { OperationSlot, SlotContentType } from '@/views/recommend/types'
import {
  RECOMMEND_PERMS,
  SLOT_CONTENT_META,
  SLOT_CONTENT_OPTIONS,
  SLOT_POSITIONS,
} from '@/views/recommend/constants'

/**
 * 运营位管理 Tab：人工坑位的排期配置。
 * - 列表查询走 useBlock（区块级错误隔离）；
 * - 新增/编辑二合一弹窗内嵌本文件；
 * - 保存前做本地排期重叠预检（同位置启用中的条目区间相交则二次确认），
 *   后端 409 冲突时以 BizError.message 提示具体冲突详情。
 */
defineOptions({ name: 'OperationSlotPanel' })

const canOperate = hasPermission(RECOMMEND_PERMS.operate)

// ---------- 列表查询 ----------

const page = ref(1)
const pageSize = ref(10)

const filters = reactive<{
  position: string
  contentType: SlotContentType | ''
  enabled: boolean | ''
}>({
  position: '',
  contentType: '',
  enabled: '',
})

/** 组装查询参数：空值不下发，避免后端按空串过滤 */
function buildQuery(): Record<string, unknown> {
  const query: Record<string, unknown> = { page: page.value, pageSize: pageSize.value }
  if (filters.position) query.position = filters.position
  if (filters.contentType) query.contentType = filters.contentType
  if (filters.enabled !== '') query.enabled = filters.enabled
  return query
}

const {
  data: slotsData,
  loading,
  error,
  load,
} = useBlock<RecommendPageResult<OperationSlot>>(() => getOperationSlots(buildQuery()), {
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
  filters.position = ''
  filters.contentType = ''
  filters.enabled = ''
  page.value = 1
  void load()
}

/** pageSize 变更：回到第 1 页再查 */
function handleSizeChange(): void {
  page.value = 1
  void load()
}

// ---------- 编辑弹窗 ----------

const dialogVisible = ref(false)
const saving = ref(false)
const formRef = ref<FormInstance | null>(null)

/** 弹窗表单：本地 reactive 拷贝，不直接改 props/行数据 */
const form = reactive<{
  id?: number
  position: string
  contentType: SlotContentType
  contentId: number | undefined
  contentTitle: string
  dateRange: [string, string] | undefined
  order: number
  enabled: boolean
}>({
  id: undefined,
  position: SLOT_POSITIONS[0],
  contentType: 'song',
  contentId: undefined,
  contentTitle: '',
  dateRange: undefined,
  order: 1,
  enabled: true,
})

const formRules: FormRules = {
  position: [{ required: true, message: '请选择位置', trigger: 'change' }],
  contentType: [{ required: true, message: '请选择内容类型', trigger: 'change' }],
  contentId: [{ required: true, message: '请填写内容 ID', trigger: 'blur' }],
  contentTitle: [{ required: true, message: '请填写内容标题', trigger: 'blur' }],
  dateRange: [{ required: true, message: '请选择排期时间', trigger: 'change' }],
  order: [{ required: true, message: '请填写展示顺序', trigger: 'blur' }],
}

function resetForm(): void {
  form.id = undefined
  form.position = SLOT_POSITIONS[0]
  form.contentType = 'song'
  form.contentId = undefined
  form.contentTitle = ''
  form.dateRange = undefined
  form.order = 1
  form.enabled = true
  formRef.value?.clearValidate()
}

function openCreate(): void {
  resetForm()
  dialogVisible.value = true
}

/** 编辑：把行数据拷入本地表单（字段容忍 undefined） */
function openEdit(row: OperationSlot): void {
  form.id = row.id
  form.position = row.position ?? SLOT_POSITIONS[0]
  form.contentType = row.contentType ?? 'song'
  form.contentId = row.contentId
  form.contentTitle = row.contentTitle ?? ''
  form.dateRange = row.startTime && row.endTime ? [row.startTime, row.endTime] : undefined
  form.order = row.order ?? 1
  form.enabled = row.enabled ?? true
  dialogVisible.value = true
}

/** 本地排期重叠预检：同位置启用中的条目与本次排期区间相交（闭区间，字符串比较即时间序） */
function hasLocalOverlap(): boolean {
  if (!form.dateRange) return false
  const [start, end] = form.dateRange
  return slotsData.value.list.some((item) => {
    if (item.id === form.id) return false // 编辑自身不算冲突
    if (!item.enabled) return false
    if ((item.position ?? '') !== form.position) return false
    const itemStart = item.startTime ?? ''
    const itemEnd = item.endTime ?? ''
    if (!itemStart || !itemEnd) return false
    return itemStart <= end && start <= itemEnd
  })
}

async function handleSave(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  if (!form.dateRange) return

  // 本地预检：存在排期重叠时二次确认，可取消
  if (hasLocalOverlap()) {
    try {
      await ElMessageBox.confirm(
        '同位置存在启用中的运营位与本次排期重叠，存在排期重叠，仍要保存？',
        '排期冲突提示',
        { type: 'warning', confirmButtonText: '仍要保存', cancelButtonText: '取消' },
      )
    } catch {
      return // 用户取消
    }
  }

  saving.value = true
  try {
    await saveOperationSlot({
      id: form.id,
      position: form.position,
      contentType: form.contentType,
      contentId: form.contentId,
      contentTitle: form.contentTitle,
      startTime: form.dateRange[0],
      endTime: form.dateRange[1],
      order: form.order,
      enabled: form.enabled,
    })
    ElMessage.success(form.id ? '运营位已更新' : '运营位已创建')
    dialogVisible.value = false
    void load()
  } catch (err) {
    // 后端 409 排期冲突时 BizError.message 已含冲突详情，直接展示
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    saving.value = false
  }
}

// ---------- 行操作 ----------

/** 启用/停用切换：confirm 后带全量字段保存（仅改 enabled） */
async function handleToggle(row: OperationSlot): Promise<void> {
  const next = !row.enabled
  const actionText = next ? '启用' : '停用'
  try {
    await ElMessageBox.confirm(`确认要${actionText}该运营位吗？`, '提示', {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await saveOperationSlot({
      id: row.id,
      position: row.position,
      contentType: row.contentType,
      contentId: row.contentId,
      contentTitle: row.contentTitle,
      startTime: row.startTime,
      endTime: row.endTime,
      order: row.order,
      enabled: next,
    })
    ElMessage.success(`${actionText}成功`)
    void load()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

/** 删除：confirm 后调删除接口 */
async function handleRemove(row: OperationSlot): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确认删除运营位「${row.contentTitle ?? row.id}」吗？删除后不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await removeOperationSlot({ id: row.id })
    ElMessage.success('删除成功')
    void load()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}

defineExpose({
  reload: () => load(),
})
</script>

<style scoped lang="scss">
.slot-panel {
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

  &__content-row {
    display: flex;
    gap: 8px;
    width: 100%;
  }

  &__order-hint {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
