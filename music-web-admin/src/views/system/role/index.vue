<template>
  <div class="app-container">
    <el-card class="page-card">
      <div class="flex-between mb-12">
        <el-button v-permission="'system:role:add'" type="primary" @click="openCreate"
          >新增角色</el-button
        >
        <span class="text-secondary">角色决定菜单权限与数据范围，用户可关联多个角色</span>
      </div>

      <el-table v-loading="loading" :data="roles" border stripe row-key="id">
        <el-table-column prop="name" label="角色名称" min-width="140" />
        <el-table-column prop="code" label="角色编码" min-width="120" />
        <el-table-column label="数据范围" min-width="130">
          <template #default="{ row }">
            <el-tag :type="DATA_SCOPE_TAG_TYPES[row.dataScope as DataScope]" disable-transitions>
              {{ DATA_SCOPE_LABELS[row.dataScope as DataScope] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === Status.ENABLED ? 'success' : 'info'" disable-transitions>
              {{ STATUS_LABELS[row.status as StatusType] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="sort" label="排序" width="80" />
        <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
        <el-table-column label="创建时间" min-width="160">
          <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button
              v-permission="'system:role:edit'"
              link
              type="primary"
              @click="openEdit(row as SysRole)"
              >编辑</el-button
            >
            <el-button
              v-permission="'system:role:remove'"
              link
              type="danger"
              :disabled="isBuiltin(row as SysRole)"
              @click="handleRemove(row as SysRole)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <DialogForm
      v-model="dialogVisible"
      :title="isEdit ? '编辑角色' : '新增角色'"
      :form="form"
      :rules="rules"
      :loading="submitting"
      width="640px"
      @submit="handleSubmit"
    >
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="角色名称" prop="name">
            <el-input v-model.trim="form.name" placeholder="如：内容编辑" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="角色编码" prop="code">
            <el-input
              v-model.trim="form.code"
              :disabled="isEdit && form.code === 'admin'"
              placeholder="如：editor"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="排序" prop="sort">
            <el-input-number v-model="form.sort" :min="0" :max="999" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="状态" prop="status">
            <el-radio-group v-model="form.status">
              <el-radio :value="Status.ENABLED">启用</el-radio>
              <el-radio :value="Status.DISABLED">禁用</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="数据范围" prop="dataScope">
            <el-radio-group v-model="form.dataScope">
              <el-radio
                v-for="option in DATA_SCOPE_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="菜单权限">
            <div class="menu-tree-box">
              <el-tree
                ref="treeRef"
                :data="menuTree"
                show-checkbox
                node-key="id"
                :default-expand-all="false"
                :props="{ label: 'title', children: 'children' }"
                highlight-current
              />
            </div>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model.trim="form.remark" type="textarea" :rows="2" placeholder="选填" />
          </el-form-item>
        </el-col>
      </el-row>
    </DialogForm>
  </div>
</template>
<script setup lang="ts">
import { nextTick, onMounted, reactive, ref } from 'vue'
import type { FormRules } from 'element-plus'
import type { ElTree } from 'element-plus'
import { getMenuTree, remove, retrieve, save, update } from '@/api/modules/system/role'
import {
  DATA_SCOPE_LABELS,
  DATA_SCOPE_OPTIONS,
  DATA_SCOPE_TAG_TYPES,
  STATUS_LABELS,
  Status,
  DataScope,
  type StatusType,
} from '@/constants'
import type { SysMenu, SysRole, SysRoleForm } from '@/types/system'
import { formatDateTime } from '@/utils/format'

defineOptions({ name: 'SystemRole' })

// ---------- 列表 ----------
const loading = ref(false)
const roles = ref<SysRole[]>([])

async function loadList(): Promise<void> {
  loading.value = true
  try {
    roles.value = await retrieve()
  } finally {
    loading.value = false
  }
}

onMounted(loadList)

/** 只有超级管理员角色不可编辑/删除 */
function isBuiltin(role: SysRole): boolean {
  return role.code === 'admin'
}

// ---------- 弹窗 ----------
const dialogVisible = ref(false)
const submitting = ref(false)
const isEdit = ref(false)
const menuTree = ref<SysMenu[]>([])
const treeRef = ref<InstanceType<typeof ElTree> | null>(null)

const form = reactive<SysRoleForm>({
  name: '',
  code: '',
  sort: 0,
  status: Status.ENABLED,
  dataScope: DataScope.ALL,
  remark: '',
  menuIds: [],
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入角色名称', trigger: 'blur' }],
  code: [
    { required: true, message: '请输入角色编码', trigger: 'blur' },
    {
      pattern: /^[a-zA-Z][a-zA-Z0-9_]*$/,
      message: '字母开头，仅含字母、数字与下划线',
      trigger: 'blur',
    },
  ],
}

async function openCreate(): Promise<void> {
  isEdit.value = false
  Object.assign(form, {
    name: '',
    code: '',
    sort: 0,
    status: Status.ENABLED,
    dataScope: DataScope.ALL,
    remark: '',
    menuIds: [],
  })
  dialogVisible.value = true
  await loadMenuTree([])
}

async function openEdit(role: SysRole): Promise<void> {
  isEdit.value = true
  Object.assign(form, {
    id: role.id,
    name: role.name,
    code: role.code,
    sort: role.sort,
    status: role.status,
    dataScope: role.dataScope,
    remark: role.remark ?? '',
    menuIds: role.menuIds,
  })
  dialogVisible.value = true
  await loadMenuTree(role.menuIds)
}

/** 收集树中所有叶子节点里被勾选的 id：父级交由 el-tree 联动出半选状态 */
function collectLeafIds(nodes: SysMenu[], checked: number[]): number[] {
  const result: number[] = []
  const walk = (items: SysMenu[]) => {
    items.forEach((item) => {
      const children = item.children ?? []
      if (children.length === 0) {
        if (checked.includes(item.id)) result.push(item.id)
      } else {
        walk(children)
      }
    })
  }
  walk(nodes)
  return result
}

async function loadMenuTree(checkedIds: number[]): Promise<void> {
  if (menuTree.value.length === 0) {
    menuTree.value = await getMenuTree()
  }
  await nextTick()
  treeRef.value?.setCheckedKeys([], false)
  treeRef.value?.setCheckedKeys(collectLeafIds(menuTree.value, checkedIds), false)
}

async function handleSubmit(): Promise<void> {
  if (!treeRef.value) return
  const checked = treeRef.value.getCheckedKeys() as number[]
  const halfChecked = treeRef.value.getHalfCheckedKeys() as number[]
  form.menuIds = [...checked, ...halfChecked]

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
async function handleRemove(role: SysRole): Promise<void> {
  await ElMessageBox.confirm(`确定删除角色「${role.name}」吗？`, '警告', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  })
  await remove([role.id])
  ElMessage.success('删除成功')
  await loadList()
}
</script>
<style scoped lang="scss">
.menu-tree-box {
  width: 100%;
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--app-border-color);
  border-radius: 4px;
  padding: 6px;
}
</style>