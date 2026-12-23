<template>
  <div class="app-container audit-log">
    <el-card class="page-card">
      <div class="flex-between mb-12">
        <el-radio-group v-model="query.source">
          <el-radio-button value="operation">操作日志</el-radio-button>
          <el-radio-button value="audit">审计日志</el-radio-button>
        </el-radio-group>
        <div class="audit-log__actions">
          <el-button :icon="Refresh" @click="issuesTableRef?.refresh()">刷新</el-button>
          <!-- 导出：异步任务；无权限角色前端隐藏（后端仍校验 system:audit:export 并写审计） -->
          <el-button
            v-if="canExport"
            type="primary"
            :icon="Download"
            :loading="exporting"
            @click="handleExport"
          >
            导出 CSV
          </el-button>
        </div>
      </div>

      <!-- 多条件检索：条件变化经 DataTable.params 深监听自动回第一页（服务端筛选） -->
      <el-form inline class="audit-log__filters">
        <el-form-item label="操作人">
          <el-input v-model.trim="query.operator" placeholder="操作人" clearable style="width: 130px" />
        </el-form-item>
        <el-form-item label="动作">
          <el-input v-model.trim="query.action" placeholder="动作 / 权限编码" clearable style="width: 160px" />
        </el-form-item>
        <el-form-item label="对象">
          <el-input v-model.trim="query.targetName" placeholder="操作对象" clearable style="width: 130px" />
        </el-form-item>
        <el-form-item label="模块">
          <el-select v-model="query.module" placeholder="全部模块" clearable style="width: 130px">
            <el-option v-for="item in AUDIT_MODULE_OPTIONS" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="结果">
          <el-select v-model="query.result" placeholder="全部" clearable style="width: 110px">
            <el-option label="成功" value="success" />
            <el-option label="失败" value="failed" />
          </el-select>
        </el-form-item>
        <el-form-item label="时间">
          <el-date-picker
            v-model="timeRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            :clearable="true"
            style="width: 240px"
          />
        </el-form-item>
      </el-form>

      <!-- 检索失败提示：不阻断列表展示（失败时列表为空态） -->
      <el-alert
        v-if="fetchError"
        :title="fetchError"
        type="error"
        :closable="false"
        class="audit-log__error"
        show-icon
      />

      <DataTable
        ref="issuesTableRef"
        :columns="columns"
        :fetch="fetchLogs"
        :params="{ ...query, timeStart, timeEnd }"
      >
        <template #action="{ row }">
          <!-- 审计日志的 action 是权限编码，等宽字体便于与权限管理页对照 -->
          <span :class="{ 'audit-log__code': row.source === 'audit' }">{{ row.action }}</span>
        </template>
        <template #result="{ row }">
          <el-tag :type="row.result === 'success' ? 'success' : 'danger'" size="small" disable-transitions>
            {{ row.result === 'success' ? '成功' : '失败' }}
          </el-tag>
        </template>
        <template #detail="{ row }">
          <!-- 参数快照只读展示：审计来源展示完整 JSON，操作日志展示摘要文本 -->
          <el-tooltip
            v-if="row.source === 'audit' && row.params && row.params !== '—'"
            placement="top"
            :popper-style="{ maxWidth: '480px' }"
          >
            <template #content>
              <pre class="audit-log__params">{{ row.params }}</pre>
            </template>
            <span class="audit-log__detail">{{ row.detail }}</span>
          </el-tooltip>
          <span v-else class="audit-log__detail">{{ row.detail }}</span>
        </template>
        <template #empty>
          <el-empty description="当前筛选条件下暂无日志" :image-size="60" />
        </template>
      </DataTable>
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import dayjs from 'dayjs'
import { Refresh, Download } from '@element-plus/icons-vue'
import {
  AUDIT_MODULE_OPTIONS,
  auditExportTaskDetail,
  exportAuditLogs,
  fetchAuditLogs,
  type AuditLogItem,
  type AuditLogQuery,
  type AuditLogSource,
} from '@/api/modules/system/audit'
import type { DataTableColumn } from '@/components/DataTable/types'
import type { PageResult } from '@/types/api'
import { useExportTask } from '@/composables/useExportTask'
import { hasPermission } from '@/composables/permission'
import DataTable from '@/components/DataTable/index.vue'

defineOptions({ name: 'SystemAudit' })

// ---------- 检索条件：来源 + 多条件；时间范围默认近 7 天（闭区间到秒） ----------
const query = reactive<Omit<AuditLogQuery, 'pageNum' | 'pageSize'>>({
  source: 'operation' as AuditLogSource,
  operator: '',
  action: '',
  module: '',
  targetName: '',
  result: '',
})

const timeRange = ref<[string, string] | null>([
  dayjs().subtract(6, 'day').format('YYYY-MM-DD'),
  dayjs().format('YYYY-MM-DD'),
])

const timeStart = computed(() => (timeRange.value?.[0] ?? '') + ' 00:00:00')
const timeEnd = computed(() => (timeRange.value?.[1] ?? '') + ' 23:59:59')

// ---------- 列表：DataTable 服务端分页/排序；fetch 内自捕获错误（DataTable.load 不 catch） ----------
const fetchError = ref('')
const issuesTableRef = ref<{ refresh: () => void } | null>(null)

async function fetchLogs(queryParams: Record<string, unknown>): Promise<PageResult<AuditLogItem>> {
  fetchError.value = ''
  try {
    return (await fetchAuditLogs({
      source: queryParams.source as AuditLogSource,
      operator: queryParams.operator as string,
      action: queryParams.action as string,
      module: queryParams.module as string,
      targetName: queryParams.targetName as string,
      result: (queryParams.result ?? '') as 'success' | 'failed' | '',
      timeStart: queryParams.timeStart as string,
      timeEnd: queryParams.timeEnd as string,
      pageNum: Number(queryParams.pageNum ?? 1),
      pageSize: Number(queryParams.pageSize ?? 10),
      sortField: queryParams.sortField as string | undefined,
      sortOrder: queryParams.sortOrder as 'ASC' | 'DESC' | undefined,
    })) as PageResult<AuditLogItem>
  } catch (err) {
    fetchError.value = err instanceof Error ? err.message : '日志加载失败，请稍后重试'
    return { list: [], total: 0 }
  }
}

const columns: DataTableColumn[] = [
  { prop: 'time', label: '时间', width: 160, sortable: true },
  { prop: 'operator', label: '操作人', width: 110 },
  { prop: 'module', label: '模块', width: 110 },
  { prop: 'action', label: '动作', minWidth: 150, slot: 'action' },
  { prop: 'targetName', label: '对象', width: 120 },
  { prop: 'result', label: '结果', width: 80, slot: 'result' },
  { prop: 'detail', label: '摘要 / 失败原因', minWidth: 300, slot: 'detail', showOverflowTooltip: false },
  { prop: 'ip', label: 'IP', width: 110 },
]

// ---------- 导出：提交 -> 轮询 -> 完成通知下载（后端记录"导出日志"的审计） ----------
const canExport = hasPermission('system:audit:export')

const { exporting, startExport } = useExportTask({
  reportName: '操作日志报表',
  submit: () =>
    exportAuditLogs({
      ...query,
      timeStart: timeStart.value,
      timeEnd: timeEnd.value,
      pageNum: 1,
      pageSize: 10,
    }),
  detail: auditExportTaskDetail,
})

function handleExport(): void {
  void startExport('csv')
}
</script>
<style scoped lang="scss">
.audit-log {
  &__actions {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  &__filters {
    margin-bottom: 4px;

    :deep(.el-form-item) {
      margin-bottom: 12px;
      margin-right: 16px;
    }
  }

  &__error {
    margin-bottom: 12px;
  }

  &__code {
    font-family: var(--el-font-family-mono, monospace);
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  &__detail {
    display: inline-block;
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: default;
  }

  &__params {
    max-height: 320px;
    margin: 0;
    font-size: 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-all;
  }
}
</style>
