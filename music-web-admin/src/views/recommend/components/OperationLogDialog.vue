<template>
  <el-dialog v-model="visible" title="操作记录" width="880px" :close-on-click-modal="false">
    <!-- 区块级错误隔离：加载失败仅本弹窗内提示，点击可重试 -->
    <div v-if="error" class="operation-log__error" role="button" tabindex="0" @click="reload">
      加载失败，点击重试
    </div>
    <template v-else>
      <el-table v-loading="loading" :data="records.list" max-height="420">
        <el-table-column prop="module" label="模块" width="110" />
        <el-table-column prop="target" label="操作对象" min-width="150" show-overflow-tooltip />
        <el-table-column prop="action" label="操作" width="120" />
        <el-table-column prop="operator" label="操作人" width="100" />
        <el-table-column label="时间" width="160">
          <template #default="{ row }">{{
            formatDateTime((row as OperationRecord)?.time)
          }}</template>
        </el-table-column>
        <el-table-column prop="detail" label="详情" min-width="200" show-overflow-tooltip />
        <template #empty>
          <el-empty description="暂无操作记录" />
        </template>
      </el-table>
      <div class="operation-log__pagination">
        <el-pagination
          v-model:current-page="page"
          :total="records.total"
          :page-size="PAGE_SIZE"
          layout="total, prev, pager, next"
          @current-change="handlePageChange"
        />
      </div>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { getOperationRecords } from '@/api/recommend'
import { useBlock } from '@/composables/useBlock'
import { formatDateTime } from '@/utils/format'
import type { OperationRecord, RecommendPageResult } from '@/views/recommend/types'

/**
 * 操作记录弹窗（v-model 控制显隐）：
 * 打开时从第 1 页拉取推荐模块操作记录（审计日志），底部分页。
 */
defineOptions({ name: 'OperationLogDialog' })

const visible = defineModel<boolean>({ required: true })

const PAGE_SIZE = 10
const page = ref(1)

const {
  data: records,
  loading,
  error,
  load,
} = useBlock<RecommendPageResult<OperationRecord>>(
  () => getOperationRecords({ page: page.value, pageSize: PAGE_SIZE }),
  { list: [], total: 0, page: 1, pageSize: PAGE_SIZE },
)

watch(visible, (open) => {
  if (!open) return
  // 每次打开回到第 1 页并重新查询
  page.value = 1
  void load()
})

function reload(): void {
  void load()
}

function handlePageChange(): void {
  void load()
}
</script>
<style scoped lang="scss">
.operation-log {
  &__error {
    padding: 40px 0;
    font-size: 14px;
    color: var(--el-color-danger);
    text-align: center;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__pagination {
    display: flex;
    justify-content: flex-end;
    margin-top: 12px;
  }
}
</style>
