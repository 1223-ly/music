<template>
  <div class="error-page">
    <div class="error-page__code">403</div>
    <div class="error-page__message">抱歉，你没有访问该页面的权限</div>
    <div class="error-page__actions">
      <el-button type="primary" @click="goBack">返回上一页</el-button>
      <el-button @click="router.push('/')">回到首页</el-button>
    </div>
  </div>
</template>
<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()

function goBack(): void {
  void router.back()
}
</script>
<style scoped lang="scss">
.error-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  gap: 12px;

  &__code {
    font-size: 96px;
    font-weight: 700;
    color: var(--el-color-warning);
    line-height: 1;
  }

  &__message {
    font-size: 16px;
    color: var(--app-text-secondary);
  }

  &__actions {
    margin-top: 12px;
  }
}
</style>