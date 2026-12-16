<template>
  <el-form inline class="search-form" @submit.prevent>
    <slot />
    <el-form-item>
      <el-button type="primary" @click="handleSearch">查询</el-button>
      <el-button @click="handleReset">重置</el-button>
    </el-form-item>
  </el-form>
</template>
<script setup lang="ts">
/**
 * SearchForm：查询区容器（内联表单 + 查询/重置按钮）
 *
 * 页面传入 reactive 的筛选对象作为 model，在默认插槽里自行摆放 el-form-item；
 * 重置按钮会把各字段恢复为初始类型对应的空值（字符串 ''，其余 undefined）。
 */
const props = defineProps<{
  /** 筛选参数对象（reactive），与 DataTable 的 params 通常为同一个对象 */
  model: Record<string, unknown>
  /** 重置后是否自动触发查询，默认触发 */
  searchAfterReset?: boolean
}>()

const emit = defineEmits<{
  search: []
  reset: []
}>()

function handleSearch(): void {
  emit('search')
}

function handleReset(): void {
  Object.keys(props.model).forEach((key) => {
    const value = props.model[key]
    // model 由父组件以 reactive 传入并共享给 DataTable，此处按设计直接变更其字段
    // eslint-disable-next-line vue/no-mutating-props
    props.model[key] = typeof value === 'string' ? '' : undefined
  })
  emit('reset')
  if (props.searchAfterReset !== false) {
    emit('search')
  }
}

defineExpose({ handleSearch, handleReset })
</script>
<style scoped lang="scss">
.search-form {
  .el-form-item {
    margin-bottom: 8px;
  }
}
</style>