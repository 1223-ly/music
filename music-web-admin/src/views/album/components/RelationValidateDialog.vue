<template>
  <el-dialog
    v-model="visible"
    :title="`关联校验：${props.album?.name ?? ''}`"
    width="820px"
    :close-on-click-modal="false"
  >
    <el-skeleton v-if="loading && !result" :rows="4" animated />
    <template v-else-if="result">
      <el-alert
        :type="
          result.status === 'pass' ? 'success' : result.status === 'error' ? 'error' : 'warning'
        "
        :title="
          result.status === 'pass'
            ? '关联校验全部通过'
            : result.status === 'error'
              ? '关联校验存在错误项，请按处理建议修正'
              : '关联校验存在警告项，请评估处理建议'
        "
        :closable="false"
        class="validate__summary"
      />
      <el-table v-loading="loading" :data="result.items" border size="small">
        <el-table-column prop="label" label="校验项" width="120" />
        <el-table-column label="结果" width="90">
          <template #default="{ row }">
            <el-tag
              :type="
                row.status === 'pass' ? 'success' : row.status === 'error' ? 'danger' : 'warning'
              "
              size="small"
            >
              {{ row.status === 'pass' ? '通过' : row.status === 'error' ? '错误' : '警告' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="message" label="说明" min-width="240" show-overflow-tooltip />
        <el-table-column label="处理建议" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">{{ row.suggestion || '—' }}</template>
        </el-table-column>
      </el-table>
      <div class="validate__note">
        校验时间：{{ formatDateTime(result.checkedAt) }}；校验为只读操作，不会修改专辑数据。
      </div>
    </template>

    <template #footer>
      <el-button :icon="RefreshRight" :loading="loading" @click="load">重新校验</el-button>
      <el-button type="primary" @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { RefreshRight } from '@element-plus/icons-vue'
import { validateRelations } from '@/api/album'
import type { Album, ValidationResult } from '@/views/album/types'
import { formatDateTime } from '@/utils/format'

/**
 * 关联校验弹窗：展示校验项与结果（通过 / 警告 / 错误）及处理建议。
 * 校验为只读实时计算，覆盖：所属歌手有效性、曲目引用有效性、
 * 歌手反向关联、封面可访问性、发行日期合法性。
 */
const props = defineProps<{
  album: Album | null
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
const result = ref<ValidationResult | null>(null)

watch(visible, (open) => {
  if (open) void load()
})

async function load(): Promise<void> {
  if (!props.album) return
  loading.value = true
  try {
    result.value = (await validateRelations(props.album.id)) as ValidationResult
  } catch (err) {
    ElMessage.error(err instanceof Error && err.message ? err.message : '关联校验失败')
    result.value = null
  } finally {
    loading.value = false
  }
}
</script>
<style scoped lang="scss">
.validate {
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