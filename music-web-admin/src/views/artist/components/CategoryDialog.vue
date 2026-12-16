<template>
  <el-dialog
    v-model="visible"
    title="歌手分类管理"
    width="860px"
    :close-on-click-modal="false"
  >
    <!-- 新增 / 编辑表单（编辑时回显并高亮对应行） -->
    <el-form :model="form" inline class="category__form" @submit.prevent>
      <el-form-item :label="editingId === null ? '新增分类' : '编辑分类'">
        <el-input
          v-model.trim="form.name"
          placeholder="分类名称"
          maxlength="20"
          style="width: 180px"
        />
      </el-form-item>
      <el-form-item label="排序">
        <el-input-number v-model="form.sort" :min="1" :max="999" controls-position="right" style="width: 110px" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model.trim="form.remark" placeholder="选填" maxlength="60" style="width: 180px" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="saving" @click="handleSave">
          {{ editingId === null ? '添加' : '保存修改' }}
        </el-button>
        <el-button v-if="editingId !== null" @click="resetForm">取消编辑</el-button>
      </el-form-item>
    </el-form>

    <div class="category__toolbar">
      <el-alert
        type="info"
        :closable="false"
        class="category__tip"
        title="排序值越小越靠前；被引用的分类不可删除，可改为禁用。"
      />
      <el-button size="small" :icon="Refresh" @click="load">刷新</el-button>
    </div>

    <el-table
      v-loading="loading"
      :data="list"
      border
      size="small"
      :row-class-name="({ row }) => (row.id === editingId ? 'category__row--editing' : '')"
    >
      <el-table-column prop="name" label="分类名称" min-width="140" />
      <el-table-column label="排序" width="150">
        <template #default="{ row }">
          <el-input-number
            :model-value="row.sort"
            :min="1"
            :max="999"
            size="small"
            controls-position="right"
            style="width: 110px"
            @change="(value: number | undefined) => handleSortChange(row as ArtistCategory, value)"
          />
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 'enabled' ? 'success' : 'info'" size="small">
            {{ row.status === 'enabled' ? '启用' : '已禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="启用 / 禁用" width="100" align="center">
        <template #default="{ row }">
          <el-switch
            :model-value="row.status === 'enabled'"
            size="small"
            @change="() => handleToggle(row as ArtistCategory)"
          />
        </template>
      </el-table-column>
      <el-table-column label="引用歌手数" width="110" align="center">
        <template #default="{ row }">
          <el-tag v-if="(row.artistCount ?? 0) > 0" type="warning" size="small" effect="plain">
            {{ row.artistCount }} 位
          </el-tag>
          <span v-else class="category__muted">0</span>
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">{{ row.remark || '—' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="130" align="center">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="startEdit(row as ArtistCategory)">
            编辑
          </el-button>
          <!-- 被引用时不置灰（置灰无法承载提示），点击后弹窗说明影响范围 -->
          <el-button link type="danger" size="small" @click="handleDelete(row as ArtistCategory)">
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无分类，可在上方表单中添加" :image-size="70" />
      </template>
    </el-table>

    <template #footer>
      <el-button type="primary" @click="visible = false">完成</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { getCategories, removeCategory, saveCategory, updateCategory } from '@/api/artist'
import type { ArtistCategory } from '@/views/artist/types'
import { confirmed, errorText } from '@/views/artist/utils'

/**
 * 分类管理弹窗：新增、编辑、启用 / 禁用、行内排序、删除歌手分类。
 * 影响范围规则：
 * - 禁用：被 N 位歌手引用时确认框中明示；禁用后存量歌手保留展示，但不可再为新歌手选择
 * - 删除：被引用时直接拦截（需先在歌手资料中解除引用）；未引用才允许删除
 * 任何变更后 emit('changed')，父组件据此刷新筛选区 / 表单的分类下拉。
 */
const visible = defineModel<boolean>({ required: true })

const emit = defineEmits<{
  /** 分类发生任何变更（新增 / 编辑 / 启停 / 排序 / 删除） */
  changed: []
}>()

const loading = ref(false)
const list = ref<ArtistCategory[]>([])

const saving = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  name: '',
  sort: 1,
  remark: '',
})

watch(visible, (open) => {
  if (!open) return
  resetForm()
  void load()
})

async function load(): Promise<void> {
  loading.value = true
  try {
    const res = (await getCategories()) as ArtistCategory[]
    list.value = [...res].sort((a, b) => a.sort - b.sort)
  } catch (err) {
    ElMessage.error(errorText(err))
    list.value = []
  } finally {
    loading.value = false
  }
}

function resetForm(): void {
  editingId.value = null
  const maxSort = Math.max(0, ...list.value.map((item) => item.sort))
  form.name = ''
  form.sort = maxSort + 1
  form.remark = ''
}

function startEdit(item: ArtistCategory): void {
  editingId.value = item.id
  form.name = item.name
  form.sort = item.sort
  form.remark = item.remark
}

/** 客户端预校验：名称非空、不重名（服务端同样校验兜底） */
function validate(): string | null {
  const name = form.name.trim()
  if (!name) return '请输入分类名称'
  if (list.value.some((item) => item.name === name && item.id !== editingId.value)) {
    return `分类「${name}」已存在`
  }
  return null
}

async function handleSave(): Promise<void> {
  const error = validate()
  if (error) {
    ElMessage.warning(error)
    return
  }
  saving.value = true
  try {
    const payload = { name: form.name.trim(), sort: form.sort, remark: form.remark.trim() }
    if (editingId.value === null) {
      await saveCategory(payload)
      ElMessage.success('分类已新增')
    } else {
      await updateCategory(editingId.value, payload)
      ElMessage.success('分类已更新，歌手列表中的分类名将同步刷新')
    }
    resetForm()
    await load()
    emit('changed')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    saving.value = false
  }
}

/** 启用 / 禁用：禁用被引用的分类时，确认框中明示影响范围 */
async function handleToggle(item: ArtistCategory): Promise<void> {
  const disabling = item.status === 'enabled'
  if (disabling) {
    const count = item.artistCount ?? 0
    const ok = await confirmed(
      count > 0
        ? `分类「${item.name}」当前被 ${count} 位歌手引用。禁用后：已有歌手保留该分类展示，但不可再为新歌手选择，筛选中标注"已停用"。确定禁用吗？`
        : `分类「${item.name}」当前未被任何歌手引用，确定禁用吗？`,
      '禁用分类确认',
      '确定禁用',
    )
    if (!ok) return
  }
  try {
    await updateCategory(item.id, { status: disabling ? 'disabled' : 'enabled' })
    ElMessage.success(disabling ? '分类已禁用' : '分类已启用')
    await load()
    emit('changed')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

/** 行内排序：修改即保存，保存后按排序值重新排列 */
async function handleSortChange(item: ArtistCategory, sort: number | undefined): Promise<void> {
  if (sort === undefined || sort === item.sort) return
  try {
    await updateCategory(item.id, { sort })
    ElMessage.success(`「${item.name}」排序已更新为 ${sort}`)
    await load()
    emit('changed')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

async function handleDelete(item: ArtistCategory): Promise<void> {
  const count = item.artistCount ?? 0
  // 被引用时拦截并提示影响范围（服务端同样拦截）
  if (count > 0) {
    ElMessage.warning(
      `分类「${item.name}」被 ${count} 位歌手引用，无法删除。请先在歌手资料中解除引用，或改为禁用该分类`,
    )
    return
  }
  const ok = await confirmed(
    `确定删除分类「${item.name}」吗？删除后不可恢复。`,
    '删除分类确认',
    '确定删除',
  )
  if (!ok) return
  try {
    await removeCategory(item.id)
    ElMessage.success('分类已删除')
    if (editingId.value === item.id) resetForm()
    await load()
    emit('changed')
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}
</script>
<style scoped lang="scss">
.category {
  &__form {
    padding: 12px 12px 0;
    margin-bottom: 12px;
    background: var(--el-fill-color-light);
    border-radius: 6px;

    // 行内表单项默认 18px 下边距，这里收紧
    :deep(.el-form-item) {
      margin-bottom: 12px;
    }
  }

  &__toolbar {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  &__tip {
    flex: 1;
  }

  &__muted {
    color: var(--el-text-color-placeholder);
  }

  &__row--editing td {
    background: var(--el-color-primary-light-9) !important;
  }
}
</style>