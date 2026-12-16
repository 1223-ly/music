<template>
  <el-dialog
    v-model="visible"
    :title="commentId ? `操作记录 - 评论 #${commentId}` : '操作记录'"
    width="880px"
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="op-log">
      <!-- 检索条件 -->
      <el-form inline class="op-log__query">
        <el-form-item label="操作人">
          <el-input
            v-model.trim="query.operator"
            placeholder="操作人模糊搜索"
            clearable
            style="width: 140px"
            @keyup.enter="load"
          />
        </el-form-item>
        <el-form-item label="操作类型">
          <el-select v-model="query.action" placeholder="全部" clearable filterable style="width: 160px">
            <el-option v-for="item in ACTION_OPTIONS" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="时间范围">
          <el-date-picker
            v-model="query.timeRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="开始"
            end-placeholder="结束"
            style="width: 230px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="load">查询</el-button>
        </el-form-item>
      </el-form>

      <el-table :data="list" size="small" border max-height="420">
        <el-table-column prop="time" label="时间" width="160">
          <template #default="{ row }">{{ formatDateTime((row as OperationRecord).time) }}</template>
        </el-table-column>
        <el-table-column prop="commentId" label="评论 ID" width="86" align="center">
          <template #default="{ row }">
            {{ (row as OperationRecord).commentId > 0 ? (row as OperationRecord).commentId : '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="operator" label="操作人" width="90" />
        <el-table-column prop="action" label="操作类型" width="130" />
        <el-table-column prop="detail" label="明细" min-width="180" show-overflow-tooltip />
        <el-table-column prop="reason" label="原因" min-width="160" show-overflow-tooltip />
        <el-table-column label="前后状态" width="120" align="center">
          <template #default="{ row }">
            {{ COMMENT_STATUS_META[(row as OperationRecord).beforeStatus]?.label }}
            → {{ COMMENT_STATUS_META[(row as OperationRecord).afterStatus]?.label }}
          </template>
        </el-table-column>
      </el-table>
      <div class="op-log__total">共 {{ list.length }} 条记录</div>
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { getOperationRecords } from '@/api/comment'
import type { OperationRecord } from '@/views/comment/types'
import { COMMENT_STATUS_META } from '@/views/comment/constants'
import { errorText } from '@/views/comment/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 操作记录弹窗：全部处置留痕（审核 / 隐藏 / 删除 / 恢复 / 举报联动 / 处罚 / 复核），
 * 含处理前后状态；支持操作人 / 操作类型 / 时间范围检索。
 * 传 commentId 时定位到单条评论的留痕（表格"更多 → 操作记录"入口）。
 */
const props = defineProps<{
  /** 定位到单条评论（null = 全部记录） */
  commentId?: number | null
}>()

const visible = defineModel<boolean>({ default: false })

// ---------- 检索条件 ----------

const query = reactive({
  operator: '',
  action: '',
  timeRange: undefined as [string, string] | undefined,
})

/** 操作类型字典（覆盖全部留痕动作；检索下拉用） */
const ACTION_OPTIONS = [
  '审核通过',
  '审核驳回',
  '隐藏',
  '删除',
  '恢复',
  '批量隐藏',
  '批量删除',
  '举报联动隐藏',
  '举报联动删除',
  '举报联动恢复',
  '用户处罚',
  '申诉复核-维持',
  '申诉复核-恢复',
  '申诉复核-撤销处罚',
]

// ---------- 数据 ----------

const loading = ref(false)
const list = ref<OperationRecord[]>([])

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = (await getOperationRecords({
      commentId: props.commentId ?? undefined,
      operator: query.operator,
      action: query.action,
      timeStart: query.timeRange?.[0],
      timeEnd: query.timeRange?.[1],
    })) as OperationRecord[]
    list.value = result
  } catch (err) {
    ElMessage.error(errorText(err))
    list.value = []
  } finally {
    loading.value = false
  }
}

watch(
  () => [visible.value, props.commentId],
  ([open]) => {
    if (open) {
      query.operator = ''
      query.action = ''
      query.timeRange = undefined
      void load()
    }
  },
)
</script>
<style scoped lang="scss">
.op-log {
  min-height: 200px;

  &__query {
    margin-bottom: 4px;
  }

  &__total {
    margin-top: 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-align: right;
  }
}
</style>