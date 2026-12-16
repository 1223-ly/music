<template>
  <el-dialog
    v-model="visible"
    :title="`违规处理 - 评论 #${comment?.id ?? ''}`"
    width="560px"
    :close-on-click-modal="false"
  >
    <div v-if="comment" class="handle">
      <!-- 评论内容摘要 -->
      <div class="handle__excerpt">
        {{ comment.content }}
      </div>

      <el-form ref="formRef" label-width="90px">
        <el-form-item label="处理方式">
          <el-radio-group v-model="form.action">
            <el-radio-button
              v-for="option in availableActions"
              :key="option.value"
              :value="option.value"
              :disabled="!!option.deny"
            >
              {{ option.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <!-- 联动效果说明：帮助操作者确认影响 -->
          <div class="handle__tip">
            {{ availableActions.find((option) => option.value === form.action)?.tip }}
          </div>
        </el-form-item>
        <el-form-item label="预设原因">
          <el-select v-model="form.reasonPreset" placeholder="可不选" clearable style="width: 100%">
            <el-option
              v-for="reason in PRESET_REASONS[form.action]"
              :key="reason"
              :label="reason"
              :value="reason"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="自定义原因">
          <el-input
            v-model.trim="form.reasonCustom"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="处理原因必填（预设或自定义至少填一项），将记入操作留痕"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button
        :type="form.action === 'delete' ? 'danger' : 'primary'"
        :loading="submitting"
        @click="handleSubmit"
      >
        确认{{ form.action === 'hide' ? '隐藏' : form.action === 'delete' ? '删除' : '恢复' }}
      </el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { deleteComment, hideComment, restoreComment } from '@/api/comment'
import type { Comment } from '@/views/comment/types'
import { handleDenyReason } from '@/views/comment/constants'
import { errorText } from '@/views/comment/utils'

/**
 * 违规处理弹窗：处理方式（隐藏 / 删除 / 恢复）+ 处理原因（预设 + 自定义）。
 * 业务规则：删除为不可恢复操作，提交前二次确认并明确提示；
 * 隐藏可恢复；恢复仅针对已隐藏评论（已删除评论走申诉复核救济）。
 */
const props = defineProps<{
  comment: Comment | null
  /** 打开时预设的处理方式（表格行动作直接进入对应方式） */
  presetAction?: 'hide' | 'delete' | 'restore'
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 处理成功（父组件刷新列表 / 详情 / 队列数量） */
  success: []
}>()

/** 处理方式选项：按当前状态过滤出合法方式 */
const ACTION_OPTIONS: Array<{ value: 'hide' | 'delete' | 'restore'; label: string; tip: string }> = [
  { value: 'hide', label: '隐藏', tip: '评论对其他用户不可见，可随时恢复' },
  { value: 'delete', label: '删除', tip: '不可恢复操作！仅管理端数据库留有审计留痕' },
  { value: 'restore', label: '恢复', tip: '恢复为正常状态，用户端重新可见' },
]

const formRef = ref<{ validate: () => Promise<void>; clearValidate: () => void } | null>(null)
const form = ref({
  action: 'hide' as 'hide' | 'delete' | 'restore',
  reasonPreset: '',
  reasonCustom: '',
})

/** 预设原因（按方式区分口径） */
const PRESET_REASONS: Record<'hide' | 'delete' | 'restore', string[]> = {
  hide: ['垃圾广告 / 站外导流', '人身攻击', '与歌曲无关', '内容低俗', '疑似营销号行为'],
  delete: ['垃圾广告 / 站外导流', '色情低俗', '恶意刷屏', '违反社区规范'],
  restore: ['误判恢复', '申诉复核通过', '举报不属实'],
}

/** 最终原因 = 预设（可空）+ 自定义（至少有一项） */
const finalReason = computed(
  () =>
    [form.value.reasonPreset, form.value.reasonCustom.trim()].filter(Boolean).join('；'),
)

/** 当前状态下合法的处理方式（不合法的禁用并提示原因） */
function denyOf(action: 'hide' | 'delete' | 'restore'): string | null {
  if (!props.comment) return null
  return handleDenyReason({ commentStatus: props.comment.commentStatus }, action)
}

const availableActions = computed(() =>
  ACTION_OPTIONS.map((option) => ({ ...option, deny: denyOf(option.value) })),
)

watch(visible, (open) => {
  if (open) {
    // 预设方式不合法时回落到第一个合法方式
    const preset = props.presetAction ?? 'hide'
    const presetDenied = denyOf(preset) !== null
    const firstAvailable = availableActions.value.find((option) => !option.deny)?.value
    form.value.action = presetDenied ? (firstAvailable ?? 'hide') : preset
    form.value.reasonPreset = ''
    form.value.reasonCustom = ''
    formRef.value?.clearValidate()
  }
})

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  if (!props.comment) return
  const deny = denyOf(form.value.action)
  if (deny) {
    ElMessage.warning(deny)
    return
  }
  if (!finalReason.value) {
    ElMessage.warning('处理原因必填（请选择预设原因或填写自定义原因）')
    return
  }
  // 删除为不可恢复操作：明确的二次确认
  if (form.value.action === 'delete') {
    const ok = await ElMessageBox.confirm(
      `确定删除评论 #${props.comment.id} 吗？删除为不可恢复操作，用户端将永久不可见（后续仅可通过申诉复核救济）。`,
      '删除二次确认',
      { type: 'error', confirmButtonText: '确定删除', cancelButtonText: '再想想' },
    )
    if (!ok) return
  }
  submitting.value = true
  try {
    const payload = { id: props.comment.id, reason: finalReason.value }
    if (form.value.action === 'hide') {
      await hideComment(payload)
      ElMessage.success('已隐藏，可随时恢复')
    } else if (form.value.action === 'delete') {
      await deleteComment(payload)
      ElMessage.success('已删除，操作已留痕')
    } else {
      await restoreComment(payload)
      ElMessage.success('已恢复为正常状态')
    }
    visible.value = false
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.handle {
  &__excerpt {
    max-height: 100px;
    padding: 10px 12px;
    overflow: hidden;
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
    border-radius: 6px;
    white-space: pre-wrap;
    word-break: break-all;
  }

  &__tip {
    width: 100%;
    padding: 8px 10px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border-radius: 4px;
  }
}
</style>