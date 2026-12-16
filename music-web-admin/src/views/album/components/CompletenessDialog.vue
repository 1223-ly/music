<template>
  <el-dialog
    v-model="visible"
    :title="`完整性检查：${props.album?.name ?? ''}`"
    width="720px"
    :close-on-click-modal="false"
  >
    <el-skeleton v-if="loading && !result" :rows="4" animated />
    <template v-else-if="result">
      <el-alert
        :type="
          result.status === 'complete' ? 'success' : result.status === 'broken' ? 'error' : 'warning'
        "
        :title="result.summary"
        :closable="false"
        class="completeness__summary"
      />
      <el-table v-loading="loading" :data="result.items" border size="small">
        <el-table-column prop="label" label="检查项" width="110" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag
              :type="
                row.status === 'pass' ? 'success' : row.status === 'error' ? 'danger' : 'warning'
              "
              size="small"
            >
              {{ row.status === 'pass' ? '通过' : row.status === 'error' ? '关联异常' : '缺失' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="detail" label="缺失明细" min-width="320" show-overflow-tooltip />
      </el-table>
      <div class="completeness__note">
        业务规则：完整性检查不通过的专辑禁止展示（批量展示同样被拦截）；缺失项修正后需重新提交展示。
      </div>
    </template>

    <template #footer>
      <el-button :icon="RefreshRight" :loading="loading" @click="load">重新检查</el-button>
      <el-button
        v-if="result && result.status !== 'complete'"
        type="warning"
        plain
        @click="emit('fix', props.album as Album)"
      >
        一键跳转修正
      </el-button>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import { checkCompleteness } from '@/api/album'
import type { Album, CompletenessResult } from '@/views/album/types'

/**
 * 完整性检查弹窗：展示 8 项检查（检查项 / 状态 / 缺失明细），一键跳转编辑修正。
 * 检查为只读实时计算（资料 / 曲目变更后立即反映），"重新检查"仅刷新展示。
 */
const props = defineProps<{
  album: Album | null
}>()

const emit = defineEmits<{
  /** 一键跳转修正：父组件关闭本弹窗并打开编辑抽屉 */
  fix: [album: Album]
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
const result = ref<CompletenessResult | null>(null)

watch(visible, (open) => {
  if (open) void load()
})

async function load(): Promise<void> {
  if (!props.album) return
  loading.value = true
  try {
    result.value = (await checkCompleteness(props.album.id)) as CompletenessResult
  } catch (err) {
    ElMessage.error(err instanceof Error && err.message ? err.message : '完整性检查失败')
    result.value = null
  } finally {
    loading.value = false
  }
}
</script>
<style scoped lang="scss">
.completeness {
  &__summary {
    margin-bottom: 10px;
  }

  &__note {
    margin-top: 10px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>