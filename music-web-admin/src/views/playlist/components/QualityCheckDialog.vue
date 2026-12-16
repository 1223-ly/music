<template>
  <el-dialog
    v-model="visible"
    :title="`质量检查 - ${playlist?.name ?? ''}`"
    width="680px"
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="quality">
      <template v-if="result">
        <!-- 汇总提示：错误 → 禁止审核通过与精选；警告 → 可继续但建议修正 -->
        <el-alert
          :type="result.status === 'error' ? 'error' : result.status === 'warning' ? 'warning' : 'success'"
          :title="result.summary"
          :closable="false"
          show-icon
          class="quality__summary"
        />

        <div class="quality__toolbar">
          <span class="quality__time">检查时间：{{ formatDateTime(result.checkedAt) }}</span>
          <el-button size="small" :icon="Refresh" :loading="loading" @click="load">
            重新检查
          </el-button>
        </div>

        <!-- 检查项明细 -->
        <div class="quality__items">
          <div
            v-for="item in result.items"
            :key="item.key"
            class="quality__item"
            :class="`quality__item--${item.status}`"
          >
            <div class="quality__item-head">
              <span class="quality__item-label">{{ item.label }}</span>
              <el-tag :type="QUALITY_STATUS_META[item.status]?.tagType ?? 'info'" size="small">
                {{ QUALITY_STATUS_META[item.status]?.label ?? item.status }}
              </el-tag>
            </div>
            <div class="quality__item-detail">{{ item.detail }}</div>
          </div>
        </div>
      </template>
      <el-empty v-else-if="!loading" description="暂无检查结果" :image-size="60" />
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { checkQuality } from '@/api/playlist'
import type { Playlist, QualityCheckResult } from '@/views/playlist/types'
import { QUALITY_STATUS_META } from '@/views/playlist/constants'
import { errorText } from '@/views/playlist/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 质量检查弹窗：展示检查项（通过 / 警告 / 错误）与明细，支持重新检查。
 * 业务规则：存在"错误"项时禁止审核通过与设置精选（由后端与 AuditDialog / FeatureDialog
 * 共同约束），弹窗顶部汇总提示中说明。
 */
const props = defineProps<{
  playlist: Playlist | null
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 检查结果变化（列表质量状态冗余字段可能随之过期，父组件可据此刷新） */
  checked: [result: QualityCheckResult]
}>()

const loading = ref(false)
const result = ref<QualityCheckResult | null>(null)

/** 每次打开或点击"重新检查"时实时取数（歌曲关联变更后结果会变化） */
async function load(): Promise<void> {
  if (!props.playlist) return
  loading.value = true
  try {
    result.value = (await checkQuality(props.playlist.id)) as QualityCheckResult
    emit('checked', result.value)
  } catch (err) {
    ElMessage.error(errorText(err))
    result.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => [visible.value, props.playlist?.id],
  ([open]) => {
    if (open) void load()
  },
)
</script>
<style scoped lang="scss">
.quality {
  min-height: 200px;

  &__summary {
    margin-bottom: 12px;
  }

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  &__time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__items {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__item {
    padding: 10px 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;

    &--error {
      background: var(--el-color-danger-light-9);
    }

    &--warning {
      background: var(--el-color-warning-light-9);
    }

    &-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    &-label {
      font-weight: 600;
      color: var(--el-text-color-primary);
    }

    &-detail {
      margin-top: 4px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-text-color-regular);
    }
  }
}
</style>