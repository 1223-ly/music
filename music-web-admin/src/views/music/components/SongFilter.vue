<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <SearchForm :model="model" @search="emitSearch">
    <el-form-item label="歌曲名称">
      <el-input
        v-model.trim="model.name"
        placeholder="名称模糊搜索"
        clearable
        style="width: 170px"
        @keyup.enter="emitSearch"
      />
    </el-form-item>
    <el-form-item label="歌手">
      <el-input
        v-model.trim="model.artist"
        placeholder="歌手模糊搜索"
        clearable
        style="width: 150px"
        @keyup.enter="emitSearch"
      />
    </el-form-item>
    <el-form-item label="状态">
      <el-select v-model="model.status" placeholder="全部" clearable style="width: 120px">
        <el-option
          v-for="(meta, key) in SONG_STATUS_META"
          :key="key"
          :label="meta.label"
          :value="key"
        />
      </el-select>
    </el-form-item>

    <!-- 高级筛选：收起时不丢失已填条件 -->
    <template v-if="advancedOpen">
      <el-form-item label="专辑">
        <el-input
          v-model.trim="model.album"
          placeholder="专辑模糊搜索"
          clearable
          style="width: 150px"
        />
      </el-form-item>
      <el-form-item label="分类">
        <el-select v-model="model.category" placeholder="全部分类" clearable style="width: 120px">
          <el-option v-for="item in MUSIC_CATEGORIES" :key="item" :label="item" :value="item" />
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
      <el-form-item label="更新时间">
        <el-date-picker
          v-model="model.updateTimeRange"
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
        <el-badge v-if="advancedActive && !advancedOpen" is-dot class="filter-advanced__dot" />
      </el-button>
      <span class="filter-advanced__langs">语言字典：{{ MUSIC_LANGUAGES.join(' / ') }}</span>
    </el-form-item>
  </SearchForm>
</template>

<script setup lang="ts">
 
// 说明：filters 是父组件持有的 reactive 对象，SearchForm 体系约定子组件直接
// 修改其字段（重置按钮同样如此，见 SearchForm/index.vue 内的先例），此处沿用。
import { computed, ref } from 'vue'
import { MUSIC_CATEGORIES, MUSIC_LANGUAGES } from '@/views/music/mock'
import { SONG_STATUS_META } from '@/views/music/constants'
import type { SongStatus } from '@/views/music/types'

/**
 * 歌曲筛选区：常用条件常显，专辑/分类/时间范围为高级筛选（可展开/收起）。
 * model 由父组件以 reactive 传入（与 SearchForm 约定一致），重置逻辑复用 SearchForm。
 */
const props = defineProps<{
  model: {
    name: string
    artist: string
    album: string
    category: string
    status: SongStatus | ''
    createTimeRange: [string, string] | undefined
    updateTimeRange: [string, string] | undefined
  }
}>()

const emit = defineEmits<{
  search: []
}>()

const advancedOpen = ref(false)

/** 高级筛选是否生效（收起时显示红点，避免用户误以为条件失效） */
const advancedActive = computed(
  () =>
    !!props.model.album ||
    !!props.model.category ||
    !!props.model.createTimeRange ||
    !!props.model.updateTimeRange,
)

function emitSearch(): void {
  emit('search')
}
</script>

<style scoped lang="scss">
.filter-advanced {
  &__dot {
    margin-left: 4px;
  }

  &__langs {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
