<template>
  <el-dialog
    v-model="visible"
    :title="`别名与检索词：${props.artist?.name ?? ''}`"
    width="760px"
    :close-on-click-modal="false"
  >
    <el-alert type="info" :closable="false" class="alias__tip">
      <template #title>
        主别名为检索时的首选展示名（最多一个）；「艺名」类型别名保存后将与歌手艺名同步；
        拼音 / 首字母用于模糊检索，如"陈叙白"可按 chenxubai / cxb 搜到。
      </template>
    </el-alert>

    <el-table v-loading="loading" :data="rows" border size="small">
      <el-table-column label="类型" width="150">
        <template #default="{ row }">
          <el-select v-model="row.type" size="small">
            <el-option
              v-for="key in ALIAS_TYPE_KEYS"
              :key="key"
              :label="ALIAS_TYPE_META[key]"
              :value="key"
            />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="名称" min-width="240">
        <template #default="{ row }">
          <el-input v-model="row.name" size="small" maxlength="60" placeholder="别名 / 检索词名称" />
        </template>
      </el-table-column>
      <el-table-column label="主别名" width="90" align="center">
        <template #default="{ row }">
          <el-radio :model-value="row.isPrimary" :value="true" @change="setPrimary(row as ArtistAlias)">
            <span />
          </el-radio>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="80" align="center">
        <template #default="{ $index }">
          <el-button link type="danger" :icon="Delete" @click="rows.splice($index, 1)" />
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无别名，点击下方按钮添加" :image-size="60" />
      </template>
    </el-table>

    <el-button class="alias__add" type="primary" plain size="small" :icon="CirclePlus" @click="addRow">
      添加别名
    </el-button>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { CirclePlus, Delete } from '@element-plus/icons-vue'
import { detail, updateAlias } from '@/api/artist'
import type { Artist, ArtistAlias, ArtistAliasType } from '@/views/artist/types'
import { ALIAS_TYPE_META } from '@/views/artist/constants'
import { errorText } from '@/views/artist/utils'

/**
 * 别名与检索词弹窗：维护艺名、别名、曾用名、英文名、拼音、首字母，支持设置主别名。
 * - 行内编辑：新增行 ID 传 0，由服务端统一分配
 * - 主别名最多一个：单选语义，选中一行即重置其他行
 * - "艺名"类型别名保存后与歌手艺名同步（服务端处理）
 */
const props = defineProps<{
  artist: Artist | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const ALIAS_TYPE_KEYS = Object.keys(ALIAS_TYPE_META) as ArtistAliasType[]

const loading = ref(false)
const saving = ref(false)
const rows = ref<ArtistAlias[]>([])

watch(visible, (open) => {
  if (open) void load()
})

async function load(): Promise<void> {
  if (!props.artist) return
  loading.value = true
  try {
    const res = (await detail(props.artist.id)) as { aliases?: ArtistAlias[] }
    rows.value = (res.aliases ?? []).map((row) => ({ ...row }))
  } catch (err) {
    ElMessage.error(errorText(err))
    rows.value = []
  } finally {
    loading.value = false
  }
}

function addRow(): void {
  rows.value.push({ id: 0, type: 'alias', name: '', isPrimary: rows.value.length === 0 })
}

/** 主别名单选：选中一行即重置其他行（最多一个主别名） */
function setPrimary(target: ArtistAlias): void {
  rows.value.forEach((row) => {
    row.isPrimary = row === target
  })
}

/** 客户端预校验：名称非空、同类型同名不重复（服务端同样校验兜底） */
function validate(): string | null {
  const seen = new Set<string>()
  for (const row of rows.value) {
    const name = row.name.trim()
    if (!name) return '别名名称不能为空，请补全或删除空行'
    const key = `${row.type}:${name}`
    if (seen.has(key)) return `${ALIAS_TYPE_META[row.type]}「${name}」重复`
    seen.add(key)
  }
  return null
}

async function handleSave(): Promise<void> {
  if (!props.artist) return
  const error = validate()
  if (error) {
    ElMessage.warning(error)
    return
  }
  // 未显式设置主别名时默认取第一行（服务端同样保底）
  if (rows.value.length > 0 && !rows.value.some((row) => row.isPrimary)) {
    setPrimary(rows.value[0] as ArtistAlias)
  }
  saving.value = true
  try {
    await updateAlias(props.artist.id, {
      aliases: rows.value.map((row) => ({ ...row, name: row.name.trim() })),
    })
    ElMessage.success('别名与检索词已保存')
    visible.value = false
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    saving.value = false
  }
}
</script>
<style scoped lang="scss">
.alias {
  &__tip {
    margin-bottom: 12px;
  }

  &__add {
    width: 100%;
    margin-top: 10px;
    border-style: dashed;
  }
}
</style>