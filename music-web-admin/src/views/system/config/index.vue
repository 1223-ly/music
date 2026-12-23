<template>
  <div class="app-container system-config">
    <el-card class="page-card">
      <!-- 顶部：标题 + 保存（权限前置 + 二次确认在 confirmAction 内） -->
      <div class="system-config__head">
        <div class="system-config__title-row">
          <span class="system-config__title">系统配置</span>
          <span v-if="changedKeys.length > 0" class="system-config__dirty">
            {{ changedKeys.length }} 项未保存
          </span>
        </div>
        <el-button
          v-if="canEdit"
          type="primary"
          :icon="Checked"
          :loading="saving"
          :disabled="changedKeys.length === 0 || loading"
          @click="handleSave"
        >
          保存配置
        </el-button>
      </div>

      <!-- 加载/错误/空 三态 -->
      <el-result v-if="error" icon="error" title="配置加载失败" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="configBlock.load">重试</el-button>
        </template>
      </el-result>
      <el-empty v-else-if="!loading && groups.length === 0" description="暂无可配置项" />
      <el-tabs v-else v-model="activeTab" v-loading="loading">
        <el-tab-pane
          v-for="group in groups"
          :key="group.key"
          :label="group.label"
          :name="group.key"
        >
          <el-form label-width="140px" class="system-config__form">
            <el-form-item
              v-for="item in group.items"
              :key="item.key"
              :label="item.label"
            >
              <!-- 按类型渲染控件：值统一字符串承载，控件层做类型转换 -->
              <el-switch
                v-if="item.type === 'switch'"
                :model-value="form[item.key] === '1'"
                :disabled="!canEdit"
                @update:model-value="form[item.key] = $event ? '1' : '0'"
              />
              <el-input-number
                v-else-if="item.type === 'number'"
                :model-value="Number(form[item.key] ?? 0)"
                :min="0"
                :disabled="!canEdit"
                style="width: 220px"
                @update:model-value="form[item.key] = String($event ?? 0)"
              />
              <el-input
                v-else-if="item.type === 'textarea'"
                v-model="form[item.key]"
                type="textarea"
                :rows="3"
                :disabled="!canEdit"
                style="max-width: 560px"
              />
              <el-input
                v-else
                v-model="form[item.key]"
                :disabled="!canEdit"
                style="max-width: 420px"
              />
              <span v-if="item.remark" class="system-config__remark">{{ item.remark }}</span>
            </el-form-item>
          </el-form>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>
<script setup lang="ts">
import { computed, onActivated, onMounted, reactive, ref, watch } from 'vue'
import { Checked } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { getConfig, saveConfig } from '@/api/modules/system/config'
import type { SysConfigGroup } from '@/types/system'
import { useBlock } from '@/composables/useBlock'
import { confirmAction } from '@/utils/confirm'
import { hasPermission } from '@/composables/permission'

defineOptions({ name: 'SystemConfig' })

// ---------- 数据：配置分组 + 可编辑副本 ----------
// 接口按 requestP 风格编写、返回 Promise<any>，在调用处显式标注响应类型，保留类型检查
const configBlock = useBlock<SysConfigGroup[] | null>(() => getConfig(), null)

const groups = computed(() => configBlock.data.value ?? [])
const loading = computed(() => configBlock.loading.value)
const error = computed(() => configBlock.error.value)

/** 可编辑副本：key -> value（字符串承载），与接口下发的快照对比计算脏数据 */
const form = reactive<Record<string, string>>({})
const snapshot = reactive<Record<string, string>>({})

// 配置数据到达后：重建可编辑副本与快照（保存成功后重新加载也会触发）
watch(
  () => configBlock.data.value,
  (data) => {
    if (!data) return
    Object.keys(form).forEach((key) => delete form[key])
    Object.keys(snapshot).forEach((key) => delete snapshot[key])
    data.forEach((group) =>
      group.items.forEach((item) => {
        form[item.key] = item.value
        snapshot[item.key] = item.value
      }),
    )
  },
)

/** 相对快照有变化的键（仅展示与提交这些键） */
const changedKeys = computed(() =>
  Object.keys(snapshot).filter((key) => (form[key] ?? '') !== snapshot[key]),
)

const activeTab = ref('')
// 首个分组作为默认页签（配置数据变化时保持/补齐当前选中项）
watch(
  () => groups.value.map((group) => group.key),
  (keys) => {
    if (keys.length > 0 && !keys.includes(activeTab.value)) {
      activeTab.value = keys[0] ?? ''
    }
  },
)

// ---------- 保存：权限前置（confirmAction）→ 确认（含维护模式警示）→ 服务端二次校验 ----------
const canEdit = hasPermission('system:config:edit')
const saving = ref(false)

/** 与后端一致的前端格式校验（提交前快速反馈） */
function validateChanged(): string | null {
  for (const key of changedKeys.value) {
    const group = groups.value.find((g) => g.items.some((item) => item.key === key))
    const item = group?.items.find((i) => i.key === key)
    if (!item) continue
    const value = form[key] ?? ''
    if (item.type === 'number' && !/^\d+(\.\d+)?$/.test(value)) return `${item.label} 必须为非负数字`
    if ((item.type === 'text' || item.type === 'textarea') && value.trim() === '') {
      return `${item.label} 不能为空`
    }
  }
  return null
}

async function handleSave(): Promise<void> {
  if (saving.value) return
  // 前端快速校验（后端会做同样的二次校验）
  const invalid = validateChanged()
  if (invalid) {
    ElMessage.warning(invalid)
    return
  }
  // 维护模式开启属于高危变更，确认文案中显著提示
  const maintainOn = form['maintain.enabled'] === '1' && snapshot['maintain.enabled'] === '0'
  const done = await confirmAction(
    {
      title: '保存系统配置',
      message: [
        `即将保存 ${changedKeys.value.length} 项配置变更。`,
        maintainOn ? '<b>注意：本次将开启维护模式，用户端会立即展示维护公告。</b>' : '',
        '变更将生成前后值记录并写入操作日志。',
      ]
        .filter(Boolean)
        .join('<br/>'),
      confirmButtonText: '确认保存',
      permission: 'system:config:edit',
    },
    async () => {
      saving.value = true
      try {
        await saveConfig(changedKeys.value.map((key) => ({ key, value: form[key] ?? '' })))
      } finally {
        saving.value = false
      }
    },
  )
  if (done) {
    ElMessage.success('配置已保存')
    // 重新拉取：以服务端为准刷新快照（也确认保存结果）
    void configBlock.load()
  }
}

// ---------- 加载调度 ----------

let mountedOnce = false
onMounted(() => {
  mountedOnce = true
  void configBlock.load()
})

// keepAlive 返回时重新拉取，保证多人协作下看到最新配置
onActivated(() => {
  if (!mountedOnce) void configBlock.load()
  mountedOnce = false
})
</script>
<style scoped lang="scss">
.system-config {
  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
  }

  &__title-row {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  &__title {
    font-size: 16px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__dirty {
    font-size: 13px;
    color: var(--el-color-warning);
  }

  &__form {
    max-width: 760px;
    padding-top: 8px;
  }

  &__remark {
    margin-left: 10px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
