<template>
  <div class="bw-panel">
    <!-- 筛选栏 + 新增入口 -->
    <div class="bw-panel__toolbar">
      <el-form inline class="bw-panel__filters" @submit.prevent>
        <el-form-item label="名单类型">
          <el-select
            v-model="filters.type"
            clearable
            placeholder="全部"
            style="width: 130px"
            @change="handleSearch"
          >
            <el-option
              v-for="(meta, key) in BW_TYPE_META"
              :key="key"
              :label="meta.label"
              :value="key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="对象类型">
          <el-select
            v-model="filters.objectType"
            clearable
            placeholder="全部"
            style="width: 130px"
            @change="handleSearch"
          >
            <el-option
              v-for="option in BW_OBJECT_TYPE_OPTIONS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="对象值">
          <el-input
            v-model.trim="filters.objectValue"
            placeholder="对象值模糊搜索"
            clearable
            style="width: 200px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
      <el-button v-if="canOperate" type="primary" @click="openCreate">新增条目</el-button>
    </div>

    <!-- 列表：区块级错误隔离（useBlock） -->
    <el-alert
      v-if="listError"
      type="error"
      :title="listError"
      :closable="false"
      class="bw-panel__error"
    >
      <el-button size="small" type="primary" plain @click="loadList">重试</el-button>
    </el-alert>
    <el-table
      v-else
      v-loading="listLoading"
      :data="filteredRows"
      border
      stripe
      empty-text="暂无名单条目"
    >
      <el-table-column label="类型" width="100" align="center">
        <template #default="{ row }">
          <el-tag :type="BW_TYPE_META[(row as BlackWhiteItem).type]?.tag ?? 'info'" size="small">
            {{ BW_TYPE_META[(row as BlackWhiteItem).type]?.label }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="对象类型" width="100" align="center">
        <template #default="{ row }">
          {{ BW_OBJECT_TYPE_META[(row as BlackWhiteItem).objectType]?.label }}
        </template>
      </el-table-column>
      <el-table-column label="对象值" min-width="160">
        <template #default="{ row }">
          <span class="bw-panel__value">{{ (row as BlackWhiteItem).objectValue }}</span>
        </template>
      </el-table-column>
      <el-table-column label="生效范围" min-width="140">
        <template #default="{ row }">
          {{ (row as BlackWhiteItem).scope === '*' ? '全部场景' : (row as BlackWhiteItem).scope }}
        </template>
      </el-table-column>
      <el-table-column label="有效期" min-width="200">
        <template #default="{ row }">
          <template v-if="(row as BlackWhiteItem).expireTime">
            <el-tag
              v-if="isExpired((row as BlackWhiteItem).expireTime)"
              type="info"
              size="small"
              class="bw-panel__expire-tag"
            >
              已过期
            </el-tag>
            <span>{{ formatDateTime((row as BlackWhiteItem).expireTime) }}</span>
          </template>
          <span v-else>长期有效</span>
        </template>
      </el-table-column>
      <el-table-column label="操作人" prop="operator" width="120" />
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">
          {{ formatDateTime((row as BlackWhiteItem).createTime) }}
        </template>
      </el-table-column>
      <el-table-column v-if="canOperate" label="操作" width="130" align="center" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="openEdit(row as BlackWhiteItem)">
            编辑
          </el-button>
          <el-button link type="danger" size="small" @click="handleRemove(row as BlackWhiteItem)">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增 / 编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="editing ? '编辑名单条目' : '新增名单条目'"
      width="520px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="名单类型" prop="type">
          <el-radio-group v-model="form.type">
            <el-radio v-for="(meta, key) in BW_TYPE_META" :key="key" :value="key">
              {{ meta.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="对象类型" prop="objectType">
          <el-select v-model="form.objectType" style="width: 100%">
            <el-option
              v-for="option in BW_OBJECT_TYPE_OPTIONS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="对象值" prop="objectValue">
          <el-input
            v-model.trim="form.objectValue"
            :placeholder="objectValuePlaceholder"
            maxlength="100"
            @blur="handleConflictCheck"
            @input="conflictResult = null"
          />
          <div class="bw-panel__tip">{{ objectValueHint }}</div>
        </el-form-item>
        <el-form-item label="生效范围">
          <el-select v-model="form.scope" style="width: 100%">
            <el-option
              v-for="scope in BW_SCOPE_OPTIONS"
              :key="scope"
              :label="scope === '*' ? '全部场景' : scope"
              :value="scope"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="有效期至">
          <el-date-picker
            v-model="form.expireTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="不选择则长期有效"
            clearable
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <!-- 冲突预检：同对象不可同时在黑白名单 -->
      <el-alert
        v-if="conflictResult?.conflict"
        type="error"
        :title="conflictResult.message"
        :closable="false"
        show-icon
        class="bw-panel__conflict"
      />
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="saving"
          :disabled="conflictResult?.conflict === true"
          @click="handleSave"
        >
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import dayjs from 'dayjs'
import {
  checkBlackWhiteConflict,
  getBlackWhiteList,
  removeBlackWhiteItem,
  saveBlackWhiteItem,
} from '@/api/recommend'
import { BizError } from '@/api/request'
import {
  BW_OBJECT_TYPE_META,
  BW_OBJECT_TYPE_OPTIONS,
  BW_SCOPE_OPTIONS,
  BW_TYPE_META,
  RECOMMEND_PERMS,
} from '@/views/recommend/constants'
import type {
  BlackWhiteItem,
  BlackWhitePayload,
  BWConflict,
  BWObjectType,
  BWType,
} from '@/views/recommend/types'
import { useBlock } from '@/composables/useBlock'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'

/**
 * 黑白名单面板：条目列表 + 新增/编辑弹窗（内嵌）。
 * 黑名单内容强制不推荐，白名单保底曝光；同一对象不可同时在黑白两侧
 * （保存前 blur/提交前做冲突预检，后端 409 兜底提示）。
 */

defineOptions({ name: 'BlackWhitePanel' })

// ---------- 权限 ----------

const canOperate = computed(() => hasPermission(RECOMMEND_PERMS.operate))

// ---------- 列表（useBlock 查询） ----------

const filters = reactive<{
  type: BWType | ''
  objectType: BWObjectType | ''
  objectValue: string
}>({ type: '', objectType: '', objectValue: '' })

const {
  data: listData,
  loading: listLoading,
  error: listError,
  load: loadList,
} = useBlock<BlackWhiteItem[]>(
  () =>
    getBlackWhiteList({
      type: filters.type || undefined,
      objectType: filters.objectType || undefined,
    }),
  [],
)

/** 对象值模糊过滤（后端只支持 type/objectType，模糊匹配在前端做） */
const filteredRows = computed<BlackWhiteItem[]>(() => {
  const keyword = filters.objectValue.trim().toLowerCase()
  const rows = listData.value ?? []
  if (!keyword) return rows
  return rows.filter((item) => item.objectValue.toLowerCase().includes(keyword))
})

function handleSearch(): void {
  void loadList()
}

function handleReset(): void {
  filters.type = ''
  filters.objectType = ''
  filters.objectValue = ''
  handleSearch()
}

/** 有效期截止早于当前时间即视为已过期 */
function isExpired(expireTime: string | null): boolean {
  if (!expireTime) return false
  return dayjs(expireTime).valueOf() < Date.now()
}

onMounted(() => {
  handleSearch()
})

defineExpose({
  /** 供父组件（推荐管理页刷新按钮）调用 */
  reload: (): void => {
    handleSearch()
  },
})

// ---------- 新增 / 编辑弹窗 ----------

const dialogVisible = ref(false)
const editing = ref<BlackWhiteItem | null>(null)
const formRef = ref<{ validate: () => Promise<void>; resetFields: () => void } | null>(null)

const form = reactive<{
  type: BWType
  objectType: BWObjectType
  objectValue: string
  scope: string
  expireTime: string | null
}>({
  type: 'black',
  objectType: 'content',
  objectValue: '',
  scope: '*',
  expireTime: null,
})

const rules = {
  type: [{ required: true, message: '请选择名单类型', trigger: 'change' }],
  objectType: [{ required: true, message: '请选择对象类型', trigger: 'change' }],
  objectValue: [{ required: true, message: '对象值必填', trigger: 'blur' }],
}

/** 按对象类型提示填写内容（ID 类 / 名称类） */
const objectValuePlaceholder = computed<string>(() => {
  switch (form.objectType) {
    case 'content':
      return '请输入内容 ID'
    case 'user':
      return '请输入用户 ID'
    case 'tag':
      return '请输入标签名'
    case 'category':
      return '请输入分类名'
    default:
      return '请输入对象值'
  }
})

const objectValueHint = computed<string>(() =>
  form.objectType === 'content' || form.objectType === 'user'
    ? '填内容 ID / 用户 ID'
    : '填标签名 / 分类名',
)

function openCreate(): void {
  editing.value = null
  form.type = 'black'
  form.objectType = 'content'
  form.objectValue = ''
  form.scope = '*'
  form.expireTime = null
  conflictResult.value = null
  dialogVisible.value = true
}

function openEdit(item: BlackWhiteItem): void {
  editing.value = item
  form.type = item.type
  form.objectType = item.objectType
  form.objectValue = item.objectValue
  form.scope = item.scope
  form.expireTime = item.expireTime
  conflictResult.value = null
  dialogVisible.value = true
}

// ---------- 冲突检测 ----------

const conflictResult = ref<BWConflict | null>(null)

/** 对象值 blur / 提交前预检：是否已存在于另一侧名单 */
async function handleConflictCheck(): Promise<void> {
  const objectValue = form.objectValue.trim()
  if (!objectValue) {
    conflictResult.value = null
    return
  }
  try {
    conflictResult.value = await checkBlackWhiteConflict({
      objectValue,
      excludeId: editing.value?.id,
    })
  } catch {
    // 预检失败不阻断表单：保存时后端 409 兜底
    conflictResult.value = null
  }
}

// ---------- 保存 ----------

const saving = ref(false)

async function handleSave(): Promise<void> {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  // 提交前强制再做一次冲突检测（内容可能在 blur 后又被修改）
  await handleConflictCheck()
  if (conflictResult.value?.conflict) return

  saving.value = true
  try {
    const payload: BlackWhitePayload = {
      id: editing.value?.id,
      type: form.type,
      objectType: form.objectType,
      objectValue: form.objectValue.trim(),
      scope: form.scope,
      expireTime: form.expireTime || null,
    }
    await saveBlackWhiteItem(payload)
    ElMessage.success(editing.value ? '名单条目已更新' : '名单条目已新增')
    dialogVisible.value = false
    handleSearch()
  } catch (err) {
    // 同对象跨名单冲突（409）等业务错误：展示后端 message
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    saving.value = false
  }
}

// ---------- 删除（敏感操作二次确认） ----------

async function handleRemove(item: BlackWhiteItem): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除${BW_TYPE_META[item.type]?.label ?? '名单'}条目「${item.objectValue}」吗？删除后立即生效。`,
      '删除名单条目确认',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await removeBlackWhiteItem({ id: item.id })
    ElMessage.success('名单条目已删除')
    handleSearch()
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  }
}
</script>

<style scoped lang="scss">
.bw-panel {
  &__toolbar {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 4px;
  }

  &__filters {
    margin-bottom: 0;

    :deep(.el-form-item) {
      margin-bottom: 8px;
    }
  }

  &__error {
    margin-bottom: 12px;
  }

  &__value {
    font-family: var(--el-font-family);
    color: var(--el-text-color-primary);
    word-break: break-all;
  }

  &__expire-tag {
    margin-right: 6px;
  }

  &__tip {
    width: 100%;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-placeholder);
  }

  &__conflict {
    margin-top: 4px;
  }
}
</style>
