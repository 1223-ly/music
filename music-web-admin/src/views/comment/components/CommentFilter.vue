<template>
  <!-- eslint-disable vue/no-mutating-props -->
  <SearchForm :model="model" @search="emitSearch">
    <el-form-item label="评论内容">
      <el-input
        v-model.trim="model.keyword"
        placeholder="内容关键词模糊搜索"
        clearable
        style="width: 180px"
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
      <el-form-item label="评论用户">
        <el-input
          v-model.trim="model.user"
          placeholder="昵称模糊搜索"
          clearable
          style="width: 140px"
          @keyup.enter="emitSearch"
        />
      </el-form-item>
      <el-form-item label="关联歌曲">
        <el-input
          v-model.trim="model.song"
          placeholder="歌名模糊搜索"
          clearable
          style="width: 140px"
          @keyup.enter="emitSearch"
        />
      </el-form-item>
      <el-form-item label="评论状态">
        <el-select v-model="model.commentStatus" placeholder="全部" clearable style="width: 120px">
          <el-option
            v-for="(meta, key) in COMMENT_STATUS_META"
            :key="key"
            :label="meta.label"
            :value="key"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="举报状态">
        <el-select v-model="model.reportStatus" placeholder="全部" clearable style="width: 120px">
          <el-option label="有举报" value="reported" />
          <el-option label="无举报" value="none" />
        </el-select>
      </el-form-item>
      <el-form-item label="敏感词">
        <el-select v-model="model.sensitiveHit" placeholder="全部" clearable style="width: 130px">
          <el-option label="有敏感词命中" value="hit" />
          <el-option label="无命中" value="none" />
        </el-select>
      </el-form-item>
      <el-form-item label="评论时间">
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
      <el-form-item label="处理时间">
        <el-date-picker
          v-model="model.handleTimeRange"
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
        <el-badge v-if="advancedActive && !advancedOpen" is-dot class="comment-filter__dot" />
      </el-button>
    </el-form-item>
  </SearchForm>
</template>

<script setup lang="ts">
 
// 说明：filters 是父组件持有的 reactive 对象，SearchForm 体系约定子组件直接
// 修改其字段（重置按钮同样如此，见 SearchForm/index.vue 内的先例），此处沿用。
import { computed, ref } from 'vue'
import { AUDIT_STATUS_META, COMMENT_STATUS_META } from '@/views/comment/constants'
import type { AuditStatus, CommentStatus, ReportStatus } from '@/views/comment/types'

/**
 * 评论筛选区：常用条件常显（关键词 / 审核状态），其余为高级筛选（可展开 / 收起，
 * 收起时不丢失已填条件）。队列视图切换由父组件控制 auditStatus 字段，
 * 本组件仅负责展示与收集。
 */
const props = defineProps<{
  model: {
    keyword: string
    user: string
    song: string
    commentStatus: CommentStatus | ''
    auditStatus: AuditStatus | ''
    reportStatus: ReportStatus | ''
    sensitiveHit: 'hit' | 'none' | ''
    createTimeRange: [string, string] | undefined
    handleTimeRange: [string, string] | undefined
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
    filled(props.model.user) ||
    filled(props.model.song) ||
    filled(props.model.commentStatus) ||
    filled(props.model.reportStatus) ||
    filled(props.model.sensitiveHit) ||
    !!props.model.createTimeRange ||
    !!props.model.handleTimeRange,
)

function emitSearch(): void {
  emit('search')
}
</script>

<style scoped lang="scss">
.comment-filter {
  &__dot {
    margin-left: 4px;
  }
}
</style>
