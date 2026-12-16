<template>
  <div class="app-container">
    <el-card class="page-card">
      <SearchForm :model="filters">
        <el-form-item label="用户 ID">
          <el-input
            v-model.trim="filters.userId"
            placeholder="按用户查询"
            clearable
            style="width: 140px"
            @keyup.enter="tableRef?.refresh(true)"
          />
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 130px">
            <el-option
              v-for="(meta, key) in APPEAL_STATUS_META"
              :key="key"
              :label="meta.label"
              :value="key"
            />
          </el-select>
        </el-form-item>
      </SearchForm>

      <DataTable ref="tableRef" :columns="columns" :fetch="fetchPage" :params="{ ...filters }">
        <template #relatedBan="{ row }">
          <span v-if="row.relatedBanId">封禁 #{{ row.relatedBanId }}</span>
          <span v-else>—</span>
        </template>
        <template #status="{ row }">
          <el-tag
            :type="APPEAL_STATUS_META[row.status as keyof typeof APPEAL_STATUS_META]?.tagType"
            size="small"
          >
            {{
              APPEAL_STATUS_META[row.status as keyof typeof APPEAL_STATUS_META]?.label ?? row.status
            }}
          </el-tag>
        </template>
        <template #handleResult="{ row }">
          <span v-if="row.handleComment">
            {{ row.handleComment }}
            <span class="appeals__handler"
              >{{ row.handler }}（{{ formatDateTime(row.handleTime) }}）</span
            >
          </span>
          <span v-else>—</span>
        </template>
        <template #actions="{ row }">
          <el-button link type="primary" @click="goDetail(row as Appeal)">详情</el-button>
          <el-button
            v-if="canOperate && row.status === 'pending'"
            link
            type="warning"
            @click="openHandle(row as Appeal)"
          >
            处理
          </el-button>
        </template>
      </DataTable>
    </el-card>

    <AppealHandleDialog v-model="handleVisible" :appeal="handleTarget" @success="onHandled" />
  </div>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import { appeals } from '@/api/modules/user'
import type { Appeal, AppealStatusType } from '@/types/user'
import { hasPermission } from '@/composables/permission'
import { formatDateTime } from '@/utils/format'
import AppealHandleDialog from '@/views/user/components/AppealHandleDialog.vue'
import { APPEAL_STATUS_META } from '@/views/user/constants'

defineOptions({ name: 'UserAppeals' })

/**
 * 申诉记录（全局）：查看申诉内容与处理状态；待处理的可进入处理流程
 * （通过/驳回 + 处理说明必填；通过可联动解封，详见处理弹窗）。
 */
const router = useRouter()

const canOperate = hasPermission('user:operate')

const filters = reactive({
  userId: '',
  status: undefined as AppealStatusType | undefined,
})

const tableRef = ref<{ refresh: (resetPage?: boolean) => void } | null>(null)

const columns = ref<DataTableColumn[]>([
  { prop: 'id', label: '申诉 ID', width: 80 },
  { prop: 'userId', label: '用户 ID', width: 90 },
  { prop: 'userNickname', label: '昵称', minWidth: 110 },
  { prop: 'content', label: '申诉内容', minWidth: 220 },
  { prop: 'submitTime', label: '提交时间', sortable: true, minWidth: 160 },
  { prop: 'relatedBanId', label: '关联封禁', width: 100, slot: 'relatedBan' },
  { prop: 'status', label: '处理状态', width: 100, slot: 'status' },
  { prop: 'handleComment', label: '处理结果', minWidth: 200, slot: 'handleResult' },
  { label: '操作', width: 90, fixed: 'right', slot: 'actions' },
])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<Appeal>> {
  return appeals(query)
}

function goDetail(row: Appeal): void {
  void router.push({ path: '/user/detail', query: { id: row.userId } })
}

const handleVisible = ref(false)
const handleTarget = ref<Appeal | null>(null)

function openHandle(row: Appeal): void {
  handleTarget.value = row
  handleVisible.value = true
}

function onHandled(): void {
  tableRef.value?.refresh(false)
}
</script>
<style scoped lang="scss">
.appeals__handler {
  display: block;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>