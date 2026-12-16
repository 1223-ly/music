<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-card__brand">
        <img src="@/assets/logo.svg" alt="logo" />
        <h1>{{ APP_TITLE }}</h1>
        <p>音乐智能推荐平台 · 管理端</p>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" size="large" @keyup.enter="handleLogin">
        <el-form-item prop="username">
          <el-input
            v-model.trim="form.username"
            placeholder="用户名"
            :prefix-icon="User"
            autocomplete="username"
          />
        </el-form-item>
        <el-form-item prop="password">
          <el-input
            v-model.trim="form.password"
            type="password"
            show-password
            placeholder="密码"
            :prefix-icon="Lock"
            autocomplete="current-password"
          />
        </el-form-item>
        <el-form-item>
          <el-button
            class="login-card__submit"
            type="primary"
            :loading="loading"
            @click="handleLogin"
          >
            {{ loading ? '登录中...' : '登 录' }}
          </el-button>
        </el-form-item>
      </el-form>

      <el-alert
        v-if="IS_MOCK"
        class="login-card__hint"
        title="当前为 Mock 模式：admin / 123456（超级管理员），editor / 123456（普通编辑）"
        type="info"
        :closable="false"
      />
    </div>

    <footer class="login-footer">Copyright © 2026 MusicSmart</footer>
  </div>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { User, Lock } from '@element-plus/icons-vue'
import { APP_TITLE, HOME_PATH, IS_MOCK } from '@/config'
import { useUserStore } from '@/stores/modules/user'
import { isValidUsername } from '@/utils/validate'

const userStore = useUserStore()
const route = useRoute()
const router = useRouter()

const formRef = ref<FormInstance | null>(null)
const loading = ref(false)

const form = reactive({
  username: IS_MOCK ? 'admin' : '',
  password: IS_MOCK ? '123456' : '',
})

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        callback(
          isValidUsername(value)
            ? undefined
            : new Error('用户名为字母开头的 3~20 位字母、数字或下划线'),
        ),
      trigger: 'blur',
    },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 32, message: '密码长度为 6 ~ 32 位', trigger: 'blur' },
  ],
}

async function handleLogin(): Promise<void> {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  loading.value = true
  try {
    await userStore.login(form)
    ElMessage.success('登录成功')
    // 守卫会在跳转过程中拉取用户信息并注册动态路由
    const redirect = route.query.redirect
    await router.push(
      typeof redirect === 'string' && redirect.startsWith('/') ? redirect : HOME_PATH,
    )
  } catch {
    // 错误提示已由请求封装统一处理
  } finally {
    loading.value = false
  }
}
</script>
<style scoped lang="scss">
.login-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  background:
    radial-gradient(circle at 20% 20%, rgb(99 102 241 / 25%), transparent 40%),
    radial-gradient(circle at 80% 80%, rgb(168 85 247 / 25%), transparent 40%), var(--app-bg-page);
}

.login-card {
  width: 400px;
  padding: 36px 36px 28px;
  border-radius: 12px;
  background: var(--app-bg-card);
  box-shadow: var(--el-box-shadow);

  &__brand {
    margin-bottom: 24px;
    text-align: center;

    img {
      width: 48px;
      height: 48px;
    }

    h1 {
      margin: 12px 0 4px;
      font-size: 20px;
      color: var(--app-text-primary);
    }

    p {
      margin: 0;
      font-size: 13px;
      color: var(--app-text-secondary);
    }
  }

  &__submit {
    width: 100%;
  }

  &__hint {
    margin-top: 4px;
  }
}

.login-footer {
  margin-top: 32px;
  font-size: 12px;
  color: var(--app-text-secondary);
}
</style>