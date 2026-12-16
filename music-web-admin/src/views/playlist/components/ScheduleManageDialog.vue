<template>
  <el-dialog
    v-model="visible"
    title="精选位排期管理"
    width="880px"
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="schedule">
      <!-- 冲突提示：同推荐位启用中且时间重叠（存量数据 / 服务端校验兜底） -->
      <el-alert
        v-if="conflicts.length > 0"
        type="error"
        :closable="false"
        show-icon
        class="schedule__alert"
        :title="`检测到 ${conflicts.length} 组时间冲突的排期，请调整时间或停用其中一条`"
      >
        <div v-for="(pair, index) in conflicts" :key="index" class="schedule__conflict">
          「{{ pair.left.position }}」：「{{ pair.left.playlistName }}」（{{ pair.left.startTime }} ~
          {{ pair.left.endTime }}）与「{{ pair.right.playlistName }}」（{{ pair.right.startTime }} ~
          {{ pair.right.endTime }}）重叠
        </div>
      </el-alert>

      <el-table :data="schedules" size="small" border>
        <el-table-column prop="position" label="推荐位" width="110" />
        <el-table-column prop="playlistName" label="歌单" min-width="140" show-overflow-tooltip />
        <el-table-column prop="startTime" label="开始时间" width="155" />
        <el-table-column prop="endTime" label="结束时间" width="155" />
        <el-table-column label="顺序" width="110" align="center">
          <template #default="{ row }">
            <span>{{ row.sortOrder }}</span>
            <el-button
              link
              type="primary"
              size="small"
              class="schedule__move"
              @click="move(row as FeatureSchedule, -1)"
            >
              ↑
            </el-button>
            <el-button
              link
              type="primary"
              size="small"
              @click="move(row as FeatureSchedule, 1)"
            >
              ↓
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.enabled ? 'success' : 'info'" size="small">
              {{ row.enabled ? '启用中' : '已停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="创建时间" width="155">
          <template #default="{ row }">{{ formatDateTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="90" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              link
              :type="(row as FeatureSchedule).enabled ? 'warning' : 'success'"
              size="small"
              :loading="toggling === (row as FeatureSchedule).id"
              @click="handleToggle(row as FeatureSchedule)"
            >
              {{ (row as FeatureSchedule).enabled ? '停用' : '启用' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 未来排期预览 -->
      <template v-if="futureSchedules.length > 0">
        <div class="schedule__section-title">未来排期预览</div>
        <el-timeline>
          <el-timeline-item
            v-for="item in [...futureSchedules].sort((a, b) => a.startTime.localeCompare(b.startTime))"
            :key="item.id"
            :timestamp="`${item.startTime} 起`"
            placement="top"
          >
            「{{ item.playlistName }}」进入{{ item.position }}（{{ item.endTime }} 止，顺序
            {{ item.sortOrder }}）
          </el-timeline-item>
        </el-timeline>
      </template>
    </div>

    <template #footer>
      <el-button
        type="primary"
        plain
        :loading="savingOrder"
        :disabled="!orderDirty"
        @click="handleSaveOrder"
      >
        保存排序
      </el-button>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  getFeatureSchedules,
  updateScheduleEnabled,
  updateScheduleOrder,
} from '@/api/playlist'
import type { FeatureSchedule } from '@/views/playlist/types'
import { errorText } from '@/views/playlist/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 精选位排期管理弹窗：全部排期列表（按推荐位 + 顺序排列）、
 * 时间冲突检测提示（存量数据可能存在冲突）、启用 / 停用（服务端校验冲突）、
 * 同推荐位内上移 / 下移调整顺序（保存后按 1..N 重排）、未来排期预览。
 */
const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 排期变化（启停 / 顺序影响歌单精选状态，父组件刷新列表） */
  changed: []
}>()

// ---------- 数据 ----------

const loading = ref(false)
const schedules = ref<FeatureSchedule[]>([])

async function load(): Promise<void> {
  loading.value = true
  try {
    const list = (await getFeatureSchedules()) as FeatureSchedule[]
    // 按 推荐位 -> 顺序 -> id 排列，保证同推荐位内上下移语义清晰
    schedules.value = [...list].sort(
      (a, b) => a.position.localeCompare(b.position) || a.sortOrder - b.sortOrder || a.id - b.id,
    )
  } catch (err) {
    ElMessage.error(errorText(err))
    schedules.value = []
  } finally {
    loading.value = false
  }
}

watch(visible, (open) => {
  if (open) void load()
})

// ---------- 冲突检测：同推荐位、启用中、时间重叠 ----------

interface ConflictPair {
  left: FeatureSchedule
  right: FeatureSchedule
}

const conflicts = computed<ConflictPair[]>(() => {
  const pairs: ConflictPair[] = []
  const enabled = schedules.value.filter((item) => item.enabled)
  for (let i = 0; i < enabled.length; i++) {
    for (let j = i + 1; j < enabled.length; j++) {
      const left = enabled[i]
      const right = enabled[j]
      if (
        left &&
        right &&
        left.position === right.position &&
        left.startTime <= right.endTime &&
        left.endTime >= right.startTime
      ) {
        pairs.push({ left, right })
      }
    }
  }
  return pairs
})

// ---------- 启用 / 停用 ----------

const toggling = ref<number | null>(null)

async function handleToggle(schedule: FeatureSchedule): Promise<void> {
  const enabling = !schedule.enabled
  if (enabling) {
    // 启用前二次确认（敏感操作：影响用户端展示）
    try {
      await ElMessageBox.confirm(
        `确定启用歌单「${schedule.playlistName}」在推荐位「${schedule.position}」的排期（${schedule.startTime} ~ ${schedule.endTime}）吗？启用后该时段内用户端可见。`,
        '启用排期确认',
        { type: 'warning', confirmButtonText: '确定启用', cancelButtonText: '取消' },
      )
    } catch {
      return
    }
  }
  toggling.value = schedule.id
  try {
    await updateScheduleEnabled({ id: schedule.id, enabled: enabling })
    ElMessage.success(enabling ? '排期已启用' : '排期已停用')
    schedule.enabled = enabling
    emit('changed')
  } catch (err) {
    // 启用冲突：服务端返回完整冲突明细
    ElMessage.error(errorText(err))
  } finally {
    toggling.value = null
  }
}

// ---------- 顺序调整（同推荐位内上移 / 下移，保存后按 1..N 重排） ----------

const orderDirty = ref(false)

function move(schedule: FeatureSchedule, direction: -1 | 1): void {
  // 找同推荐位内相邻的排期交换
  const group = schedules.value.filter((item) => item.position === schedule.position)
  const index = group.findIndex((item) => item.id === schedule.id)
  const target = group[index + direction]
  if (!target) return
  // 交换两条的 sortOrder（本地状态，点"保存排序"后提交）
  const temp = schedule.sortOrder
  schedule.sortOrder = target.sortOrder
  target.sortOrder = temp
  // 重新按推荐位 + 顺序排列
  schedules.value = [...schedules.value].sort(
    (a, b) => a.position.localeCompare(b.position) || a.sortOrder - b.sortOrder || a.id - b.id,
  )
  orderDirty.value = true
}

const savingOrder = ref(false)

async function handleSaveOrder(): Promise<void> {
  savingOrder.value = true
  try {
    // 提交全部排期的目标顺序（服务端校验集合一致后按 1..N 重排）
    await updateScheduleOrder(schedules.value.map((item) => item.id))
    ElMessage.success('展示顺序已保存')
    orderDirty.value = false
    emit('changed')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    savingOrder.value = false
  }
}

// ---------- 未来排期预览 ----------

const nowText = computed(() => {
  const d = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

const futureSchedules = computed(() =>
  schedules.value.filter((item) => item.startTime > nowText.value && item.enabled),
)
</script>
<style scoped lang="scss">
.schedule {
  min-height: 200px;

  &__alert {
    margin-bottom: 12px;
  }

  &__conflict {
    font-size: 12px;
    line-height: 1.8;
  }

  &__move {
    margin-left: 6px;
  }

  &__section-title {
    margin: 16px 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}
</style>