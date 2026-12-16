<template>
  <el-dialog v-model="visible" title="版本参数对比" width="720px" :close-on-click-modal="false">
    <el-alert
      v-if="changedCount > 0"
      type="warning"
      :title="`共 ${changedCount} 处差异`"
      :closable="false"
      class="compare__tip"
    />
    <el-alert
      v-else-if="!loading && diffs.length > 0"
      type="info"
      title="两个版本的参数完全一致，无差异"
      :closable="false"
      class="compare__tip"
    />

    <el-table v-loading="loading" :data="diffs" border size="small" :row-class-name="rowClassName">
      <el-table-column prop="label" label="参数项" width="180" />
      <el-table-column label="旧值（早创建版本）" min-width="200">
        <template #default="{ row }">
          {{ (row as VersionDiff).fromValue }}
        </template>
      </el-table-column>
      <el-table-column label="新值（晚创建版本）" min-width="200">
        <template #default="{ row }">
          {{ (row as VersionDiff).toValue }}
        </template>
      </el-table-column>
      <el-table-column label="是否变化" width="100" align="center">
        <template #default="{ row }">
          <el-tag v-if="(row as VersionDiff).changed" type="warning" size="small">已变化</el-tag>
          <el-tag v-else type="info" size="small">一致</el-tag>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无对比数据" :image-size="60" />
      </template>
    </el-table>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { compareVersions } from '@/api/recommend'
import { BizError } from '@/api/request'
import type { VersionDiff } from '@/views/recommend/types'

/**
 * 版本参数对比弹窗：调用 compareVersions 展示逐字段差异，
 * 存在差异的行高亮显示，顶部汇总差异条数。
 */
defineOptions({ name: 'VersionCompareDialog' })

const props = defineProps<{
  /** 旧版本（早创建）id */
  fromId: number | null
  /** 新版本（晚创建）id */
  toId: number | null
}>()

const visible = defineModel<boolean>({ required: true })

const loading = ref(false)
const diffs = ref<VersionDiff[]>([])

const changedCount = computed(() => diffs.value.filter((item) => item.changed).length)

watch(visible, (open) => {
  if (!open) return
  diffs.value = []
  if (props.fromId === null || props.toId === null) return
  void load()
})

async function load(): Promise<void> {
  if (props.fromId === null || props.toId === null) return
  loading.value = true
  try {
    diffs.value = await compareVersions({ fromId: props.fromId, toId: props.toId })
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
    diffs.value = []
  } finally {
    loading.value = false
  }
}

/** 差异行高亮（背景色区分） */
function rowClassName({ row }: { row: unknown }): string {
  return (row as VersionDiff).changed ? 'compare__row-changed' : ''
}
</script>

<style scoped lang="scss">
.compare {
  &__tip {
    margin-bottom: 12px;
  }
}

/* 差异行高亮：row-class-name 挂在 el-table 内部行上，需 :deep 穿透 */
:deep(.compare__row-changed) td.el-table__cell {
  background: var(--el-color-warning-light-9);
}
</style>
