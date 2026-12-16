<template>
  <el-dialog v-model="visible" title="回滚确认" width="560px" :close-on-click-modal="false">
    <template v-if="props.targetVersion">
      <!-- 当前版本 vs 目标版本 -->
      <div class="rollback__versions">
        <div class="rollback__version">
          <div class="rollback__version-label">当前版本</div>
          <div class="rollback__version-no">{{ props.strategy?.currentVersion ?? '-' }}</div>
        </div>
        <el-icon class="rollback__arrow"><Right /></el-icon>
        <div class="rollback__version">
          <div class="rollback__version-label">回滚目标</div>
          <div class="rollback__version-no rollback__version-no--target">
            {{ props.targetVersion.versionNo }}
          </div>
        </div>
      </div>

      <!-- 影响范围说明 -->
      <el-alert
        type="info"
        title="回滚将立即对所有用户生效并生成新版本，原当前版本归档。"
        :closable="false"
        class="rollback__tip"
      />

      <el-form label-width="90px">
        <el-form-item label="回滚原因" required>
          <el-input
            v-model="reason"
            type="textarea"
            :rows="4"
            maxlength="200"
            show-word-limit
            placeholder="请填写回滚原因，用于操作审计（必填）"
          />
        </el-form-item>
      </el-form>
    </template>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="warning" :loading="submitting" :disabled="!canSubmit" @click="handleSubmit">
        确认回滚
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Right } from '@element-plus/icons-vue'
import { rollbackVersion } from '@/api/recommend'
import { BizError } from '@/api/request'
import type { Strategy, StrategyVersion } from '@/views/recommend/types'

/**
 * 回滚确认弹窗：展示当前版本与回滚目标，填写回滚原因（审计必填），
 * 二次确认后调用 rollbackVersion，成功后通知父面板刷新。
 */
defineOptions({ name: 'RollbackDialog' })

const props = defineProps<{
  strategy: Strategy | null
  targetVersion: StrategyVersion | null
}>()

const emit = defineEmits<{
  /** 回滚成功（父面板刷新版本列表与灰度状态） */
  'rolled-back': []
}>()

const visible = defineModel<boolean>({ required: true })

const submitting = ref(false)
const reason = ref('')

watch(visible, (open) => {
  if (!open) return
  reason.value = ''
})

const canSubmit = computed(() => props.targetVersion !== null && reason.value.trim().length > 0)

async function handleSubmit(): Promise<void> {
  const target = props.targetVersion
  if (!target) return
  const trimmed = reason.value.trim()
  if (!trimmed) {
    ElMessage.warning('请填写回滚原因')
    return
  }
  try {
    await ElMessageBox.confirm('确认回滚？', '回滚二次确认', {
      type: 'warning',
      confirmButtonText: '确认回滚',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  submitting.value = true
  try {
    const result = await rollbackVersion({ id: target.id, reason: trimmed })
    ElMessage.success(`已回滚到 ${target.versionNo}，新版本 ${result.newVersionNo}`)
    visible.value = false
    emit('rolled-back')
  } catch (err) {
    ElMessage.error(err instanceof BizError ? err.message : '操作失败')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped lang="scss">
.rollback {
  &__versions {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: center;
    padding: 16px;
    margin-bottom: 12px;
    background: var(--el-fill-color-lighter);
    border-radius: 6px;
  }

  &__version {
    text-align: center;
  }

  &__version-label {
    margin-bottom: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__version-no {
    font-size: 20px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__version-no--target {
    color: var(--el-color-warning);
  }

  &__arrow {
    font-size: 20px;
    color: var(--el-text-color-placeholder);
  }

  &__tip {
    margin-bottom: 12px;
  }
}
</style>
