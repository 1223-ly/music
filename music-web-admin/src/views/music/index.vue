<template>
  <div class="app-container">
    <!-- 页面头部：标题 + 说明 + 主操作 -->
    <el-card class="page-card music-header">
      <div class="music-header__row">
        <div>
          <h2 class="music-header__title">音乐管理</h2>
          <div class="music-header__desc">
            歌曲全生命周期管理：上传、审核、上下架、资源校验与版权信息维护
          </div>
        </div>
        <div class="music-header__actions">
          <el-button v-if="canOperate" type="primary" :icon="Upload" @click="openUpload">
            上传歌曲
          </el-button>
          <el-button v-if="canImport" :icon="Download" @click="importVisible = true">
            批量导入
          </el-button>
        </div>
      </div>
    </el-card>

    <el-card class="page-card mt-12">
      <SongFilter :model="filters" @search="onSearch" />

      <!-- 操作栏：批量操作 + 已选条数 -->
      <div class="music-toolbar">
        <template v-if="selectedRows.length > 0">
          <span class="music-toolbar__count">已选 {{ selectedRows.length }} 首</span>
          <el-tag
            v-if="invalidSelection.length > 0"
            type="danger"
            size="small"
            effect="plain"
          >
            {{ invalidSelection.length }} 首状态不允许上架，将被跳过
          </el-tag>
          <template v-if="canOperate">
            <el-button
              size="small"
              type="success"
              plain
              :icon="Refresh"
              @click="handleBatch('publish')"
            >
              批量上架
            </el-button>
            <el-button size="small" type="warning" plain @click="handleBatch('unpublish')">
              批量下架
            </el-button>
            <el-button size="small" type="danger" plain @click="handleBatchDelete"
              >批量删除</el-button
            >
          </template>
        </template>
        <span v-else class="music-toolbar__tip">勾选歌曲后可进行批量操作</span>
        <div class="music-toolbar__right">
          <el-button size="small" :icon="Download" @click="handleExport">导出</el-button>
          <el-button size="small" :icon="Refresh" @click="refresh(false)">刷新</el-button>
        </div>
      </div>

      <SongTable
        ref="tableRef"
        :fetch="fetchPage"
        :params="{ ...filters }"
        @action="onRowAction"
        @selection-change="selectedRows = $event"
      />
    </el-card>

    <!-- 弹窗 / 抽屉 -->
    <SongUploadDrawer v-model="uploadVisible" :song="editSong" @success="refresh(false)" />
    <SongDetailDrawer
      v-model="detailVisible"
      :song-id="detailSongId"
      @edit-copyright="
        (song) => {
          copyrightSong = song
          copyrightVisible = true
        }
      "
    />
    <BatchImportDialog v-model="importVisible" @success="refresh(true)" />
    <CopyrightDialog v-model="copyrightVisible" :song="copyrightSong" @success="refresh(false)" />
    <ReplaceResourceDialog v-model="replaceVisible" :song="replaceSong" @success="refresh(false)" />
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElNotification } from 'element-plus'
import { Upload, Download, Refresh } from '@element-plus/icons-vue'
import {
  batchPublish,
  batchUnpublish,
  getTaskStatus,
  publish as publishSong,
  remove as removeSong,
  retrieve,
  unpublish as unpublishSong,
} from '@/api/music'
import type { MusicTaskStatus, Song } from '@/views/music/types'
import type { PageResult } from '@/types/api'
import { hasPermission } from '@/composables/permission'
import BatchImportDialog from '@/views/music/components/BatchImportDialog.vue'
import CopyrightDialog from '@/views/music/components/CopyrightDialog.vue'
import ReplaceResourceDialog from '@/views/music/components/ReplaceResourceDialog.vue'
import SongDetailDrawer from '@/views/music/components/SongDetailDrawer.vue'
import SongFilter from '@/views/music/components/SongFilter.vue'
import SongTable from '@/views/music/components/SongTable.vue'
import SongUploadDrawer from '@/views/music/components/SongUploadDrawer.vue'
import { batchDenyReason } from '@/views/music/constants'

defineOptions({ name: 'Music' })

const route = useRoute()

// ---------- 筛选（setup 阶段读取下钻 query，如总览"歌曲总数"带 status 进入） ----------

const filters = reactive({
  name: '',
  artist: '',
  album: '',
  category: '',
  status: '' as Song['status'] | '',
  createTimeRange: undefined as [string, string] | undefined,
  updateTimeRange: undefined as [string, string] | undefined,
})

if (typeof route.query.status === 'string' && route.query.status) {
  filters.status = route.query.status as Song['status']
}

const tableRef = ref<InstanceType<typeof SongTable> | null>(null)

/** 最近一次加载的当前页数据（导出用） */
const lastPageRows = ref<Song[]>([])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<Song>> {
  const { createTimeRange, updateTimeRange, ...rest } = filters
  const result = (await retrieve({
    ...rest,
    ...(createTimeRange
      ? { createTimeStart: createTimeRange[0], createTimeEnd: createTimeRange[1] }
      : {}),
    ...(updateTimeRange
      ? { updateTimeStart: updateTimeRange[0], updateTimeEnd: updateTimeRange[1] }
      : {}),
    // DataTable 的分页键为 pageNum，本模块契约键为 page
    page: query.pageNum,
    pageSize: query.pageSize,
    sortField: query.sortField,
    sortOrder: query.sortOrder,
  })) as PageResult<Song>
  lastPageRows.value = result.list
  return result
}

// ---------- 权限 ----------

const canOperate = hasPermission('music:operate')
const canImport = hasPermission('music:import')

// ---------- 多选与批量操作 ----------

const selectedRows = ref<Song[]>([])

/** 批量操作的"异常项"：状态不允许流转的歌曲将被跳过并计入失败 */
const invalidSelection = computed(() =>
  selectedRows.value.filter((row) => batchDenyReason(row.status, 'publish') !== null),
)

const taskTimers = new Set<number>()

onUnmounted(() => {
  taskTimers.forEach((timer) => window.clearInterval(timer))
  taskTimers.clear()
})

/** 异步任务轮询：完成通知成功/失败与失败原因 */
function pollTask(taskId: string, actionLabel: string, onDone: () => void): void {
  const startAt = Date.now()
  const timer = window.setInterval(async () => {
    try {
      const task: MusicTaskStatus = await getTaskStatus(taskId)
      if (task.status === 'success') {
        stop()
        const failureText =
          task.failCount > 0
            ? `，失败 ${task.failCount}${task.failures.length > 0 ? `：${task.failures.map((item) => `${item.name}（${item.reason}）`).join('；')}` : ''}`
            : ''
        ElNotification({
          title: `${actionLabel}完成`,
          message: `成功 ${task.successCount} 首${failureText}`,
          type: task.failCount > 0 ? 'warning' : 'success',
          duration: task.failCount > 0 ? 15_000 : 6000,
        })
        onDone()
      } else if (Date.now() - startAt > 60_000) {
        stop()
        ElMessage.info('任务处理时间较长，请稍后在任务中心查看')
      }
    } catch {
      stop()
      ElMessage.error('任务状态查询失败，请到任务中心查看')
    }
  }, 1500)
  taskTimers.add(timer)

  function stop(): void {
    window.clearInterval(timer)
    taskTimers.delete(timer)
  }
}

function refresh(resetPage = false): void {
  tableRef.value?.refresh(resetPage)
  selectedRows.value = []
}

async function handleBatch(action: 'publish' | 'unpublish'): Promise<void> {
  const label = action === 'publish' ? '上架' : '下架'
  const ids = selectedRows.value.map((row) => row.id)
  const invalid = selectedRows.value.filter((row) => batchDenyReason(row.status, action))
  const invalidText =
    invalid.length > 0
      ? `其中 ${invalid.length} 首状态不允许${label}将被跳过（如：${invalid
          .slice(0, 3)
          .map((row) => row.name)
          .join('、')}）`
      : ''
  await ElMessageBox.confirm(
    `将批量${label}选中的 ${ids.length} 首歌曲。${invalidText}确定执行吗？`,
    `批量${label}确认`,
    { type: 'warning', confirmButtonText: `确定${label}`, cancelButtonText: '取消' },
  )
  const { taskId } = (await (action === 'publish' ? batchPublish(ids) : batchUnpublish(ids))) as {
    taskId: string
  }
  ElMessage.success('批量任务已提交，可在任务中心查看进度')
  pollTask(taskId, `批量${label}`, () => refresh(false))
}

async function handleBatchDelete(): Promise<void> {
  const ids = selectedRows.value.map((row) => row.id)
  await ElMessageBox.confirm(
    `将删除选中的 ${ids.length} 首歌曲（移入回收站）。该操作不可轻易恢复，确定执行吗？`,
    '批量删除确认',
    { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
  )
  await removeSong(ids)
  ElMessage.success('删除完成，操作已记录')
  refresh(false)
}

// ---------- 导出：当前页数据本地生成 CSV（真实环境可切换为异步导出任务） ----------

function handleExport(): void {
  ElMessageBox.confirm('将导出当前页的歌曲数据为 CSV 文件，确定执行吗？', '导出确认', {
    type: 'warning',
    confirmButtonText: '导出',
    cancelButtonText: '取消',
  })
    .then(() => {
      const header = [
        '歌曲ID',
        '歌曲名称',
        '歌手',
        '专辑',
        '时长(秒)',
        '分类',
        '状态',
        '播放量',
        '更新时间',
        '操作人',
      ]
      const lines = lastPageRows.value.map((row) =>
        [
          row.id,
          row.name,
          row.artistNames.join(' / '),
          row.albumName,
          row.durationSec,
          row.category,
          row.status,
          row.playCount,
          row.updateTime,
          row.operator,
        ]
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(','),
      )
      // \uFEFF BOM 保证 Excel 打开中文不乱码
      const csv = '\uFEFF' + [header.join(','), ...lines].join('\n')
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `歌曲列表-${new Date().toISOString().slice(0, 10)}.csv`
      link.click()
      URL.revokeObjectURL(link.href)
      ElMessage.success('已导出当前页数据')
    })
    .catch(() => {})
}

// ---------- 弹窗 / 抽屉状态 ----------

const uploadVisible = ref(false)
const editSong = ref<Song | null>(null)
const detailVisible = ref(false)
const detailSongId = ref<number | null>(null)
const importVisible = ref(false)
const copyrightSong = ref<Song | null>(null)
const copyrightVisible = ref(false)
const replaceSong = ref<Song | null>(null)
const replaceVisible = ref(false)

function openUpload(): void {
  editSong.value = null
  uploadVisible.value = true
}

/** 统一行动作分发（SongTable emit('action', action, row)） */
async function onRowAction(action: string, row: Song): Promise<void> {
  switch (action) {
    case 'detail':
      detailSongId.value = row.id
      detailVisible.value = true
      break
    case 'edit':
      editSong.value = row
      uploadVisible.value = true
      break
    case 'publish':
      await ElMessageBox.confirm(`确定上架歌曲「${row.name}」吗？`, '上架确认', {
        type: 'success',
        confirmButtonText: '确定上架',
        cancelButtonText: '取消',
      })
      await publishSong(row.id)
      ElMessage.success('已上架，操作已记录')
      refresh(false)
      break
    case 'unpublish':
      await ElMessageBox.confirm(
        `确定下架歌曲「${row.name}」吗？下架后用户端将不可播放。`,
        '下架确认',
        {
          type: 'warning',
          confirmButtonText: '确定下架',
          cancelButtonText: '取消',
        },
      )
      await unpublishSong(row.id)
      ElMessage.success('已下架，操作已记录')
      refresh(false)
      break
    case 'replace':
      replaceSong.value = row
      replaceVisible.value = true
      break
    case 'copyright':
      copyrightSong.value = row
      copyrightVisible.value = true
      break
    case 'audit':
      // 审核记录在详情抽屉中查看
      detailSongId.value = row.id
      detailVisible.value = true
      break
    case 'delete':
      await ElMessageBox.confirm(`确定删除歌曲「${row.name}」吗？歌曲将移入回收站。`, '删除确认', {
        type: 'warning',
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
      })
      await removeSong([row.id])
      ElMessage.success('已删除，操作已记录')
      refresh(false)
      break
  }
}

function onSearch(): void {
  // 查询后回到第一页（DataTable refresh(true)）
  refresh(true)
}
</script>
<style scoped lang="scss">
.music-header {
  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__title {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }

  &__desc {
    margin-top: 4px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__actions {
    display: flex;
    gap: 8px;
  }
}

.mt-12 {
  margin-top: 12px;
}

.music-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 10px;

  &__count {
    font-size: 13px;
    color: var(--el-color-primary);
  }

  &__tip {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__right {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
  }
}
</style>