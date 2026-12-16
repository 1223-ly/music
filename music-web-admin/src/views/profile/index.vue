<template>
  <div class="app-container">
    <el-row :gutter="16">
      <el-col :xs="24" :md="8">
        <el-card class="page-card">
          <template #header>个人信息</template>
          <div class="profile-user">
            <el-avatar :size="64" :src="userStore.userInfo?.avatar || undefined">
              <span style="font-size: 24px">{{ userStore.displayName.slice(0, 1) }}</span>
            </el-avatar>
            <div class="profile-user__name">{{ userStore.displayName }}</div>
          </div>
          <el-descriptions :column="1" size="small" class="profile-descriptions">
            <el-descriptions-item v-for="item in infoItems" :key="item.label" :label="item.label">
              {{ item.value }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>

      <el-col :xs="24" :md="16">
        <el-card class="page-card">
          <template #header>修改密码</template>
          <el-form
            ref="passwordFormRef"
            :model="passwordForm"
            :rules="passwordRules"
            label-width="90px"
            style="max-width: 420px"
            @submit.prevent
          >
            <el-form-item label="原密码" prop="oldPassword">
              <el-input
                v-model.trim="passwordForm.oldPassword"
                type="password"
                show-password
                autocomplete="current-password"
              />
            </el-form-item>
            <el-form-item label="新密码" prop="newPassword">
              <el-input
                v-model.trim="passwordForm.newPassword"
                type="password"
                show-password
                autocomplete="new-password"
              />
            </el-form-item>
            <el-form-item label="确认密码" prop="confirmPassword">
              <el-input
                v-model.trim="passwordForm.confirmPassword"
                type="password"
                show-password
                autocomplete="new-password"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="passwordSubmitting" @click="handleChangePassword"
                >保存修改</el-button
              >
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInstance, FormRules } from 'element-plus'
import { changePassword } from '@/api/modules/auth'
import { useUserStore } from '@/stores/modules/user'
import { GENDER_LABELS, type GenderType } from '@/constants'
import { formatDateTime } from '@/utils/format'

defineOptions({ name: 'Profile' })

const router = useRouter()
const userStore = useUserStore()

const infoItems = computed(() => {
  const info = userStore.userInfo
  return [
    { label: '用户名', value: info?.username ?? '-' },
    { label: '昵称', value: info?.nickname ?? '-' },
    { label: '部门', value: info?.deptName ?? '-' },
    { label: '手机号', value: info?.mobile || '-' },
    { label: '邮箱', value: info?.email || '-' },
    { label: '性别', value: GENDER_LABELS[(info?.gender ?? 0) as GenderType] ?? '未知' },
    { label: '角色', value: userStore.roles.length ? userStore.roles.join('、') : '-' },
    { label: '注册时间', value: formatDateTime(info?.createTime) },
  ]
})

// ---------- 修改密码 ----------
const passwordFormRef = ref<FormInstance | null>(null)
const passwordSubmitting = ref(false)

const passwordForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const passwordRules: FormRules = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, max: 32, message: '密码长度为 6 ~ 32 位', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        callback(
          value !== passwordForm.oldPassword ? undefined : new Error('新密码不能与原密码相同'),
        ),
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        callback(
          value === passwordForm.newPassword ? undefined : new Error('两次输入的密码不一致'),
        ),
      trigger: 'blur',
    },
  ],
}

async function handleChangePassword(): Promise<void> {
  if (!passwordFormRef.value) return
  try {
    await passwordFormRef.value.validate()
  } catch {
    return
  }
  passwordSubmitting.value = true
  try {
    await changePassword({
      oldPassword: passwordForm.oldPassword,
      newPassword: passwordForm.newPassword,
    })
    ElMessage.success('密码修改成功，请重新登录')
    passwordFormRef.value.resetFields()
    // 修改密码后强制重新登录
    await userStore.logout()
    void router.push({ name: 'Login' })
  } finally {
    passwordSubmitting.value = false
  }
}
</script>
<style scoped lang="scss">
.profile-user {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 0 16px;

  &__name {
    margin-top: 10px;
    font-size: 16px;
    font-weight: 600;
  }
}

.profile-descriptions {
  margin-top: 8px;
}
</style>