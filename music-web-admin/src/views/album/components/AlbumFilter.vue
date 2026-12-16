<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <SearchForm :model="model" @search="emitSearch">
    <el-form-item label="专辑名称">
      <el-input
        v-model.trim="model.name"
        placeholder="专辑名称模糊搜索"
        clearable
        style="width: 170px"
        @keyup.enter="emitSearch"
      />
    </el-form-item>
    <el-form-item label="状态">
      <el-select v-model="model.status" placeholder="全部" clearable style="width: 120px">
        <el-option
          v-for="(meta, key) in ALBUM_STATUS_META"
          :key="key"
          :label="meta.label"
          :value="key"
        />
      </el-select>
    </el-form-item>

    <!-- 高级筛选：收起时不丢失已填条件 -->
    <template v-if="advancedOpen">
      <el-form-item label="歌手">
        <el-input
          v-model.trim="model.artist"
          placeholder="所属歌手模糊搜索"
          clearable
          style="width: 150px"
          @keyup.enter="emitSearch"
        />
      </el-form-item>
      <el-form-item label="发行时间">
        <el-date-picker
          v-model="model.releaseDateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始"
          end-placeholder="结束"
          style="width: 230px"
        />
      </el-form-item>
      <el-form-item label="专辑类型">
        <el-select v-model="model.albumType" placeholder="全部类型" clearable style="width: 130px">
          <el-option v-for="item in ALBUM_TYPE_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="版本类型">
        <el-select
          v-model="model.versionType"
          placeholder="全部版本"
          clearable
          style="width: 120px"
        >
          <el-option v-for="item in VERSION_TYPE_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="完整性">
        <el-select v-model="model.completeness" placeholder="全部" clearable style="width: 130px">
          <el-option
            v-for="(meta, key) in COMPLETENESS_META"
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
        <el-badge v-if="advancedActive && !advancedOpen" is-dot class="album-filter__dot" />
      </el-button>
      <span class="album-filter__hint">
        专辑类型：{{ ALBUM_TYPE_OPTIONS.join(' / ') }}；版本：{{ VERSION_TYPE_OPTIONS.join(' / ') }}
      </span>
    </el-form-item>
  </SearchForm>
</template>
<script setup lang="ts">
// 说明：filters 是父组件持有的 reactive 对象，SearchForm 体系约定子组件直接
// 修改其字段（重置按钮同样如此，见 SearchForm/index.vue 内的先例），此处沿用。
import { computed, ref } from 'vue'
import {
  ALBUM_STATUS_META,
  ALBUM_TYPE_OPTIONS,
  COMPLETENESS_META,
  VERSION_TYPE_OPTIONS,
} from '@/views/album/constants'
import type { AlbumStatus, CompletenessStatus } from '@/views/album/types'

/**
 * 专辑筛选区：常用条件常显（名称 / 状态），其余为高级筛选（可展开 / 收起，
 * 收起时不丢失已填条件）。字典为静态枚举（专辑类型 / 版本类型 / 完整性状态）。
 */
const props = defineProps<{
  model: {
    name: string
    artist: string
    releaseDateRange: [string, string] | undefined
    albumType: string
    versionType: string
    status: AlbumStatus | ''
    completeness: CompletenessStatus | ''
    createTimeRange: [string, string] | undefined
  }
}>()

const emit = defineEmits<{
  search: []
}>()

const advancedOpen = ref(false)

/** SearchForm 重置时会把非字符串字段置为 undefined，判断"已填"需同时排除空值 */
function filled(value: unknown): boolean {
  return value !== '' && value !== undefined && value !== null
}

/** 高级筛选是否生效（收起时显示红点，避免用户误以为条件失效） */
const advancedActive = computed(
  () =>
    filled(props.model.artist) ||
    !!props.model.releaseDateRange ||
    filled(props.model.albumType) ||
    filled(props.model.versionType) ||
    filled(props.model.completeness) ||
    !!props.model.createTimeRange,
)

function emitSearch(): void {
  emit('search')
}
</script>
<style scoped lang="scss">
.album-filter {
  &__dot {
    margin-left: 4px;
  }

  &__hint {
    display: inline-block;
    max-width: 560px;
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
