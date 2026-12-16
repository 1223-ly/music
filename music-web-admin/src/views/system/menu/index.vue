<template>
  <div class="app-container">
    <el-card class="page-card">
      <div class="flex-between mb-12">
        <el-button v-permission="'system:menu:add'" type="primary" @click="openCreate()"
          >新增菜单</el-button
        >
        <span class="text-secondary"
          >目录 → 菜单 → 按钮 三级结构；按钮用于按钮级权限分配，不参与路由</span
        >
      </div>

      <el-table
        v-loading="loading"
        :data="menus"
        row-key="id"
        border
        :tree-props="{ children: 'children' }"
        default-expand-all
      >
        <el-table-column prop="title" label="标题" min-width="180" />
        <el-table-column label="图标" width="70" align="center">
          <template #default="{ row }">
            <el-icon v-if="row.icon"><component :is="resolveIcon(row.icon)" /></el-icon>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="TYPE_TAG[row.type as SysMenuType]?.type ?? 'info'" disable-transitions>
              {{ TYPE_TAG[row.type as SysMenuType]?.label ?? row.type }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="path" label="路由路径" min-width="130" show-overflow-tooltip />
        <el-table-column prop="component" label="组件路径" min-width="150" show-overflow-tooltip />
        <el-table-column prop="permission" label="权限标识" min-width="150" show-overflow-tooltip />
        <el-table-column prop="sort" label="排序" width="70" align="center" />
        <el-table-column label="可见" width="70" align="center">
          <template #default="{ row }">
            <el-tag
              v-if="row.type !== 'button'"
              :type="row.visible ? 'success' : 'info'"
              size="small"
              disable-transitions
            >
              {{ row.visible ? '显示' : '隐藏' }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="缓存" width="70" align="center">
          <template #default="{ row }">
            <el-tag
              v-if="row.type === 'menu'"
              :type="row.keepAlive ? 'success' : 'info'"
              size="small"
              disable-transitions
            >
              {{ row.keepAlive ? '缓存' : '不缓存' }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.type !== 'button'"
              v-permission="'system:menu:add'"
              link
              type="primary"
              @click="openCreate(row.id)"
            >
              添加子项
            </el-button>
            <el-button
              v-permission="'system:menu:edit'"
              link
              type="primary"
              @click="openEdit(row as SysMenu)"
              >编辑</el-button
            >
            <el-button
              v-permission="'system:menu:remove'"
              link
              type="danger"
              @click="handleRemove(row as SysMenu)"
              >删除</el-button
            >
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <DialogForm
      v-model="dialogVisible"
      :title="isEdit ? '编辑菜单' : '新增菜单'"
      :form="form"
      :rules="rules"
      :loading="submitting"
      width="620px"
      @submit="handleSubmit"
    >
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="类型" prop="type">
            <el-radio-group v-model="form.type">
              <el-radio value="directory" :disabled="isEdit">目录</el-radio>
              <el-radio value="menu" :disabled="isEdit">菜单</el-radio>
              <el-radio value="button" :disabled="isEdit">按钮</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="上级节点" prop="parentId">
            <el-tree-select
              v-model="form.parentId"
              :data="parentTree"
              :props="{ label: 'title', children: 'children' }"
              node-key="id"
              value-key="id"
              check-strictly
              :disabled="isEdit"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="显示标题" prop="title">
            <el-input v-model.trim="form.title" placeholder="侧边栏 / 面包屑显示" />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type !== 'button'" :span="12">
          <el-form-item label="路由名称" prop="name">
            <el-input v-model.trim="form.name" placeholder="唯一，如 SystemUser" />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type !== 'button'" :span="12">
          <el-form-item label="路由路径" prop="path">
            <el-input
              v-model.trim="form.path"
              :placeholder="form.parentId === 0 ? '以 / 开头，如 /system' : '相对路径，如 user'"
            />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type === 'menu'" :span="12">
          <el-form-item label="组件路径" prop="component">
            <el-input
              v-model.trim="form.component"
              placeholder="相对 src/views，如 system/user/index"
            />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type === 'button'" :span="12">
          <el-form-item label="权限标识" prop="permission">
            <el-input v-model.trim="form.permission" placeholder="如 system:user:add" />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type !== 'button'" :span="12">
          <el-form-item label="菜单图标" prop="icon">
            <IconSelect v-model="form.icon" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="排序" prop="sort">
            <el-input-number v-model="form.sort" :min="0" :max="999" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type !== 'button'" :span="12">
          <el-form-item label="是否可见" prop="visible">
            <el-switch v-model="form.visible" active-text="显示" inactive-text="隐藏" />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type === 'menu'" :span="12">
          <el-form-item label="页面缓存" prop="keepAlive">
            <el-switch v-model="form.keepAlive" active-text="缓存" inactive-text="不缓存" />
          </el-form-item>
        </el-col>
        <el-col v-if="form.type === 'menu'" :span="24">
          <el-form-item label="高亮菜单" prop="activeMenu">
            <el-input
              v-model.trim="form.activeMenu"
              placeholder="隐藏页在侧边栏高亮的菜单路径，选填"
            />
          </el-form-item>
        </el-col>
      </el-row>
    </DialogForm>
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { FormRules } from 'element-plus'
import { remove, retrieve, save, update } from '@/api/modules/system/menu'
import type { SysMenu, SysMenuForm, SysMenuType } from '@/types/system'
import { resolveIcon } from '@/config/icons'
import { isValidPermission } from '@/utils/validate'

defineOptions({ name: 'SystemMenu' })

// ---------- 菜单树表格 ----------
const loading = ref(false)
const menus = ref<SysMenu[]>([])

async function loadList(): Promise<void> {
  loading.value = true
  try {
    menus.value = await retrieve()
  } finally {
    loading.value = false
  }
}

void loadList()

const TYPE_TAG: Record<SysMenuType, { label: string; type: 'primary' | 'success' | 'warning' }> = {
  directory: { label: '目录', type: 'primary' },
  menu: { label: '菜单', type: 'success' },
  button: { label: '按钮', type: 'warning' },
}

// ---------- 弹窗 ----------
const dialogVisible = ref(false)
const submitting = ref(false)
const isEdit = ref(false)

const form = reactive<SysMenuForm>({
  parentId: 0,
  name: '',
  path: '',
  component: '',
  title: '',
  icon: '',
  sort: 0,
  type: 'menu',
  permission: '',
  visible: true,
  keepAlive: false,
  activeMenu: '',
})

const parentTree = computed(() => [
  { id: 0, title: '根目录', children: menus.value.filter((menu) => menu.type !== 'button') },
])

const rules = computed<FormRules>(() => ({
  title: [{ required: true, message: '请输入显示标题', trigger: 'blur' }],
  name:
    form.type === 'button'
      ? []
      : [{ required: true, message: '请输入路由名称（唯一）', trigger: 'blur' }],
  path:
    form.type === 'button' ? [] : [{ required: true, message: '请输入路由路径', trigger: 'blur' }],
  component:
    form.type === 'menu'
      ? [{ required: true, message: '请输入视图组件路径', trigger: 'blur' }]
      : [],
  permission:
    form.type === 'button'
      ? [
          { required: true, message: '请输入权限标识', trigger: 'blur' },
          {
            validator: (_rule, value: string, callback) =>
              callback(isValidPermission(value) ? undefined : new Error('格式如 system:user:add')),
            trigger: 'blur',
          },
        ]
      : [],
}))

function openCreate(parentId?: number): void {
  isEdit.value = false
  Object.assign(form, {
    parentId: parentId ?? 0,
    name: '',
    path: '',
    component: '',
    title: '',
    icon: '',
    sort: 0,
    type: parentId && parentId !== 0 ? 'button' : 'menu',
    permission: '',
    visible: true,
    keepAlive: false,
    activeMenu: '',
  })
  dialogVisible.value = true
}

function openEdit(row: SysMenu): void {
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    parentId: row.parentId,
    name: row.name,
    path: row.path ?? '',
    component: row.component ?? '',
    title: row.title,
    icon: row.icon ?? '',
    sort: row.sort,
    type: row.type,
    permission: row.permission ?? '',
    visible: row.visible,
    keepAlive: row.keepAlive,
    activeMenu: row.activeMenu ?? '',
  })
  dialogVisible.value = true
}

async function handleSubmit(): Promise<void> {
  submitting.value = true
  try {
    if (isEdit.value) {
      await update(form)
      ElMessage.success('修改成功')
    } else {
      await save(form)
      ElMessage.success('新增成功')
    }
    dialogVisible.value = false
    await loadList()
  } finally {
    submitting.value = false
  }
}

// ---------- 删除 ----------
async function handleRemove(row: SysMenu): Promise<void> {
  await ElMessageBox.confirm(`确定删除「${row.title}」吗？删除目录会同时删除其子级。`, '警告', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  })
  await remove(row.id)
  ElMessage.success('删除成功')
  await loadList()
}
</script>