<template>
  <div class="redirect-page" />
</template>
<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

// 页签"刷新"的中转页：挂载后立即跳回原页面，原组件因此被销毁重建
onMounted(() => {
  const path = `/${(route.params.path as string) ?? ''}`
  void router.replace({ path, query: route.query, hash: route.hash })
})
</script>