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
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部" clearable style="width: 130px">
            <el-option
              v-for="(meta, key) in BAN_RECORD_STATUS_META"
              :key="key"
              :label="meta.label"
              :value="key"
            />
          </el-select>
        </el-form-item>
      </SearchForm>

      <DataTable ref="tableRef" :columns="columns" :fetch="fetchPage" :params="{ ...filters }">
        <template #endTime="{ row }">
          {{ row.endTime ? formatDateTime(row.endTime) : '永久' }}
        </template>
        <template #status="{ row }">
          <el-tag
            :type="
              BAN_RECORD_STATUS_META[row.status as keyof typeof BAN_RECORD_STATUS_META]?.tagType
            "
            size="small"
          >
            {{
              BAN_RECORD_STATUS_META[row.status as keyof typeof BAN_RECORD_STATUS_META]?.label ??
              row.status
            }}
          </el-tag>
        </template>
        <template #unbanInfo="{ row }">
          <span v-if="row.unbannedBy"
            >{{ row.unbannedBy }}（{{ formatDateTime(row.unbannedTime) }}）</span
          >
          <span v-else>—</span>
        </template>
        <template #actions="{ row }">
          <el-button link type="primary" @click="goDetail(row as BanRecord)">详情</el-button>
        </template>
      </DataTable>
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import { useRouter } from 'vue-router'
import { banRecords } from '@/api/modules/user'
import type { BanRecord } from '@/types/user'
import { formatDateTime } from '@/utils/format'
import { BAN_RECORD_STATUS_META } from '@/views/user/constants'

defineOptions({ name: 'UserBans' })

/**
 * 封禁记录（全局）：筛选状态 / 用户 ID，展示原因、操作人、起止时间与当前状态；
 * 到期自动解封的记录"解封信息"列展示"系统自动解封"。
 */
const router = useRouter()

const filters = reactive({
  userId: '',
  status: undefined as 'active' | 'expired' | 'unbanned' | undefined,
})

const tableRef = ref<{ refresh: (resetPage?: boolean) => void } | null>(null)

const columns = ref<DataTableColumn[]>([
  { prop: 'id', label: '记录 ID', width: 80 },
  { prop: 'userId', label: '用户 ID', width: 90 },
  { prop: 'userNickname', label: '昵称', minWidth: 110 },
  { prop: 'reasonLabel', label: '封禁原因', minWidth: 110 },
  { prop: 'operator', label: '操作人', width: 90 },
  { prop: 'startTime', label: '开始时间', sortable: true, minWidth: 160 },
  { prop: 'endTime', label: '到期时间', minWidth: 150, slot: 'endTime' },
  { prop: 'status', label: '当前状态', width: 100, slot: 'status' },
  { prop: 'unbannedBy', label: '解封信息', minWidth: 180, slot: 'unbanInfo' },
  { prop: 'remark', label: '备注', minWidth: 120 },
  { label: '操作', width: 80, fixed: 'right', slot: 'actions' },
])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<BanRecord>> {
  return banRecords(query)
}

function goDetail(row: BanRecord): void {
  void router.push({ path: '/user/detail', query: { id: row.userId } })
}
</script>