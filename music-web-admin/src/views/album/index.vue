<template>
  <div class="app-container">
    <!-- 页面头部：标题 + 说明 + 主操作 -->
    <el-card class="page-card album-header">
      <div class="album-header__row">
        <div>
          <h2 class="album-header__title">专辑管理</h2>
          <div class="album-header__desc">
            专辑全生命周期管理：资料与封面维护、曲目关联与排序、多版本管理、完整性检查与展示控制
          </div>
        </div>
        <div class="album-header__actions">
          <el-button v-if="canOperate" type="primary" :icon="Plus" @click="openCreate">
            新增专辑
          </el-button>
          <el-button v-if="canImport" :icon="Upload" @click="importVisible = true">
            批量导入
          </el-button>
        </div>
      </div>
    </el-card>

    <el-card class="page-card mt-12">
      <AlbumFilter :model="filters" @search="onSearch" />

      <!-- 操作栏：批量操作 + 已选条数 -->
      <div class="album-toolbar">
        <template v-if="selectedRows.length > 0">
          <span class="album-toolbar__count">已选 {{ selectedRows.length }} 张专辑</span>
          <el-tag v-if="blockedShowRows.length > 0" type="warning" size="small" effect="plain">
            {{ blockedShowRows.length }} 张不可展示（草稿 / 完整性不通过），批量展示时将被跳过
          </el-tag>
          <template v-if="canOperate && !taskRunning">
            <el-button size="small" type="success" plain :icon="View" @click="handleBatchShow">
              批量展示
            </el-button>
            <el-button size="small" type="warning" plain :icon="Hide" @click="handleBatchHide">
              批量隐藏
            </el-button>
            <el-button size="small" type="primary" plain :icon="CircleCheck" @click="handleBatchValidate">
              批量校验
            </el-button>
          </template>
        </template>
        <span v-else class="album-toolbar__tip">勾选专辑后可进行批量操作</span>
        <div class="album-toolbar__right">
          <el-button size="small" :icon="CollectionTag" disabled title="批量操作执行中" v-if="taskRunning && selectedRows.length > 0">
            任务执行中…
          </el-button>
          <el-button size="small" :icon="Download" @click="handleExport">导出</el-button>
          <el-button size="small" :icon="Refresh" @click="refresh(false)">刷新</el-button>
        </div>
      </div>

      <AlbumTable
        ref="tableRef"
        :fetch="fetchPage"
        :params="{ ...filters }"
        @action="onRowAction"
        @selection-change="selectedRows = $event"
      />
    </el-card>

    <!-- 抽屉 -->
    <AlbumFormDrawer v-model="formVisible" :album="editingAlbum" @success="onMutateSuccess" />
    <AlbumDetailDrawer
      ref="detailRef"
      v-model="detailVisible"
      :album-id="detailAlbumId"
      @edit="
        (album) => {
          editingAlbum = album
          formVisible = true
        }
      "
      @songs="
        (album) => {
          songAlbum = album
          songVisible = true
        }
      "
      @versions="
        (album) => {
          versionAlbum = album
          versionVisible = true
        }
      "
    />

    <!-- 弹窗 -->
    <AlbumSongDialog v-model="songVisible" :album="songAlbum" @success="onMutateSuccess" />
    <CompletenessDialog
      v-model="completenessVisible"
      :album="completenessAlbum"
      @fix="onCompletenessFix"
    />
    <RelationValidateDialog v-model="validateVisible" :album="validateAlbum" />
    <VersionDialog v-model="versionVisible" :album="versionAlbum" @success="onMutateSuccess" />
    <BatchImportDialog v-model="importVisible" @success="refresh(true)" />

    <!-- 批量校验结果（页面内轻量弹窗） -->
    <el-dialog v-model="checkResultsVisible" title="批量校验结果" width="760px">
      <el-table :data="checkResults" border size="small">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="album-issues">
              <div v-for="(issue, index) in row.issues" :key="index" class="album-issues__item">
                {{ issue }}
              </div>
              <div v-if="row.issues.length === 0" class="album-issues__item album-issues__item--pass">
                未发现问题
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="albumName" label="专辑" min-width="160" />
        <el-table-column label="完整性" width="110">
          <template #default="{ row }">
            <el-tag
              :type="COMPLETENESS_META[row.completenessStatus as CompletenessStatus]?.tagType ?? 'info'"
              size="small"
            >
              {{ COMPLETENESS_META[row.completenessStatus as CompletenessStatus]?.label ?? row.completenessStatus }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="问题数" width="90">
          <template #default="{ row }">
            <el-tag v-if="row.issues.length > 0" type="warning" size="small" effect="plain">
              {{ row.issues.length }}
            </el-tag>
            <span v-else class="album-toolbar__tip">0</span>
          </template>
        </el-table-column>
        <el-table-column label="问题摘要" min-width="280">
          <template #default="{ row }">
            <span class="album-issues__brief">{{ row.issues.join('；') || '—' }}</span>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button type="primary" @click="checkResultsVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  CircleCheck,
  CollectionTag,
  Download,
  Plus,
  Refresh,
  Upload,
  View,
  Hide,
} from '@element-plus/icons-vue'
import { ElNotification } from 'element-plus'
import { batchHide, batchShow, batchValidate, remove as removeAlbums, retrieve, updateVisibility } from '@/api/album'
import type {
  Album,
  AlbumCheckResult,
  AlbumStatus,
  AlbumTaskStatus,
  CompletenessStatus,
  Paged,
} from '@/views/album/types'
import { COMPLETENESS_META, VISIBILITY_META, visibilityDenyReason } from '@/views/album/constants'
import type { PageResult } from '@/types/api'
import { hasPermission } from '@/composables/permission'
import { confirmed, errorText } from '@/views/album/utils'
import { useAlbumTaskPolling } from '@/views/album/composables/useAlbumTaskPolling'
import AlbumFilter from '@/views/album/components/AlbumFilter.vue'
import AlbumTable from '@/views/album/components/AlbumTable.vue'
import AlbumFormDrawer from '@/views/album/components/AlbumFormDrawer.vue'
import AlbumDetailDrawer from '@/views/album/components/AlbumDetailDrawer.vue'
import AlbumSongDialog from '@/views/album/components/AlbumSongDialog.vue'
import CompletenessDialog from '@/views/album/components/CompletenessDialog.vue'
import RelationValidateDialog from '@/views/album/components/RelationValidateDialog.vue'
import VersionDialog from '@/views/album/components/VersionDialog.vue'
import BatchImportDialog from '@/views/album/components/BatchImportDialog.vue'

/**
 * 专辑管理页面入口：只做区块编排、加载调度与事件分发。
 * - 展示流转规则（草稿 / 完整性不通过禁止展示）见 constants.ts，列表按钮与批量操作共用
 * - 批量展示 / 隐藏 / 校验为异步任务：二次确认（含异常项预览）→ 提交 → 轮询 → 通知
 * - 批量校验结果在页面内弹窗展示（每张专辑的完整性 + 关联校验问题明细）
 */
defineOptions({ name: 'Album' })

// ---------- 权限 ----------

const canOperate = hasPermission('album:operate')
const canImport = hasPermission('album:import')

// ---------- 筛选 ----------

const filters = reactive({
  name: '',
  artist: '',
  releaseDateRange: undefined as [string, string] | undefined,
  albumType: '',
  versionType: '',
  status: '' as AlbumStatus | '',
  completeness: '' as CompletenessStatus | '',
  createTimeRange: undefined as [string, string] | undefined,
})

/** 组装查询参数：跳过空条件，时间范围拆为 start / end */
function buildQuery(): Record<string, unknown> {
  const { releaseDateRange, createTimeRange, ...rest } = filters
  const query: Record<string, unknown> = { ...rest }
  if (releaseDateRange) {
    query.releaseDateStart = releaseDateRange[0]
    query.releaseDateEnd = releaseDateRange[1]
  }
  if (createTimeRange) {
    query.createTimeStart = createTimeRange[0]
    query.createTimeEnd = createTimeRange[1]
  }
  return query
}

const tableRef = ref<InstanceType<typeof AlbumTable> | null>(null)

/** 最近一次加载的当前页数据（导出用） */
const lastPageRows = ref<Album[]>([])

async function fetchPage(query: Record<string, unknown>): Promise<PageResult<Album>> {
  try {
    const result = (await retrieve({
      ...buildQuery(),
      page: query.pageNum,
      pageSize: query.pageSize,
      sortField: query.sortField,
      sortOrder: query.sortOrder,
    })) as Paged<Album>
    lastPageRows.value = result.list
    return result
  } catch (err) {
    // 接口为 silent 模式，区块内自行提示；返回空页让表格落到空状态
    ElMessage.error(errorText(err))
    lastPageRows.value = []
    return { list: [], total: 0 }
  }
}

function refresh(resetPage = false): void {
  tableRef.value?.refresh(resetPage)
  selectedRows.value = []
}

function onSearch(): void {
  // 查询后回到第一页
  refresh(true)
}

// ---------- 多选与批量操作（异步任务） ----------

const selectedRows = ref<Album[]>([])

/** 已选中但"不能展示"的专辑（草稿 / 完整性不通过），批量展示时将被跳过 */
const blockedShowRows = computed(() =>
  selectedRows.value.filter(
    (row) =>
      visibilityDenyReason(
        {
          status: row.status,
          visibility: row.visibility,
          completenessStatus: row.completenessStatus,
        },
        'show',
      ) !== null,
  ),
)

/** 已选中但已是隐藏状态的专辑，批量隐藏时将被跳过 */
const alreadyHiddenRows = computed(() =>
  selectedRows.value.filter((row) => row.visibility !== 'visible'),
)

// 任务执行状态直接取自轮询 composable 的 running（单一数据源，避免状态失同步卡住）
const { running: taskRunning, start } = useAlbumTaskPolling()

/** 提交批量任务并轮询；完成后通知并刷新（running 由 composable 自动复位） */
function runBatchTask(
  taskId: string,
  actionLabel: string,
  describe: (task: AlbumTaskStatus) => string,
): void {
  start(taskId, {
    onDone: (task) => {
      const failureText =
        task.failCount > 0
          ? `，失败 ${task.failCount}${task.failures.length > 0 ? `：${task.failures.map((item) => `${item.name}（${item.reason}）`).join('；')}` : ''}`
          : ''
      ElNotification({
        title: `${actionLabel}完成`,
        message: describe(task) + failureText,
        type: task.failCount > 0 ? 'warning' : 'success',
        duration: task.failCount > 0 ? 15_000 : 6000,
      })
      refresh(false)
    },
    onTimeout: () => {
      ElMessage.info('任务处理时间较长，请稍后在任务中心查看结果')
    },
    onError: (message) => {
      ElMessage.error(message)
    },
  })
}

/** 批量展示：完整性不通过 / 草稿的专辑将被跳过（确认框中预览异常项） */
async function handleBatchShow(): Promise<void> {
  const ids = selectedRows.value.map((row) => row.id)
  const blockedText =
    blockedShowRows.value.length > 0
      ? `其中 ${blockedShowRows.value.length} 张将被跳过（草稿或完整性检查不通过，如：${blockedShowRows.value
          .slice(0, 3)
          .map((row) => row.name)
          .join('、')}）。`
      : ''
  const ok = await confirmed(
    `将批量展示选中的 ${ids.length} 张专辑。${blockedText}确定执行吗？`,
    '批量展示确认',
    '确定展示',
  )
  if (!ok) return
  try {
    const { taskId } = (await batchShow(ids)) as { taskId: string }
    runBatchTask(taskId, '批量展示', (task) => `成功展示 ${task.successCount} 张专辑`)
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

/** 批量隐藏：已是隐藏状态的专辑将被跳过 */
async function handleBatchHide(): Promise<void> {
  const ids = selectedRows.value.map((row) => row.id)
  const skippedText =
    alreadyHiddenRows.value.length > 0
      ? `其中 ${alreadyHiddenRows.value.length} 张已是隐藏状态将被跳过。`
      : ''
  const ok = await confirmed(
    `将批量隐藏选中的 ${ids.length} 张专辑，隐藏后用户端不可见。${skippedText}确定执行吗？`,
    '批量隐藏确认',
    '确定隐藏',
  )
  if (!ok) return
  try {
    const { taskId } = (await batchHide(ids)) as { taskId: string }
    runBatchTask(taskId, '批量隐藏', (task) => `成功隐藏 ${task.successCount} 张专辑`)
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

// ---------- 批量校验（结果在页面内弹窗展示） ----------

const checkResultsVisible = ref(false)
const checkResults = ref<AlbumCheckResult[]>([])

async function handleBatchValidate(): Promise<void> {
  const ids = selectedRows.value.map((row) => row.id)
  const ok = await confirmed(
    `将对选中的 ${ids.length} 张专辑执行完整性与关联校验。校验为只读操作，完成后逐张展示问题明细。确定执行吗？`,
    '批量校验确认',
    '确定校验',
  )
  if (!ok) return
  try {
    const { taskId } = (await batchValidate(ids)) as { taskId: string }
    start(taskId, {
      onDone: (task) => {
        checkResults.value = task.checkResults ?? []
        checkResultsVisible.value = true
        refresh(false)
      },
      onTimeout: () => {
        ElMessage.info('校验任务处理时间较长，请稍后在任务中心查看结果')
      },
      onError: (message) => {
        ElMessage.error(message)
      },
    })
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

// ---------- 导出：当前页数据本地生成 CSV（真实环境可切换为异步导出任务） ----------

async function handleExport(): Promise<void> {
  const ok = await confirmed('将导出当前页的专辑数据为 CSV 文件，确定执行吗？', '导出确认', '导出')
  if (!ok) return
  const header = [
    '专辑ID',
    '专辑名称',
    '所属歌手',
    '发行日期',
    '专辑类型',
    '版本类型',
    '曲目数',
    '完整性状态',
    '展示状态',
    '创建时间',
    '更新时间',
    '操作人',
  ]
  const lines = lastPageRows.value.map((row) =>
    [
      row.id,
      row.name,
      row.artistNames.join('|'),
      row.releaseDate,
      row.albumType,
      row.versionType,
      row.trackCount,
      COMPLETENESS_META[row.completenessStatus]?.label ?? row.completenessStatus,
      VISIBILITY_META[row.visibility]?.label ?? row.visibility,
      row.createTime,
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
  link.download = `专辑列表-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success('已导出当前页数据')
}

// ---------- 弹窗 / 抽屉状态 ----------

const formVisible = ref(false)
const editingAlbum = ref<Album | null>(null)
const detailVisible = ref(false)
const detailAlbumId = ref<number | null>(null)
const detailRef = ref<InstanceType<typeof AlbumDetailDrawer> | null>(null)
const songVisible = ref(false)
const songAlbum = ref<Album | null>(null)
const completenessVisible = ref(false)
const completenessAlbum = ref<Album | null>(null)
const validateVisible = ref(false)
const validateAlbum = ref<Album | null>(null)
const versionVisible = ref(false)
const versionAlbum = ref<Album | null>(null)
const importVisible = ref(false)

/** 完整性弹窗"一键跳转修正"：关闭弹窗并打开编辑抽屉 */
function onCompletenessFix(album: Album): void {
  completenessVisible.value = false
  editingAlbum.value = album
  formVisible.value = true
}

/** 操作成功后的统一刷新：列表 + 打开中的详情抽屉 */
function onMutateSuccess(): void {
  refresh(false)
  detailRef.value?.reload()
}

// ---------- 行动作分发（AlbumTable emit('action', action, row)） ----------

async function onRowAction(action: string, row: Album): Promise<void> {
  switch (action) {
    case 'detail':
      detailAlbumId.value = row.id
      detailVisible.value = true
      break
    case 'edit':
      editingAlbum.value = row
      formVisible.value = true
      break
    case 'songs':
      songAlbum.value = row
      songVisible.value = true
      break
    case 'versions':
      versionAlbum.value = row
      versionVisible.value = true
      break
    case 'completeness':
      completenessAlbum.value = row
      completenessVisible.value = true
      break
    case 'validate':
      validateAlbum.value = row
      validateVisible.value = true
      break
    case 'toggleShow': {
      // 展示 / 隐藏切换：草稿与完整性不通过的专辑禁止展示（状态机兜底，按钮已禁用）
      const showing = row.visibility !== 'visible'
      const reason = visibilityDenyReason(
        {
          status: row.status,
          visibility: row.visibility,
          completenessStatus: row.completenessStatus,
        },
        showing ? 'show' : 'hide',
      )
      if (reason) {
        ElMessage.warning(reason)
        return
      }
      const ok = await confirmed(
        showing
          ? `确定将专辑「${row.name}」设为展示中吗？设置后用户端可见。`
          : `确定隐藏专辑「${row.name}」吗？隐藏后用户端不可见。`,
        '展示状态确认',
        showing ? '设为展示' : '确定隐藏',
      )
      if (!ok) return
      try {
        await updateVisibility(row.id, showing)
        ElMessage.success(showing ? '已设为展示中' : '已隐藏，操作已记录')
        onMutateSuccess()
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
    case 'delete': {
      const ok = await confirmed(
        `确定删除专辑「${row.name}」吗？删除将同时解除其曲目关联与歌手反向关联，操作不可恢复并记入日志。`,
        '删除确认',
        '确定删除',
      )
      if (!ok) return
      try {
        await removeAlbums([row.id])
        ElMessage.success('已删除，操作已记录')
        refresh(false)
      } catch (err) {
        ElMessage.error(errorText(err))
      }
      break
    }
  }
}

function openCreate(): void {
  editingAlbum.value = null
  formVisible.value = true
}
</script>
<style scoped lang="scss">
.album-header {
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

.album-toolbar {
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

.album-issues {
  padding: 4px 12px;

  &__item {
    padding: 2px 0;
    font-size: 12px;
    color: var(--el-text-color-regular);

    &--pass {
      color: var(--el-color-success);
    }
  }

  &__brief {
    display: -webkit-box;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
}
</style>