<template>
  <el-tag :type="meta.tagType" size="small">{{ meta.label }}</el-tag>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { UserStatusType } from '@/types/user'
import { USER_STATUS_META } from '@/views/user/constants'

/**
 * 账号状态标签（颜色语义全站统一：正常=绿、禁用=橙、封禁=红、注销=灰）
 * 防御式取值：表格首帧渲染时 row 可能尚未就绪（status 为 undefined），
 * 任何渲染期异常都会中断路由过渡导致整页卡死，因此这里绝不抛错。
 */
const props = defineProps<{
  status: UserStatusType
}>()

const meta = computed(() => USER_STATUS_META[props.status] ?? { label: '未知', tagType: 'info' })
</script>