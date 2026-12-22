<template>
  <div class="app-container">
    <el-card class="page-card">
      <div class="flex-between mb-12">
        <el-button v-permission="'system:role:add'" type="primary" @click="openCreate"
          >新增角色</el-button
        >
        <span class="text-secondary">角色决定菜单权限与数据范围，用户可关联多个角色</span>
      </div>

      <!-- 加载/错误/空 三态：错误可重试，不影响其他区块 -->
      <el-table
        v-loading="loading"
        :data="roles"
        border
        stripe
        row-key="id"
        :empty-text="error ? '加载失败' : '暂无角色'"
      >
        <template #empty>
          <el-result v-if="error" icon="error" title="角色列表加载失败" :sub-title="error">
            <template #extra>
              <el-button type="primary" @click="loadList">重试</el-button>
            </template>
          </el-result>
          <el-empty v-else description="暂无角色，点击右上角新增" :image-size="60" />
        </template>
        <el-table-column prop="name" label="角色名称" min-width="140" />
        <el-table-column prop="code" label="角色编码" min-width="120" />
        <el-table-column label="数据范围" min-width="150">
          <template #default="{ row }">
            <el-tooltip
              :disabled="row.dataScope !== DataScope.CUSTOM"
              :content="customScopeTooltip(row as SysRole)"
              placement="top"
            >
              <el-tag :type="DATA_SCOPE_TAG_TYPES[row.dataScope as DataScope]" disable-transitions>
                {{ DATA_SCOPE_LABELS[row.dataScope as DataScope] }}
              </el-tag>
            </el-tooltip>
            <span v-if="row.dataScope === DataScope.CUSTOM" class="scope-count">
              {{ (row.deptIds ?? []).length }} 个部门
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <!-- 启用/禁用：内置 admin 角色不允许禁用；切换前二次确认，失败回滚 -->
            <el-switch
              :model-value="row.status === Status.ENABLED"
              :disabled="isBuiltin(row as SysRole)"
              :loading="statusLoadingId === row.id"
              @change="handleToggleStatus(row as SysRole, $event as boolean)"
            />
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
        <!-- 指定范围：勾选可见部门集合（后端按 deptIds 做数据过滤） -->
        <el-col v-if="form.dataScope === DataScope.CUSTOM" :span="24">
          <el-form-item label="可见部门" prop="deptIds">
            <div class="menu-tree-box">
              <el-tree
                ref="deptTreeRef"
                :data="deptTree"
                show-checkbox
                node-key="id"
                default-expand-all
                :props="{ label: 'name', children: 'children' }"
                highlight-current
              />
            </div>
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="菜单权限">
            <div class="menu-tree-box">
              <!-- 权限树：菜单 + 按钮；按钮节点的 permission 编码即后端接口权限 -->
              <el-tree
                ref="treeRef"
                :data="menuTree"
                show-checkbox
                node-key="id"
                :default-expand-all="false"
                :props="{ label: 'title', children: 'children' }"
                highlight-current
              >
                <template #default="{ data }">
                  <span class="menu-node">
                    {{ data.title }}
                    <el-tag
                      v-if="data.type === 'button' && data.permission"
                      size="small"
                      type="info"
                      effect="plain"
                      class="menu-node__code"
                    >
                      {{ data.permission }}
                    </el-tag>
                  </span>
                </template>
              </el-tree>
            </div>
            <div class="form-tip">按钮节点即接口权限：勾选后前端展示对应按钮，后端接口同样校验该编码</div>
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
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import type { FormRules } from 'element-plus'
import type { ElTree } from 'element-plus'
import { ElMessage } from 'element-plus'
import { getDeptTree } from '@/api/modules/system/user'
import {
  getMenuTree,
  remove,
  retrieve,
  save,
  update,
  updateStatus,
} from '@/api/modules/system/role'
import { confirmAction } from '@/utils/confirm'
import {
  DATA_SCOPE_LABELS,
  DATA_SCOPE_OPTIONS,
  DATA_SCOPE_TAG_TYPES,
  Status,
  DataScope,
} from '@/constants'
import type { SysDept, SysMenu, SysRole, SysRoleForm } from '@/types/system'
import { formatDateTime } from '@/utils/format'

defineOptions({ name: 'SystemRole' })

// ---------- 列表：加载 / 错误 / 空 三态，错误不弹全局提示 ----------
const loading = ref(false)
const error = ref('')
const roles = ref<SysRole[]>([])

async function loadList(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    roles.value = await retrieve()
  } catch (err) {
    // retrieve 非 silent：全局已 toast；此处记录供区块内展示重试
    error.value = err instanceof Error ? err.message : '加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(loadList)

/** 只有超级管理员角色不可编辑/删除/禁用 */
function isBuiltin(role: SysRole): boolean {
  return role.code === 'admin'
}

// ---------- 部门：指定范围的数据源与名称回显 ----------
const deptTree = ref<SysDept[]>([])
const deptNameMap = computed(() => {
  const map = new Map<number, string>()
  const walk = (items: SysDept[]) => {
    items.forEach((item) => {
      map.set(item.id, item.name)
      walk(item.children ?? [])
    })
  }
  walk(deptTree.value)
  return map
})

async function loadDeptTree(): Promise<void> {
  if (deptTree.value.length === 0) {
    deptTree.value = await getDeptTree()
  }
}

/** 指定范围角色的部门名列表（表格 tooltip） */
function customScopeTooltip(role: SysRole): string {
  const names = (role.deptIds ?? []).map((id) => deptNameMap.value.get(id) ?? `#${id}`)
  return `可见部门：${names.join('、')}`
}

// ---------- 弹窗：权限树 + 数据范围部门树 ----------
const dialogVisible = ref(false)
const submitting = ref(false)
const isEdit = ref(false)
const menuTree = ref<SysMenu[]>([])
const treeRef = ref<InstanceType<typeof ElTree> | null>(null)
const deptTreeRef = ref<InstanceType<typeof ElTree> | null>(null)

const form = reactive<SysRoleForm>({
  name: '',
  code: '',
  sort: 0,
  status: Status.ENABLED,
  dataScope: DataScope.ALL,
  deptIds: [],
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

async function resetForm(role?: SysRole): Promise<void> {
  isEdit.value = !!role
  Object.assign(form, {
    id: role?.id,
    name: role?.name ?? '',
    code: role?.code ?? '',
    sort: role?.sort ?? 0,
    status: role?.status ?? Status.ENABLED,
    dataScope: role?.dataScope ?? DataScope.ALL,
    deptIds: [...(role?.deptIds ?? [])],
    remark: role?.remark ?? '',
    menuIds: [...(role?.menuIds ?? [])],
  })
  dialogVisible.value = true
  // 部门树与权限树各加载一次并缓存；回显仅勾选叶子，父级由联动出半选
  await loadDeptTree()
  if (menuTree.value.length === 0) {
    menuTree.value = await getMenuTree()
  }
  await nextTick()
  treeRef.value?.setCheckedKeys([], false)
  treeRef.value?.setCheckedKeys(collectLeafIds(menuTree.value, form.menuIds), false)
  deptTreeRef.value?.setCheckedKeys([], false)
  deptTreeRef.value?.setCheckedKeys(collectLeafIds(deptTree.value, form.deptIds ?? []), false)
}

const openCreate = () => resetForm()
const openEdit = (role: SysRole) => resetForm(role)

/** 树节点最小结构：菜单树与部门树共用 */
interface TreeNodeLike {
  id: number
  children?: TreeNodeLike[]
}

/** 收集树中所有叶子节点里被勾选的 id：父级交由 el-tree 联动出半选状态 */
function collectLeafIds(nodes: TreeNodeLike[], checked: number[]): number[] {
  const result: number[] = []
  const walk = (items: TreeNodeLike[]) => {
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

async function handleSubmit(): Promise<void> {
  if (!treeRef.value) return
  const checked = treeRef.value.getCheckedKeys() as number[]
  const halfChecked = treeRef.value.getHalfCheckedKeys() as number[]
  form.menuIds = [...checked, ...halfChecked]

  // 指定范围必须至少勾选一个部门（后端同样校验）
  if (form.dataScope === DataScope.CUSTOM) {
    form.deptIds = (deptTreeRef.value?.getCheckedKeys() as number[] | undefined) ?? []
    if (form.deptIds.length === 0) {
      ElMessage.warning('指定范围至少勾选一个部门')
      return
    }
  }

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

// ---------- 敏感操作：统一 confirmAction（权限前置 → 二次确认 → 执行 → 统一失败提示） ----------

/** 删除角色：输入角色编码确认（高危）；后端校验 system:role:remove 并跳过内置角色 */
async function handleRemove(role: SysRole): Promise<void> {
  await confirmAction(
    {
      title: '删除角色',
      message: `确定删除角色「${role.name}」吗？删除后关联用户将失去该角色的权限。`,
      confirmButtonText: '确认删除',
      inputKeyword: role.code,
      permission: 'system:role:remove',
    },
    () => remove([role.id]),
  )
  await loadList()
}

/** 启用/禁用角色：禁用影响该角色全部成员，需确认；失败由 confirmAction 统一提示（switch 不变） */
const statusLoadingId = ref<number | null>(null)

async function handleToggleStatus(role: SysRole, enabled: boolean): Promise<void> {
  statusLoadingId.value = role.id
  try {
    const done = await confirmAction(
      {
        title: enabled ? '启用角色' : '禁用角色',
        message: enabled
          ? `确定启用角色「${role.name}」吗？启用后关联用户立即恢复对应权限。`
          : `确定禁用角色「${role.name}」吗？禁用后该角色全部成员将失去对应权限与数据范围。`,
        confirmButtonText: enabled ? '确认启用' : '确认禁用',
        permission: 'system:role:edit',
      },
      () => updateStatus(role.id, enabled ? Status.ENABLED : Status.DISABLED),
    )
    // 用户取消或失败：不更新本地状态（switch 由 :model-value 绑定行数据，自动回弹）
    if (done) {
      await loadList()
    }
  } finally {
    statusLoadingId.value = null
  }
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

.menu-node {
  display: inline-flex;
  gap: 6px;
  align-items: center;

  &__code {
    font-family: var(--el-font-family-mono, monospace);
    font-weight: normal;
  }
}

.form-tip {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-placeholder);
}

.scope-count {
  margin-left: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
