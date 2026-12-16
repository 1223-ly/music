<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <SearchForm :model="model" @search="emitSearch">
    <el-form-item label="歌手名称">
      <el-input
        v-model.trim="model.name"
        placeholder="姓名 / 本名模糊搜索"
        clearable
        style="width: 170px"
        @keyup.enter="emitSearch"
      />
    </el-form-item>
    <el-form-item label="艺名">
      <el-input
        v-model.trim="model.stageName"
        placeholder="艺名模糊搜索"
        clearable
        style="width: 150px"
        @keyup.enter="emitSearch"
      />
    </el-form-item>
    <el-form-item label="审核状态">
      <el-select v-model="model.auditStatus" placeholder="全部" clearable style="width: 120px">
        <el-option
          v-for="(meta, key) in AUDIT_STATUS_META"
          :key="key"
          :label="meta.label"
          :value="key"
        />
      </el-select>
    </el-form-item>

    <!-- 高级筛选：收起时不丢失已填条件 -->
    <template v-if="advancedOpen">
      <el-form-item label="别名">
        <el-input
          v-model.trim="model.alias"
          placeholder="别名 / 曾用名 / 英文名"
          clearable
          style="width: 160px"
          @keyup.enter="emitSearch"
        />
      </el-form-item>
      <el-form-item label="拼音">
        <el-input
          v-model.trim="model.pinyin"
          placeholder="拼音 / 首字母"
          clearable
          style="width: 150px"
          @keyup.enter="emitSearch"
        />
      </el-form-item>
      <el-form-item label="地区">
        <el-select v-model="model.region" placeholder="全部地区" clearable style="width: 130px">
          <el-option v-for="item in REGION_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="分类">
        <el-select v-model="model.category" placeholder="全部分类" clearable style="width: 140px">
          <el-option
            v-for="item in categories"
            :key="item.id"
            :label="item.status === 'disabled' ? `${item.name}（已停用）` : item.name"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="展示状态">
        <el-select v-model="model.visibility" placeholder="全部" clearable style="width: 120px">
          <el-option
            v-for="(meta, key) in VISIBILITY_META"
            :key="key"
            :label="meta.label"
            :value="key"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="创建时间">
        <el-date-picker
          v-model="model.createTimeRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 230px"
        />
      </el-form-item>
    </template>

    <el-form-item>
      <el-button link type="primary" @click="advancedOpen = !advancedOpen">
        {{ advancedOpen ? '收起高级筛选' : '展开高级筛选' }}
        <el-badge v-if="advancedActive && !advancedOpen" is-dot class="artist-filter__dot" />
      </el-button>
      <span class="artist-filter__hint">
        地区字典：{{ REGION_OPTIONS.join(' / ') }}；性别：{{
          GENDER_OPTIONS.map((item) => item.label).join(' / ')
        }}
      </span>
    </el-form-item>
  </SearchForm>
</template>

<script setup lang="ts">
 
// 说明：filters 是父组件持有的 reactive 对象，SearchForm 体系约定子组件直接
// 修改其字段（重置按钮同样如此，见 SearchForm/index.vue 内的先例），此处沿用。
import { computed, onMounted, ref } from 'vue'
import { useArtistCategories } from '@/views/artist/composables/useArtistCategories'
import {
  AUDIT_STATUS_META,
  GENDER_OPTIONS,
  REGION_OPTIONS,
  VISIBILITY_META,
} from '@/views/artist/constants'
import type { AuditStatus, ArtistVisibility } from '@/views/artist/types'
import { errorText } from '@/views/artist/utils'

/**
 * 歌手筛选区：常用条件常显（名称 / 艺名 / 审核状态），别名 / 拼音 / 地区 / 分类 /
 * 展示状态 / 创建时间为高级筛选（可展开 / 收起，收起时不丢失已填条件）。
 * 分类选项来自接口（分类可维护，见 CategoryDialog），不直接引用 mock 静态数组。
 */
const props = defineProps<{
  model: {
    name: string
    stageName: string
    alias: string
    pinyin: string
    region: string
    category: number | ''
    auditStatus: AuditStatus | ''
    visibility: ArtistVisibility | ''
    createTimeRange: [string, string] | undefined
  }
}>()

const emit = defineEmits<{
  search: []
}>()

const advancedOpen = ref(false)

const { categories, ensureCategories } = useArtistCategories()

onMounted(() => {
  ensureCategories().catch((err: unknown) => ElMessage.error(errorText(err)))
})

/** SearchForm 重置时会把非字符串字段置为 undefined，判断"已填"需同时排除 '' / undefined / null */
function filled(value: unknown): boolean {
  return value !== '' && value !== undefined && value !== null
}

/** 高级筛选是否生效（收起时显示红点，避免用户误以为条件失效） */
const advancedActive = computed(
  () =>
    filled(props.model.alias) ||
    filled(props.model.pinyin) ||
    filled(props.model.region) ||
    filled(props.model.category) ||
    filled(props.model.visibility) ||
    !!props.model.createTimeRange,
)

function emitSearch(): void {
  emit('search')
}
</script>

<style scoped lang="scss">
.artist-filter {
  &__dot {
    margin-left: 4px;
  }

  &__hint {
    display: inline-block;
    max-width: 520px;
    margin-left: 8px;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }
}
</style>
