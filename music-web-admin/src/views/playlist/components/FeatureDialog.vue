<template>
  <el-dialog
    v-model="visible"
    :title="`精选设置 - ${playlist?.name ?? ''}`"
    width="640px"
    :close-on-click-modal="false"
  >
    <div v-loading="schedulesLoading" class="feature">
      <!-- 客户端预检：同推荐位时间冲突提示管理员（提交时服务端仍会最终校验） -->
      <el-alert
        v-if="conflictSchedules.length > 0"
        type="warning"
        :closable="false"
        show-icon
        class="feature__alert"
        :title="`推荐位「${form.position}」在所选时间段已有 ${conflictSchedules.length} 条排期，提交将被拒绝`"
      >
        <div v-for="item in conflictSchedules" :key="item.id" class="feature__conflict">
          「{{ item.playlistName }}」：{{ item.startTime }} ~ {{ item.endTime }}
        </div>
      </el-alert>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="推荐位" prop="position">
          <el-select v-model="form.position" style="width: 240px">
            <el-option v-for="item in FEATURE_POSITIONS" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="排期时间" prop="timeRange">
          <el-date-picker
            v-model="form.timeRange"
            type="datetimerange"
            value-format="YYYY-MM-DD HH:mm:ss"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            style="width: 380px"
          />
        </el-form-item>
        <el-form-item label="展示顺序" prop="sortOrder">
          <el-input-number v-model="form.sortOrder" :min="1" :max="99" controls-position="right" />
          <span class="feature__hint">数字越小展示越靠前</span>
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="form.enabled" active-text="启用" inactive-text="停用" />
        </el-form-item>
      </el-form>

      <!-- 该歌单的现有排期 -->
      <template v-if="ownSchedules.length > 0">
        <div class="feature__section-title">该歌单的现有排期</div>
        <el-table :data="ownSchedules" size="small" border>
          <el-table-column prop="position" label="推荐位" width="120" />
          <el-table-column prop="startTime" label="开始时间" width="160" />
          <el-table-column prop="endTime" label="结束时间" width="160" />
          <el-table-column prop="sortOrder" label="顺序" width="70" align="center" />
          <el-table-column label="状态" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="row.enabled ? 'success' : 'info'" size="small">
                {{ row.enabled ? '启用中' : '已停用' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="createTime" label="创建时间">
            <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
          </el-table-column>
        </el-table>
      </template>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { setFeature, getFeatureSchedules } from '@/api/playlist'
import type { FeatureSchedule, Playlist } from '@/views/playlist/types'
import { FEATURE_POSITIONS } from '@/views/playlist/constants'
import { errorText } from '@/views/playlist/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 精选设置弹窗：推荐位、起止时间、展示顺序、启用状态。
 * 打开时拉取全部排期做客户端预检（同推荐位时间重叠 → 顶部警告提示管理员，
 * 服务端仍做最终校验并拒绝冲突排期）；同时展示该歌单的现有排期。
 */
const props = defineProps<{
  playlist: Playlist | null
}>()

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 精选设置成功（父组件刷新列表与详情） */
  success: []
}>()

// ---------- 表单 ----------

const formRef = ref<{ validate: () => Promise<void>; clearValidate: () => void } | null>(null)
const form = ref({
  position: FEATURE_POSITIONS[0] ?? '首页 Banner',
  /** [开始, 结束]，value-format 与后端 YYYY-MM-DD HH:mm:ss 对齐 */
  timeRange: undefined as [string, string] | undefined,
  sortOrder: 1,
  enabled: true,
})

const rules = {
  position: [{ required: true, message: '请选择推荐位', trigger: 'change' }],
  timeRange: [{ required: true, message: '请选择排期起止时间', trigger: 'change' }],
  sortOrder: [{ required: true, message: '请填写展示顺序', trigger: 'blur' }],
}

// ---------- 排期预检 ----------

const schedulesLoading = ref(false)
/** 全部排期（冲突预检用） */
const allSchedules = ref<FeatureSchedule[]>([])
/** 该歌单的现有排期（弹窗内展示） */
const ownSchedules = computed(() =>
  allSchedules.value.filter((item) => item.playlistId === props.playlist?.id),
)

/** 与所选推荐位 / 时间冲突的排期（客户端预检，仅提示，最终以后端校验为准） */
const conflictSchedules = computed(() => {
  const range = form.value.timeRange
  if (!range) return []
  const [start, end] = range
  return allSchedules.value.filter(
    (item) =>
      item.playlistId !== props.playlist?.id &&
      item.enabled &&
      item.position === form.value.position &&
      item.startTime <= end &&
      item.endTime >= start,
  )
})

async function loadSchedules(): Promise<void> {
  schedulesLoading.value = true
  try {
    allSchedules.value = (await getFeatureSchedules()) as FeatureSchedule[]
  } catch (err) {
    ElMessage.error(errorText(err))
    allSchedules.value = []
  } finally {
    schedulesLoading.value = false
  }
}

watch(
  () => [visible.value, props.playlist?.id],
  ([open]) => {
    if (open) {
      // 默认排期：明天开始、持续 7 天，管理员通常在此基础上微调
      const start = new Date(Date.now() + 86400_000)
      const end = new Date(Date.now() + 8 * 86400_000)
      const pad = (value: number): string => String(value).padStart(2, '0')
      const fmt = (d: Date, time: string): string =>
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`
      form.value = {
        position: FEATURE_POSITIONS[0] ?? '首页 Banner',
        timeRange: [fmt(start, '00:00:00'), fmt(end, '23:59:59')],
        sortOrder: 1,
        enabled: true,
      }
      formRef.value?.clearValidate()
      void loadSchedules()
    }
  },
)

const submitting = ref(false)

async function handleSubmit(): Promise<void> {
  if (!props.playlist) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const range = form.value.timeRange
  if (!range) return
  submitting.value = true
  try {
    await setFeature({
      id: props.playlist.id,
      position: form.value.position,
      startTime: range[0],
      endTime: range[1],
      sortOrder: form.value.sortOrder,
      enabled: form.value.enabled,
    })
    ElMessage.success('已加入精选，排期生效')
    visible.value = false
    emit('success')
  } catch (err) {
    // 排期冲突等服务端校验错误：silent 接口由调用方展示完整冲突明细
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.feature {
  &__alert {
    margin-bottom: 14px;
  }

  &__conflict {
    font-size: 12px;
    line-height: 1.8;
  }

  &__hint {
    margin-left: 10px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__section-title {
    margin: 10px 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}
</style>