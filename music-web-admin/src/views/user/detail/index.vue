<template>
  <div class="app-container">
    <!-- 头部：基础资料 + 状态操作 -->
    <el-card class="page-card">
      <template #header>
        <div class="user-detail__header">
          <span>用户详情</span>
          <el-button link @click="backToList">返回列表</el-button>
        </div>
      </template>

      <el-alert
        v-if="infoBlock.error.value"
        type="error"
        :title="`加载失败：${infoBlock.error.value}`"
        :closable="false"
      >
        <el-button size="small" :icon="RefreshRight" @click="infoBlock.load">重试</el-button>
      </el-alert>

      <el-skeleton v-else-if="infoBlock.loading.value" :rows="3" animated />

      <template v-else-if="info">
        <!-- 封禁中：展示自动解封提示 -->
        <el-alert
          v-if="info.status === 3"
          type="warning"
          :title="
            info.banEndTime
              ? `该用户封禁中，将于 ${formatDateTime(info.banEndTime)} 自动解封`
              : '该用户被永久封禁'
          "
          :closable="false"
          show-icon
          class="user-detail__ban-alert"
        />

        <div class="user-detail__profile">
          <el-avatar :size="56" :src="info.avatar || undefined">{{
            info.nickname.slice(0, 1)
          }}</el-avatar>
          <div class="user-detail__profile-main">
            <div class="user-detail__name-row">
              <span class="user-detail__name">{{ info.nickname }}</span>
              <span class="user-detail__id">ID：{{ info.id }}</span>
              <StatusTag :status="info.status" />
            </div>
            <div class="user-detail__tags">
              <el-tag
                v-for="tag in info.tags"
                :key="tag"
                size="small"
                closable
                :disabled="!canOperate"
                @close="handleRemoveTag(tag)"
              >
                {{ tag }}
              </el-tag>
              <el-button v-if="canOperate" size="small" text type="primary" @click="handleAddTag">
                + 添加标签
              </el-button>
            </div>
          </div>

          <!-- 状态机：按当前状态动态渲染操作 -->
          <div v-if="canOperate" class="user-detail__actions">
            <el-button
              v-if="info.status === 1 || info.status === 2"
              :type="info.status === 1 ? 'warning' : 'success'"
              plain
              @click="toggleStatus"
            >
              {{ info.status === 1 ? '禁用' : '启用' }}
            </el-button>
            <el-button
              v-if="info.status === 1 || info.status === 2"
              type="danger"
              plain
              @click="openBan"
            >
              封禁
            </el-button>
            <el-button v-if="info.status === 3" type="success" plain @click="openUnban"
              >解封</el-button
            >
          </div>
        </div>

        <!-- 五个 Tab：独立加载、独立错误处理（按需加载，首次激活才请求） -->
        <el-tabs v-model="activeTab" class="mt-16" @tab-change="onTabChange">
          <el-tab-pane label="基础资料" name="basic">
            <el-descriptions :column="3" border>
              <el-descriptions-item label="用户 ID">{{ info.id }}</el-descriptions-item>
              <el-descriptions-item label="昵称">{{ info.nickname }}</el-descriptions-item>
              <el-descriptions-item label="手机号">
                {{ info.mobile }}
                <el-button
                  v-if="canViewPlain"
                  link
                  type="primary"
                  size="small"
                  @click="viewPlainMobile"
                >
                  查看明文
                </el-button>
              </el-descriptions-item>
              <el-descriptions-item label="注册时间">{{
                formatDateTime(info.registerTime)
              }}</el-descriptions-item>
              <el-descriptions-item label="最近登录">{{
                formatDateTime(info.lastLoginTime)
              }}</el-descriptions-item>
              <el-descriptions-item label="账号状态">
                <StatusTag :status="info.status" />
                <span v-if="info.banReasonLabel" class="user-detail__ban-reason">
                  （{{ info.banReasonLabel }}）
                </span>
              </el-descriptions-item>
              <el-descriptions-item label="用户标签" :span="2">
                <template v-if="info.tags.length > 0">
                  <el-tag v-for="tag in info.tags" :key="tag" size="small" class="mr-4">{{
                    tag
                  }}</el-tag>
                </template>
                <span v-else>暂无标签</span>
              </el-descriptions-item>
              <el-descriptions-item label="所属分群" :span="3">
                <template v-if="info.segments.length > 0">
                  <el-tag
                    v-for="segment in info.segments"
                    :key="segment"
                    size="small"
                    type="info"
                    class="mr-4"
                  >
                    {{ SEGMENT_LABELS[segment] ?? segment }}
                  </el-tag>
                </template>
                <span v-else>未命中分群</span>
              </el-descriptions-item>
              <el-descriptions-item label="风险标记" :span="3">
                <RiskTag :risks="info.risks" />
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane label="行为概览" name="behavior" lazy>
            <BehaviorOverview :user-id="userId" />
          </el-tab-pane>

          <el-tab-pane label="封禁记录" name="bans">
            <el-alert
              v-if="banBlock.error.value"
              type="error"
              :title="`封禁记录加载失败：${banBlock.error.value}`"
              :closable="false"
            >
              <el-button size="small" :icon="RefreshRight" @click="banBlock.load">重试</el-button>
            </el-alert>
            <el-empty
              v-else-if="!banBlock.loading.value && banBlock.data.value.length === 0"
              description="该用户暂无封禁记录"
              :image-size="80"
            />
            <el-table
              v-else
              v-loading="banBlock.loading.value"
              :data="banBlock.data.value"
              border
              stripe
            >
              <el-table-column prop="reasonLabel" label="封禁原因" min-width="110" />
              <el-table-column prop="operator" label="操作人" width="90" />
              <el-table-column label="开始时间" min-width="150">
                <template #default="{ row }">{{ formatDateTime(row.startTime) }}</template>
              </el-table-column>
              <el-table-column label="到期时间" min-width="150">
                <template #default="{ row }">{{
                  row.endTime ? formatDateTime(row.endTime) : '永久'
                }}</template>
              </el-table-column>
              <el-table-column label="当前状态" width="100">
                <template #default="{ row }">
                  <el-tag :type="BAN_STATUS_TAG[row.status as string]" size="small">
                    {{
                      BAN_RECORD_STATUS_META[row.status as keyof typeof BAN_RECORD_STATUS_META]
                        ?.label ?? row.status
                    }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="解封信息" min-width="140">
                <template #default="{ row }">
                  <span v-if="row.unbannedBy"
                    >{{ row.unbannedBy }}（{{ formatDateTime(row.unbannedTime) }}）</span
                  >
                  <span v-else>—</span>
                </template>
              </el-table-column>
              <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="申诉记录" name="appeals">
            <el-alert
              v-if="appealBlock.error.value"
              type="error"
              :title="`申诉记录加载失败：${appealBlock.error.value}`"
              :closable="false"
            >
              <el-button size="small" :icon="RefreshRight" @click="appealBlock.load"
                >重试</el-button
              >
            </el-alert>
            <el-empty
              v-else-if="!appealBlock.loading.value && appealBlock.data.value.length === 0"
              description="该用户暂无申诉记录"
              :image-size="80"
            />
            <el-table
              v-else
              v-loading="appealBlock.loading.value"
              :data="appealBlock.data.value"
              border
              stripe
            >
              <el-table-column
                prop="content"
                label="申诉内容"
                min-width="200"
                show-overflow-tooltip
              />
              <el-table-column label="提交时间" min-width="150">
                <template #default="{ row }">{{ formatDateTime(row.submitTime) }}</template>
              </el-table-column>
              <el-table-column label="关联封禁" width="100">
                <template #default="{ row }">
                  <span v-if="row.relatedBanId">封禁 #{{ row.relatedBanId }}</span>
                  <span v-else>—</span>
                </template>
              </el-table-column>
              <el-table-column label="处理状态" width="100">
                <template #default="{ row }">
                  <el-tag
                    :type="
                      APPEAL_STATUS_META[row.status as keyof typeof APPEAL_STATUS_META]?.tagType ??
                      'info'
                    "
                    size="small"
                  >
                    {{
                      APPEAL_STATUS_META[row.status as keyof typeof APPEAL_STATUS_META]?.label ??
                      row.status
                    }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="处理结果" min-width="180" show-overflow-tooltip>
                <template #default="{ row }">
                  <span v-if="row.handleComment">{{ row.handleComment }}（{{ row.handler }}）</span>
                  <span v-else>—</span>
                </template>
              </el-table-column>
              <el-table-column v-if="canOperate" label="操作" width="90" fixed="right">
                <template #default="{ row }">
                  <el-button
                    v-if="row.status === 'pending'"
                    link
                    type="primary"
                    @click="openAppealHandle(row as Appeal)"
                  >
                    处理
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="操作日志" name="logs">
            <div class="user-detail__log-filter">
              <el-date-picker
                v-model="logFilters.range"
                type="daterange"
                value-format="YYYY-MM-DD"
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                style="width: 250px"
              />
              <el-button type="primary" @click="refreshLogs">查询</el-button>
            </div>
            <el-alert
              v-if="logBlock.error.value"
              type="error"
              :title="`操作日志加载失败：${logBlock.error.value}`"
              :closable="false"
            >
              <el-button size="small" :icon="RefreshRight" @click="logBlock.load">重试</el-button>
            </el-alert>
            <el-empty
              v-else-if="!logBlock.loading.value && logBlock.data.value.length === 0"
              description="该时间段暂无操作日志"
              :image-size="80"
            />
            <el-table
              v-else
              v-loading="logBlock.loading.value"
              :data="logBlock.data.value"
              border
              stripe
            >
              <el-table-column label="时间" min-width="150">
                <template #default="{ row }">{{ formatDateTime(row.time) }}</template>
              </el-table-column>
              <el-table-column prop="operator" label="操作人" width="100" />
              <el-table-column prop="action" label="动作" width="110" />
              <el-table-column prop="detail" label="内容" min-width="220" show-overflow-tooltip />
              <el-table-column prop="reason" label="原因" min-width="140" show-overflow-tooltip />
              <el-table-column prop="result" label="结果" width="80" />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-card>

    <BanDialog
      v-model="banDialogVisible"
      :user="banTarget"
      @success="
        () => {
          void infoBlock.load()
          reloadActiveTab()
        }
      "
    />
    <UnbanDialog
      v-model="unbanDialogVisible"
      :user="unbanTarget"
      @success="
        () => {
          void infoBlock.load()
          reloadActiveTab()
        }
      "
    />
    <AppealHandleDialog
      v-model="appealHandleVisible"
      :appeal="handleTarget"
      @success="onAppealHandled"
    />
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { RefreshRight } from '@element-plus/icons-vue'
import {
  addTag,
  appeals as appealRecords,
  banRecords as userBanRecords,
  detail,
  logs,
  plaintextMobile,
  removeTag,
  updateStatus,
} from '@/api/modules/user'
import type { Appeal, BanRecord, UserDetail as UserDetailType, UserOpLog } from '@/types/user'
import { hasPermission } from '@/composables/permission'
import { useBlock } from '@/composables/useBlock'
import { formatDateTime } from '@/utils/format'
import AppealHandleDialog from '@/views/user/components/AppealHandleDialog.vue'
import BanDialog from '@/views/user/components/BanDialog.vue'
import BehaviorOverview from '@/views/user/components/BehaviorOverview.vue'
import RiskTag from '@/views/user/components/RiskTag.vue'
import StatusTag from '@/views/user/components/StatusTag.vue'
import UnbanDialog from '@/views/user/components/UnbanDialog.vue'
import {
  APPEAL_STATUS_META,
  BAN_RECORD_STATUS_META,
  PLAIN_MOBILE_AUDIT_NOTE,
  SEGMENT_LABELS,
} from '@/views/user/constants'

defineOptions({ name: 'UserDetail' })

const route = useRoute()
const router = useRouter()

const userId = computed(() => Number(route.query.id) || 0)

// ---------- 基础资料（头部） ----------

const canOperate = hasPermission('user:operate')
const canViewPlain = hasPermission('user:mobile:plain')

const infoBlock = useBlock<UserDetailType | null>(() => detail(userId.value), null)
const info = computed(() => infoBlock.data.value)

watch(
  userId,
  (id) => {
    if (id) void infoBlock.load()
  },
  { immediate: true },
)

const banTarget = ref<UserDetailType | null>(null)
const unbanTarget = ref<UserDetailType | null>(null)
const banDialogVisible = ref(false)
const unbanDialogVisible = ref(false)

/** 重复封禁前置校验：封禁中提示到期时间 */
function openBan(): void {
  if (!info.value) return
  if (info.value.status === 3) {
    ElMessage.warning(`该用户已在封禁中，到期时间 ${info.value.banEndTime ?? '永久'}`)
    return
  }
  banTarget.value = info.value
  banDialogVisible.value = true
}

function openUnban(): void {
  if (!info.value) return
  unbanTarget.value = info.value
  unbanDialogVisible.value = true
}

/** 启用/禁用：原因必填 + 二次确认 */
async function toggleStatus(): Promise<void> {
  const user = info.value
  if (!user) return
  const action = user.status === 1 ? '禁用' : '启用'
  const { value } = await ElMessageBox.prompt(
    `将${action}用户「${user.nickname}」，操作原因（必填，记入操作日志）：`,
    `${action}确认`,
    {
      inputValidator: (input: string) => (input.trim() ? true : '操作原因必填'),
      confirmButtonText: `确定${action}`,
      type: 'warning',
    },
  )
  await updateStatus({ id: user.id, status: user.status === 1 ? 2 : 1, reason: value.trim() })
  ElMessage.success(`已${action}，操作已记录`)
  void infoBlock.load()
  reloadActiveTab()
}

// ---------- Tab 懒加载：每个 Tab 独立 useBlock（独立 loading / 错误处理） ----------

type TabKey = 'basic' | 'behavior' | 'bans' | 'appeals' | 'logs'
const activeTab = ref<TabKey>('basic')
const loadedTabs = new Set<TabKey>(['basic'])

function onTabChange(key: string | number): void {
  const tab = key as TabKey
  if (loadedTabs.has(tab)) return
  loadedTabs.add(tab)
  if (tab === 'bans') void banBlock.load()
  if (tab === 'appeals') void appealBlock.load()
  if (tab === 'logs') void logBlock.load()
}

/** 当前 Tab 数据变化后（如操作完成）重新加载当前 Tab */
function reloadActiveTab(): void {
  if (activeTab.value === 'bans') void banBlock.load()
  if (activeTab.value === 'appeals') void appealBlock.load()
  if (activeTab.value === 'logs') void logBlock.load()
}

// ---------- 标签 ----------

async function handleAddTag(): Promise<void> {
  const user = info.value
  if (!user) return
  const { value } = await ElMessageBox.prompt('请输入标签名称', '添加标签', {
    inputValidator: (input: string) => (input.trim() ? true : '标签不能为空'),
    confirmButtonText: '添加',
  })
  await addTag({ id: user.id, tag: value.trim() })
  ElMessage.success('标签已添加，操作已记录')
  void infoBlock.load()
}

async function handleRemoveTag(tag: string): Promise<void> {
  const user = info.value
  if (!user) return
  await ElMessageBox.confirm(`确定移除标签「${tag}」吗？`, '移除标签', { type: 'warning' })
  await removeTag({ id: user.id, tag })
  ElMessage.success('标签已移除，操作已记录')
  void infoBlock.load()
}

// ---------- 明文手机号（高权限 + 审计） ----------

async function viewPlainMobile(): Promise<void> {
  const user = info.value
  if (!user) return
  const { value } = await ElMessageBox.prompt(
    PLAIN_MOBILE_AUDIT_NOTE + '，请填写查看原因：',
    '查看明文手机号',
    {
      inputValidator: (input: string) => (input.trim() ? true : '请填写查看原因'),
      confirmButtonText: '查看',
    },
  )
  const result = await plaintextMobile({ id: user.id, reason: value.trim() })
  await ElMessageBox.alert(result.mobile, '明文手机号（已记录审计）', { confirmButtonText: '关闭' })
}

// ---------- 封禁记录 Tab ----------

const banBlock = useBlock<BanRecord[]>(
  () => userBanRecords({ userId: userId.value, pageSize: 50 }),
  [],
)

const BAN_STATUS_TAG: Record<string, 'danger' | 'info' | 'success'> = {
  active: 'danger',
  expired: 'info',
  unbanned: 'success',
}

// ---------- 申诉记录 Tab ----------

const appealBlock = useBlock<Appeal[]>(
  () => appealRecords({ userId: userId.value, pageSize: 50 }),
  [],
)

const appealHandleVisible = ref(false)
const handleTarget = ref<Appeal | null>(null)

function openAppealHandle(appeal: Appeal): void {
  handleTarget.value = appeal
  appealHandleVisible.value = true
}

function onAppealHandled(): void {
  void appealBlock.load()
  void infoBlock.load()
}

// ---------- 操作日志 Tab ----------

const logFilters = reactive({ range: undefined as [string, string] | undefined })

const logBlock = useBlock<UserOpLog[]>(
  () =>
    logs({
      userId: userId.value,
      startTime: logFilters.range?.[0],
      endTime: logFilters.range?.[1],
      pageSize: 50,
    }),
  [],
)

function refreshLogs(): void {
  void logBlock.load()
}

function backToList(): void {
  void router.push('/user/list')
}
</script>
<style scoped lang="scss">
.user-detail {
  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__ban-alert {
    margin-bottom: 12px;
  }

  &__profile {
    display: flex;
    gap: 16px;
    align-items: flex-start;
  }

  &__profile-main {
    flex: 1;
  }

  &__name-row {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  &__name {
    font-size: 18px;
    font-weight: 700;
    color: var(--el-text-color-primary);
  }

  &__id {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-top: 8px;
  }

  &__actions {
    display: flex;
    flex-shrink: 0;
    gap: 4px;
    align-items: center;
  }

  &__ban-reason {
    margin-left: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__log-filter {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 12px;
  }
}

.mt-16 {
  margin-top: 16px;
}

.mr-4 {
  margin-right: 4px;
}
</style>