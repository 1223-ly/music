<template>
  <el-dialog
    v-model="visible"
    title="敏感词配置"
    width="820px"
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="word">
      <!-- 工具条：新增 + 说明 -->
      <div class="word__toolbar">
        <el-button type="primary" size="small" @click="openCreate">新增敏感词</el-button>
        <span class="word__note">
          停用中的词不参与检测；保存 / 删除后自动重跑全量检测。检测结果仅作辅助判断。
        </span>
      </div>

      <!-- 词表 -->
      <el-table :data="words" size="small" border max-height="360">
        <el-table-column prop="word" label="敏感词 / 规则" min-width="160">
          <template #default="{ row }">
            <span class="word__text">{{ (row as SensitiveWord).word }}</span>
          </template>
        </el-table-column>
        <el-table-column label="规则类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag
              :type="RULE_TYPE_META[(row as SensitiveWord).ruleType]?.tagType ?? 'info'"
              size="small"
            >
              {{ RULE_TYPE_META[(row as SensitiveWord).ruleType]?.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="hitCount" label="命中评论数" width="100" align="center" />
        <el-table-column label="启用状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="(row as SensitiveWord).enabled ? 'success' : 'info'" size="small">
              {{ (row as SensitiveWord).enabled ? '启用中' : '已停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
        <el-table-column label="创建时间" width="160">
          <template #default="{ row }">{{ formatDateTime((row as SensitiveWord).createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openEdit(row as SensitiveWord)">
              编辑
            </el-button>
            <el-button
              link
              :type="(row as SensitiveWord).enabled ? 'warning' : 'success'"
              size="small"
              :loading="toggling === (row as SensitiveWord).id"
              @click="handleToggle(row as SensitiveWord)"
            >
              {{ (row as SensitiveWord).enabled ? '停用' : '启用' }}
            </el-button>
            <el-button link type="danger" size="small" @click="handleRemove(row as SensitiveWord)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 新增 / 编辑表单（弹窗内嵌抽屉式表单） -->
      <el-dialog
        v-model="formVisible"
        :title="editing ? `编辑敏感词 - ${editing.word}` : '新增敏感词'"
        width="480px"
        append-to-body
        :close-on-click-modal="false"
      >
        <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
          <el-form-item label="敏感词" prop="word">
            <el-input
              v-model.trim="form.word"
              maxlength="50"
              :placeholder="form.ruleType === 'regex' ? '正则表达式，如：低价.*代充' : '敏感词内容'"
            />
          </el-form-item>
          <el-form-item label="规则类型" prop="ruleType">
            <el-radio-group v-model="form.ruleType">
              <el-radio-button v-for="(meta, key) in RULE_TYPE_META" :key="key" :value="key">
                {{ meta.label }}
              </el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="启用状态">
            <el-switch v-model="form.enabled" active-text="启用" inactive-text="停用" />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model.trim="form.remark" maxlength="100" placeholder="配置说明（选填）" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="formVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
        </template>
      </el-dialog>
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { getSensitiveWords, removeSensitiveWord, saveSensitiveWord } from '@/api/comment'
import type { SensitiveRuleType, SensitiveWord } from '@/views/comment/types'
import { RULE_TYPE_META } from '@/views/comment/constants'
import { errorText } from '@/views/comment/utils'
import { formatDateTime } from '@/utils/format'

/**
 * 敏感词配置弹窗：词表管理（新增 / 编辑 / 删除 / 启停）。
 * 规则类型：普通匹配 / 正则（保存时校验合法性）/ 变体识别（忽略分隔符）。
 * 保存 / 删除后服务端自动重跑全量检测，评论命中数与词命中数同步刷新。
 */
const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** 弹窗关闭：词表变更会影响评论命中数，父组件可刷新列表 */
  changed: []
}>()

// ---------- 词表 ----------

const loading = ref(false)
const words = ref<SensitiveWord[]>([])

async function load(): Promise<void> {
  loading.value = true
  try {
    words.value = (await getSensitiveWords()) as SensitiveWord[]
  } catch (err) {
    ElMessage.error(errorText(err))
    words.value = []
  } finally {
    loading.value = false
  }
}

watch(visible, (open, prev) => {
  if (open) {
    editing.value = null
    formVisible.value = false
    void load()
  } else if (prev) {
    // 关闭时通知父组件（词表变更会影响评论命中数）
    emit('changed')
  }
})

// ---------- 新增 / 编辑表单 ----------

const formVisible = ref(false)
const editing = ref<SensitiveWord | null>(null)
const formRef = ref<{ validate: () => Promise<void>; resetFields: () => void } | null>(null)
const form = reactive({
  word: '',
  ruleType: 'normal' as SensitiveRuleType,
  enabled: true,
  remark: '',
})

const rules = {
  word: [{ required: true, message: '敏感词内容必填', trigger: 'blur' }],
  ruleType: [{ required: true, message: '请选择规则类型', trigger: 'change' }],
}

function openCreate(): void {
  editing.value = null
  form.word = ''
  form.ruleType = 'normal'
  form.enabled = true
  form.remark = ''
  formVisible.value = true
  formRef.value?.resetFields()
}

function openEdit(word: SensitiveWord): void {
  editing.value = word
  form.word = word.word
  form.ruleType = word.ruleType
  form.enabled = word.enabled
  form.remark = word.remark
  formVisible.value = true
}

const saving = ref(false)

async function handleSave(): Promise<void> {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  saving.value = true
  try {
    await saveSensitiveWord({
      id: editing.value?.id,
      word: form.word,
      ruleType: form.ruleType,
      enabled: form.enabled,
      remark: form.remark,
    })
    ElMessage.success(editing.value ? '敏感词已更新，检测已重跑' : '敏感词已新增，检测已重跑')
    formVisible.value = false
    await load()
  } catch (err) {
    // 正则不合法 / 词重复等业务校验错误：silent 接口由调用方展示
    ElMessage.error(errorText(err))
  } finally {
    saving.value = false
  }
}

// ---------- 启停 / 删除 ----------

const toggling = ref<number | null>(null)

async function handleToggle(word: SensitiveWord): Promise<void> {
  toggling.value = word.id
  try {
    await saveSensitiveWord({
      id: word.id,
      word: word.word,
      ruleType: word.ruleType,
      enabled: !word.enabled,
      remark: word.remark,
    })
    ElMessage.success(word.enabled ? '已停用，检测已重跑' : '已启用，检测已重跑')
    await load()
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    toggling.value = null
  }
}

async function handleRemove(word: SensitiveWord): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除敏感词「${word.word}」吗？删除后重跑检测，相关命中数将同步刷新。`,
      '删除敏感词确认',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await removeSensitiveWord(word.id)
    ElMessage.success('已删除，检测已重跑')
    await load()
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}
</script>
<style scoped lang="scss">
.word {
  min-height: 200px;

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 10px;
  }

  &__note {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  &__text {
    font-family: var(--el-font-family);
    color: var(--el-text-color-primary);
    word-break: break-all;
  }
}
</style>