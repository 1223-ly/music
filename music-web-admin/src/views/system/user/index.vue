<template>
  <div class="app-container">
    <!-- 下钻来源提示：告知筛选条件来自数据总览，便于用户理解当前列表口径 -->
    <el-alert
      v-if="drilledFromDashboard"
      type="info"
      :closable="true"
      show-icon
      class="mb-12"
      title="已按数据总览的下钻条件自动应用筛选（注册时间范围），可手动调整或重置"
    />

    <el-card class="page-card">
      <SearchForm :model="filters">
        <el-form-item label="用户名">
          <el-input
            v-model.trim="filters.username"
            placeholder="用户名 / 昵称模糊搜索"
            clearable
            style="width: 200px"
            @keyup.enter="tableRef?.refresh(true)"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 140px">
            <el-option label="启用" :value="Status.ENABLED" />
            <el-option label="禁用" :value="Status.DISABLED" />
          </el-select>
        </el-form-item>
        <el-form-item label="注册时间">
          <el-date-picker
            v-model="filters.createTimeRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 260px"
          />
        </el-form-item>
      </SearchForm>
    </el-card>

    <el-card class="page-card">
      <DataTable
        ref="tableRef"
        :columns="columns"
        :fetch="fetchPage"
        :params="{ ...filters }"
        selection
        @selection-change="selectedRows = $event as SysUser[]"
      >
        <template #toolbar>
          <el-button v-permission="'system:user:add'" type="primary" @click="openCreate"
            >新增用户</el-button
          >
          <el-button
            v-permission="'system:user:remove'"
            :disabled="selectedRows.length === 0"
            @click="handleBatchRemove"
          >
            批量删除
          </el-button>
        </template>

        <template #gender="{ row }">{{
          GENDER_LABELS[row.gender as keyof typeof GENDER_LABELS] ?? '未知'
        }}</template>

        <template #status="{ row }">
          <el-switch
            :model-value="row.status"
            :active-value="Status.ENABLED"
            :inactive-value="Status.DISABLED"
            :disabled="isSelf(row as SysUser)"
            @change="handleStatusChange(row as SysUser)"
          />
        </template>

        <template #createTime="{ row }">{{ formatDateTime(row.createTime) }}</template>

        <template #actions="{ row }">
          <el-button
            v-permission="'system:user:edit'"
            link
            type="primary"
            @click="openEdit(row as SysUser)"
            >编辑</el-button
          >
          <el-button
            v-permission="'system:user:edit'"
            link
            :type="row.status === Status.ENABLED ? 'warning' : 'success'"
            :disabled="isSelf(row as SysUser)"
            @click="handleStatusChange(row as SysUser)"
          >
            {{ row.status === Status.ENABLED ? '禁用' : '启用' }}
          </el-button>
          <el-button
            v-permission="'system:user:remove'"
            link
            type="danger"
            :disabled="isSelf(row as SysUser)"
            @click="handleRemove(row as SysUser)"
          >
            删除
          </el-button>
        </template>
      </DataTable>
    </el-card>

    <DialogForm
      v-model="dialogVisible"
      :title="isEdit ? '编辑用户' : '新增用户'"
      :form="form"
      :rules="rules"
      :loading="submitting"
      width="620px"
      @submit="handleSubmit"
    >
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="用户名" prop="username">
            <el-input v-model.trim="form.username" :disabled="isEdit" placeholder="登录账号" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="昵称" prop="nickname">
            <el-input v-model.trim="form.nickname" placeholder="显示名称" />
          </el-form-item>
        </el-col>
        <el-col v-if="!isEdit" :span="12">
          <el-form-item label="初始密码" prop="password">
            <el-input
              v-model.trim="form.password"
              type="password"
              show-password
              placeholder="6 ~ 32 位"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="所属部门" prop="deptId">
            <el-tree-select
              v-model="form.deptId"
              :data="deptTree"
              :props="{ label: 'name', children: 'children' }"
              node-key="id"
              value-key="id"
              check-strictly
              clearable
              placeholder="选择部门"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="手机号" prop="mobile">
            <el-input v-model.trim="form.mobile" placeholder="选填" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="邮箱" prop="email">
            <el-input v-model.trim="form.email" placeholder="选填" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="性别" prop="gender">
            <el-radio-group v-model="form.gender">
              <el-radio :value="Gender.MALE">男</el-radio>
              <el-radio :value="Gender.FEMALE">女</el-radio>
              <el-radio :value="Gender.UNKNOWN">未知</el-radio>
            </el-radio-group>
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
          <el-form-item label="备注" prop="remark">
            <el-input v-model.trim="form.remark" type="textarea" :rows="2" placeholder="选填" />
          </el-form-item>
        </el-col>
      </el-row>
    </DialogForm>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { FormRules } from 'element-plus'
import {
  getDeptTree,
  remove,
  retrieve,
  save,
  update,
  updateStatus,
} from '@/api/modules/system/user'
import { GENDER_LABELS, Gender, STATUS_LABELS, Status, type StatusType } from '@/constants'
import type { SysDept, SysUser, SysUserForm } from '@/types/system'
import type { PageResult } from '@/types/api'
import { useUserStore } from '@/stores/modules/user'
import { formatDateTime } from '@/utils/format'
import { isEmail, isMobile, isValidUsername } from '@/utils/validate'

defineOptions({ name: 'SystemUser' })

const route = useRoute()
const userStore = useUserStore()

// ---------- 下钻 query 预填 ----------
// 数据总览等页面下钻时通过 query 携带筛选条件（如"今日新增用户"带注册时间范围），
// 本页在 setup 阶段（子组件挂载前）读取并预填，保证"总览数字 = 列表条数"。
// 在 setup 而非 onMounted 中执行：避免 DataTable 先用空条件加载一次再重载。
const drilledFromDashboard = route.query.from === 'dashboard'

// ---------- 查询 ----------
const filters = reactive({
  username: '',
  status: undefined as StatusType | undefined,
  /** 注册时间范围 [yyyy-MM-dd, yyyy-MM-dd] */
  createTimeRange: undefined as [string, string] | undefined,
})

if (drilledFromDashboard) {
  const start = route.query.createTimeStart
  const end = route.query.createTimeEnd
  if (typeof start === 'string' && typeof end === 'string') {
    filters.createTimeRange = [start, end]
  }
}

// ---------- 表格 ----------
const tableRef = ref<{ refresh: (resetPage?: boolean) => void; clearSelection: () => void } | null>(
  null,
)
const columns = ref<DataTableColumn[]>([
  { prop: 'id', label: 'ID', width: 70 },
  { prop: 'username', label: '用户名', sortable: true, minWidth: 110 },
  { prop: 'nickname', label: '昵称', minWidth: 110 },
  { prop: 'deptName', label: '所属部门', minWidth: 120 },
  { prop: 'mobile', label: '手机号', minWidth: 130 },
  { prop: 'gender', label: '性别', width: 80, slot: 'gender' },
  { prop: 'status', label: '状态', width: 90, slot: 'status' },
  { prop: 'createTime', label: '创建时间', sortable: true, minWidth: 160, slot: 'createTime' },
  { label: '操作', width: 220, fixed: 'right', slot: 'actions' },
])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<SysUser>> {
  // 注册时间范围选择器的数组值转为后端的起止字段；后端按注册时间闭区间过滤
  const { createTimeRange, ...rest } = query as {
    createTimeRange?: [string, string] | undefined
  } & Record<string, unknown>
  const params = {
    ...rest,
    ...(createTimeRange
      ? { createTimeStart: createTimeRange[0], createTimeEnd: createTimeRange[1] }
      : {}),
  }
  return retrieve(params)
}

/** 当前登录用户自身，不允许停用/编辑/删除 */
function isSelf(row: SysUser): boolean {
  return userStore.userInfo?.id === row.id
}

// ---------- 部门树 ----------
const deptTree = ref<SysDept[]>([])

onMounted(() => {
  void getDeptTree().then((tree: SysDept[]) => {
    deptTree.value = tree
  })
})

// ---------- 新增 / 编辑弹窗 ----------
const dialogVisible = ref(false)
const submitting = ref(false)
const isEdit = ref(false)
const form = reactive<SysUserForm>({
  username: '',
  nickname: '',
  password: '',
  mobile: '',
  email: '',
  gender: Gender.UNKNOWN,
  status: Status.ENABLED,
  deptId: undefined,
  remark: '',
})

const rules = computed<FormRules>(() => ({
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        callback(
          isValidUsername(value) ? undefined : new Error('字母开头，3~20 位字母、数字或下划线'),
        ),
      trigger: 'blur',
    },
  ],
  nickname: [{ required: true, message: '请输入昵称', trigger: 'blur' }],
  password: isEdit.value
    ? []
    : [
        { required: true, message: '请输入初始密码', trigger: 'blur' },
        { min: 6, max: 32, message: '密码长度为 6 ~ 32 位', trigger: 'blur' },
      ],
  mobile: [
    {
      validator: (_rule, value: string, callback) =>
        callback(!value || isMobile(value) ? undefined : new Error('手机号格式不正确')),
      trigger: 'blur',
    },
  ],
  email: [
    {
      validator: (_rule, value: string, callback) =>
        callback(!value || isEmail(value) ? undefined : new Error('邮箱格式不正确')),
      trigger: 'blur',
    },
  ],
}))

function openCreate(): void {
  isEdit.value = false
  Object.assign(form, {
    id: undefined,
    username: '',
    nickname: '',
    password: '',
    mobile: '',
    email: '',
    gender: Gender.UNKNOWN,
    status: Status.ENABLED,
    deptId: undefined,
    remark: '',
  })
  dialogVisible.value = true
}

function openEdit(row: SysUser): void {
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    password: '',
    mobile: row.mobile ?? '',
    email: row.email ?? '',
    gender: row.gender,
    status: row.status,
    deptId: row.deptId,
    remark: row.remark ?? '',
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
    tableRef.value?.refresh()
  } finally {
    submitting.value = false
  }
}

// ---------- 删除 / 状态 ----------
async function handleRemove(row: SysUser): Promise<void> {
  await ElMessageBox.confirm(`确定删除用户「${row.nickname || row.username}」吗？`, '警告', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  })
  await remove([row.id])
  ElMessage.success('删除成功')
  tableRef.value?.refresh()
}

async function handleStatusChange(row: SysUser): Promise<void> {
  const next: StatusType = row.status === Status.ENABLED ? Status.DISABLED : Status.ENABLED
  try {
    await updateStatus({ id: row.id, status: next })
    row.status = next
    ElMessage.success(`已${STATUS_LABELS[next]}`)
  } catch {
    // 失败时保持原状态：刷新恢复
    tableRef.value?.refresh()
  }
}

// ---------- 批量删除 ----------
const selectedRows = ref<SysUser[]>([])

async function handleBatchRemove(): Promise<void> {
  const rows = selectedRows.value
  if (rows.length === 0) {
    ElMessage.warning('请先勾选要删除的用户')
    return
  }
  if (rows.some((row) => isSelf(row))) {
    ElMessage.warning('不能删除当前登录账号')
    return
  }
  await ElMessageBox.confirm(`确定删除选中的 ${rows.length} 个用户吗？`, '警告', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  })
  await remove(rows.map((row) => row.id))
  ElMessage.success('删除成功')
  tableRef.value?.clearSelection()
  tableRef.value?.refresh()
}
</script>
<style scoped lang="scss">
.mb-12 {
  margin-bottom: 12px;
}
</style>