<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <SearchForm :model="model" @search="emitSearch">
    <el-form-item label="歌单名称">
      <el-input
        v-model.trim="model.name"
        placeholder="歌单名称模糊搜索"
        clearable
        style="width: 170px"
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
      <el-form-item label="创建者">
        <el-input
          v-model.trim="model.creator"
          placeholder="创建者昵称模糊搜索"
          clearable
          style="width: 150px"
          @keyup.enter="emitSearch"
        />
      </el-form-item>
      <el-form-item label="歌单类型">
        <el-select
          v-model="model.playlistType"
          placeholder="全部类型"
          clearable
          style="width: 130px"
        >
          <el-option
            v-for="item in PLAYLIST_TYPE_OPTIONS"
            :key="item"
            :label="item"
            :value="item"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="歌曲数量">
        <el-input-number
          v-model="model.songCountMin"
          :min="0"
          :max="999"
          controls-position="right"
          placeholder="最少"
          style="width: 100px"
        />
        <span class="playlist-filter__separator">~</span>
        <el-input-number
          v-model="model.songCountMax"
          :min="0"
          :max="999"
          controls-position="right"
          placeholder="最多"
          style="width: 100px"
        />
      </el-form-item>
      <el-form-item label="展示状态">
        <el-select v-model="model.displayStatus" placeholder="全部" clearable style="width: 120px">
          <el-option
            v-for="(meta, key) in DISPLAY_STATUS_META"
            :key="key"
            :label="meta.label"
            :value="key"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="精选状态">
        <el-select v-model="model.featureStatus" placeholder="全部" clearable style="width: 120px">
          <el-option
            v-for="(meta, key) in FEATURE_STATUS_META"
            :key="key"
            :label="meta.label"
            :value="key"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="举报数">
        <el-select v-model="model.reportMin" placeholder="不限" clearable style="width: 140px">
          <el-option
            v-for="item in REPORT_MIN_OPTIONS"
            :key="item"
            :label="`未处理 ≥ ${item} 条`"
            :value="item"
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
        <el-badge v-if="advancedActive && !advancedOpen" is-dot class="playlist-filter__dot" />
      </el-button>
      <span class="playlist-filter__hint"> 歌单类型：{{ PLAYLIST_TYPE_OPTIONS.join(' / ') }} </span>
    </el-form-item>
  </SearchForm>
</template>

<script setup lang="ts">
 
// 说明：filters 是父组件持有的 reactive 对象，SearchForm 体系约定子组件直接
// 修改其字段（重置按钮同样如此，见 SearchForm/index.vue 内的先例），此处沿用。
import { computed, ref } from 'vue'
import {
  AUDIT_STATUS_META,
  DISPLAY_STATUS_META,
  FEATURE_STATUS_META,
  PLAYLIST_TYPE_OPTIONS,
} from '@/views/playlist/constants'
import type { AuditStatus, DisplayStatus, FeatureStatus } from '@/views/playlist/types'

/**
 * 歌单筛选区：常用条件常显（名称 / 审核状态），其余为高级筛选（可展开 / 收起，
 * 收起时不丢失已填条件）。字典为静态枚举（歌单类型 / 状态映射）。
 */
const props = defineProps<{
  model: {
    name: string
    creator: string
    playlistType: string
    songCountMin: number | undefined
    songCountMax: number | undefined
    auditStatus: AuditStatus | ''
    displayStatus: DisplayStatus | ''
    featureStatus: FeatureStatus | ''
    reportMin: number | undefined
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
    filled(props.model.creator) ||
    filled(props.model.playlistType) ||
    filled(props.model.songCountMin) ||
    filled(props.model.songCountMax) ||
    filled(props.model.displayStatus) ||
    filled(props.model.featureStatus) ||
    filled(props.model.reportMin) ||
    !!props.model.createTimeRange,
)

/** 举报数筛选项：≥N 条未处理举报 */
const REPORT_MIN_OPTIONS = [1, 2, 3, 5]

function emitSearch(): void {
  emit('search')
}
</script>

<style scoped lang="scss">
.playlist-filter {
  &__dot {
    margin-left: 4px;
  }

  &__separator {
    margin: 0 6px;
    color: var(--el-text-color-placeholder);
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
