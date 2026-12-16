<template>
  <div class="error-page">
    <div class="error-page__code">404</div>
    <div class="error-page__message">抱歉，你访问的页面不存在</div>
    <div class="error-page__actions">
      <el-button type="primary" @click="router.push('/')">回到首页</el-button>
    </div>
  </div>
</template>
<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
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
    color: var(--app-primary-color);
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