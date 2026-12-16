<template>
  <el-dialog
    v-model="visible"
    :title="isSingle ? `调整标签：${props.artists[0]?.name ?? ''}` : '批量调整标签'"
    width="640px"
    :close-on-click-modal="false"
    :before-close="beforeClose"
  >
    <!-- 步骤 1：选择标签与模式 -->
    <template v-if="phase === 'form'">
      <!-- 影响范围：可点击 × 移出歌手 -->
      <div class="tag-dialog__scope">
        <div class="tag-dialog__scope-title">
          影响范围：共 {{ effectiveArtists.length }} 位歌手
          <span v-if="lockedArtists.length > 0" class="tag-dialog__scope-locked">
            （{{ lockedArtists.length }} 位待审核将被跳过，实际调整 {{ affectedCount }} 位）
          </span>
        </div>
        <div class="tag-dialog__scope-list">
          <el-tag
            v-for="artist in effectiveArtists"
            :key="artist.id"
            :type="artist.auditStatus === 'pending' ? 'warning' : 'info'"
            size="small"
            :closable="!isSingle"
            disable-transitions
            @close="excludeArtist(artist)"
          >
            {{ artist.name }}{{ artist.auditStatus === 'pending' ? '（锁定）' : '' }}
          </el-tag>
        </div>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="88px" @submit.prevent>
        <el-form-item label="调整模式">
          <el-radio-group v-model="form.mode" @change="onModeChange">
            <el-radio v-for="item in MODE_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-radio>
          </el-radio-group>
          <div class="tag-dialog__mode-desc">
            {{ MODE_OPTIONS.find((item) => item.value === form.mode)?.desc }}
          </div>
        </el-form-item>
        <el-form-item label="标签" prop="tags">
          <el-select
            v-model="form.tags"
            multiple
            filterable
            allow-create
            default-first-option
            :placeholder="form.mode === 'remove' ? '选择要移除的标签（仅列出已有标签）' : '选择或输入标签后回车'"
            style="width: 100%"
          >
            <el-option v-for="tag in tagOptions" :key="tag" :label="tag" :value="tag" />
          </el-select>
        </el-form-item>
        <div v-if="form.mode === 'replace'" class="tag-dialog__warn">
          覆盖模式会清空歌手已有风格标签，仅保留本次所选标签；如只是补充标签请使用"追加"。
        </div>
      </el-form>
    </template>

    <!-- 步骤 2：异步执行进度 -->
    <div v-else-if="phase === 'running'" class="tag-dialog__progress">
      <el-progress :percentage="progress" :stroke-width="10" />
      <div class="tag-dialog__hint">
        正在为 {{ affectedCount }} 位歌手{{ modeLabel }}标签，完成后将展示成功 / 失败条数（{{
          progress
        }}%）
      </div>
    </div>

    <!-- 步骤 3：执行结果 -->
    <template v-else-if="task">
      <el-result
        :icon="task.failCount === 0 ? 'success' : 'warning'"
        :title="`调整完成：成功 ${task.successCount} / 失败 ${task.failCount}`"
      >
        <template #sub-title>
          <span>操作已记入各歌手的操作记录；失败项不会影响已成功的歌手。</span>
        </template>
      </el-result>

      <el-table v-if="task.failures.length > 0" :data="task.failures" border size="small" max-height="200">
        <el-table-column prop="name" label="歌手" min-width="140" />
        <el-table-column prop="reason" label="失败原因" min-width="260" show-overflow-tooltip />
      </el-table>
    </template>

    <template #footer>
      <template v-if="phase === 'form'">
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">确定调整</el-button>
      </template>
      <template v-else-if="phase === 'running'">
        <el-button disabled>执行中…</el-button>
      </template>
      <template v-else>
        <el-button v-if="!isSingle" @click="reset">再次调整</el-button>
        <el-button type="primary" @click="visible = false">完成</el-button>
      </template>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { batchUpdateTags } from '@/api/artist'
import type { Artist, BatchTagPayload, ArtistTaskStatus } from '@/views/artist/types'
import { ARTIST_TAG_OPTIONS } from '@/views/artist/constants'
import { useArtistTaskPolling } from '@/views/artist/composables/useArtistTaskPolling'
import { confirmed, errorText } from '@/views/artist/utils'

/**
 * 批量调整标签弹窗：选择标签 → 选择调整模式（追加 / 移除 / 覆盖）→ 展示影响条数 →
 * 二次确认 → 异步执行（进度轮询）→ 成功 / 失败条数与失败原因。
 *
 * 业务规则：
 * - 待审核的歌手资料锁定，不参与调整，执行时被服务端跳过并计入失败（确认框中提前明示）
 * - 影响条数 = 勾选歌手数 - 锁定数；点击歌手标签的 × 可将其移出本次调整
 * - 单个歌手的"分类标签"入口复用本弹窗（artists 仅一项）
 */
const props = defineProps<{
  /** 待调整的歌手（列表勾选的多行，或单行的"分类标签"入口） */
  artists: Artist[]
}>()

const emit = defineEmits<{
  /** 任务执行完成（无论是否有失败），父组件刷新列表 */
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

type Phase = 'form' | 'running' | 'done'

const phase = ref<Phase>('form')
const formRef = ref<FormInstance | null>(null)
const submitting = ref(false)

/** 调整模式说明（追加 / 移除 / 覆盖） */
const MODE_OPTIONS: Array<{ value: BatchTagPayload['mode']; label: string; desc: string }> = [
  { value: 'append', label: '追加', desc: '保留已有标签，追加所选标签（自动去重）' },
  { value: 'remove', label: '移除', desc: '从已有标签中移除所选标签' },
  { value: 'replace', label: '覆盖', desc: '清空已有标签后替换为所选标签（谨慎使用）' },
]

const form = reactive({
  tags: [] as string[],
  mode: 'append' as BatchTagPayload['mode'],
})

const rules: FormRules = {
  tags: [{ required: true, type: 'array', min: 1, message: '请至少选择一个标签', trigger: 'change' }],
}

/** 被用户移出本次调整的歌手 ID */
const excludedIds = ref<number[]>([])

const effectiveArtists = computed(() =>
  props.artists.filter((artist) => !excludedIds.value.includes(artist.id)),
)

/** 待审核 = 资料锁定，服务端执行时会跳过并计入失败 */
const lockedArtists = computed(() => effectiveArtists.value.filter((item) => item.auditStatus === 'pending'))

/** 实际会被调整的歌手数（影响条数） */
const affectedCount = computed(() => effectiveArtists.value.length - lockedArtists.value.length)

/** 移除模式的候选：所选歌手身上实际存在的标签（避免移除不存在的标签） */
const existingTags = computed(() => {
  const set = new Set<string>()
  effectiveArtists.value.forEach((artist) => artist.tags.forEach((tag) => set.add(tag)))
  return [...set]
})

const tagOptions = computed(() => (form.mode === 'remove' ? existingTags.value : ARTIST_TAG_OPTIONS))

const modeLabel = computed(() => MODE_OPTIONS.find((item) => item.value === form.mode)?.label ?? '')

watch(visible, (open) => {
  if (!open) return
  reset()
})

function reset(): void {
  stop()
  phase.value = 'form'
  form.tags = []
  form.mode = 'append'
  excludedIds.value = []
  submitting.value = false
  task.value = null
  formRef.value?.clearValidate()
}

function excludeArtist(artist: Artist): void {
  excludedIds.value.push(artist.id)
  // 切换歌手范围后，移除模式下已选标签可能已不存在，需清空重选
  if (form.mode === 'remove') form.tags = form.tags.filter((tag) => existingTags.value.includes(tag))
}

function onModeChange(): void {
  // 不同模式的候选不同，切换后清空已选标签避免提交无效组合
  form.tags = []
  formRef.value?.clearValidate('tags')
}

// ---------- 异步执行 ----------

const { progress, running, start, stop } = useArtistTaskPolling()
const task = ref<ArtistTaskStatus | null>(null)

async function handleSubmit(): Promise<void> {
  await formRef.value?.validate()
  if (effectiveArtists.value.length === 0) {
    ElMessage.warning('请至少保留一位歌手')
    return
  }
  if (affectedCount.value === 0) {
    ElMessage.warning('所选歌手全部处于"待审核"状态（资料锁定），无法调整标签')
    return
  }
  // 敏感操作二次确认：明示影响条数与将被跳过的锁定歌手
  const lockedText =
    lockedArtists.value.length > 0
      ? `其中 ${lockedArtists.value.length} 位处于"待审核"（资料锁定）将被跳过并计入失败（如：${lockedArtists.value
          .slice(0, 3)
          .map((item) => item.name)
          .join('、')}）。`
      : ''
  const actionText =
    form.mode === 'append'
      ? `追加标签「${form.tags.join('、')}」（保留已有标签）`
      : form.mode === 'remove'
        ? `移除标签「${form.tags.join('、')}」`
        : `将风格标签覆盖为「${form.tags.join('、')}」（已有标签将被清空）`
  const ok = await confirmed(
    `将为 ${affectedCount.value} 位歌手${actionText}。${lockedText}该操作异步执行并记入操作记录，确定执行吗？`,
    '批量调整标签确认',
    '确定执行',
  )
  if (!ok) return
  submitting.value = true
  try {
    const payload: BatchTagPayload = {
      ids: effectiveArtists.value.map((item) => item.id),
      tags: form.tags,
      mode: form.mode,
    }
    const { taskId } = (await batchUpdateTags(payload)) as { taskId: string }
    phase.value = 'running'
    start(taskId, {
      onDone: (result) => {
        task.value = result
        phase.value = 'done'
        submitting.value = false
        if (result.failCount === 0) {
          ElMessage.success(`批量调整完成：成功 ${result.successCount} 位歌手`)
        } else {
          ElMessage.warning(`批量调整完成：成功 ${result.successCount} 位，失败 ${result.failCount} 位`)
        }
        emit('success')
      },
      onTimeout: () => {
        phase.value = 'form'
        submitting.value = false
        ElMessage.info('任务处理时间较长，请稍后在任务中心查看结果')
      },
      onError: (message) => {
        phase.value = 'form'
        submitting.value = false
        ElMessage.error(message)
      },
    })
  } catch (err) {
    submitting.value = false
    ElMessage.error(errorText(err))
  }
}

/** 执行中禁止关闭弹窗（避免轮询悬挂） */
function beforeClose(done: () => void): void {
  if (running.value) {
    ElMessage.warning('任务执行中，请稍候')
    return
  }
  done()
}

const isSingle = computed(() => props.artists.length === 1)
</script>
<style scoped lang="scss">
.tag-dialog {
  &__scope {
    padding: 10px 12px;
    margin-bottom: 14px;
    background: var(--el-fill-color-light);
    border-radius: 6px;
  }

  &__scope-title {
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--el-text-color-primary);
  }

  &__scope-locked {
    color: var(--el-color-warning);
  }

  &__scope-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-height: 96px;
    overflow: auto;
  }

  &__mode-desc,
  &__hint {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__warn {
    padding: 8px 10px;
    margin-left: 88px;
    font-size: 12px;
    color: var(--el-color-warning-dark-2);
    background: var(--el-color-warning-light-9);
    border-radius: 4px;
  }

  &__progress {
    padding: 12px 4px;
  }

  &__hint {
    margin-top: 8px;
  }
}
</style>