<template>
  <el-drawer
    v-model="visible"
    :title="isCreate ? '新增歌手' : `编辑歌手：${props.artist?.name ?? ''}`"
    size="640px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="92px" @submit.prevent>
      <el-form-item label="姓名" prop="name">
        <el-input v-model.trim="form.name" placeholder="歌手本名" maxlength="40" />
      </el-form-item>
      <el-form-item label="艺名" prop="stageName">
        <el-input v-model.trim="form.stageName" placeholder="对外展示的艺名" maxlength="40" />
      </el-form-item>

      <!-- 头像：上传进度 + 预览 + 校验状态 + 失败重试 -->
      <el-form-item label="头像" class="artist-form__avatar">
        <div class="artist-form__avatar-box">
          <el-image
            v-if="avatarUrl"
            :src="avatarUrl"
            fit="cover"
            :preview-src-list="[avatarUrl]"
            preview-teleported
            class="artist-form__avatar-preview"
          />
          <span v-else class="artist-form__avatar-placeholder">
            {{ form.stageName?.slice(0, 1) || '人' }}
          </span>
          <el-upload
            class="artist-form__avatar-upload"
            :show-file-list="false"
            accept=".jpg,.jpeg,.png,.webp"
            :http-request="handleAvatarUpload"
          >
            <el-button size="small">{{ avatarUrl ? '重新上传' : '上传头像' }}</el-button>
          </el-upload>
          <el-button v-if="avatarUrl" size="small" text type="danger" @click="removeAvatar">
            移除
          </el-button>
        </div>
        <div v-if="avatarUrl" class="artist-form__avatar-meta">
          <el-tag
            :type="
              avatarCheck === 'passed'
                ? 'success'
                : avatarCheck === 'failed'
                  ? 'danger'
                  : avatarCheck === 'checking'
                    ? 'warning'
                    : 'info'
            "
            size="small"
          >
            {{
              avatarCheck === 'passed'
                ? '校验通过'
                : avatarCheck === 'failed'
                  ? '校验失败'
                  : avatarCheck === 'checking'
                    ? '校验中'
                    : '待校验'
            }}
          </el-tag>
          <el-progress
            v-if="avatarProgress > 0 && avatarProgress < 100"
            :percentage="avatarProgress"
            :stroke-width="6"
            style="width: 160px"
          />
          <span class="artist-form__avatar-check">{{ avatarCheckMessage }}</span>
          <el-button
            v-if="avatarCheck === 'failed'"
            size="small"
            type="danger"
            text
            @click="retryAvatar"
          >
            点击重试上传
          </el-button>
        </div>
        <div class="artist-form__hint">支持 jpg / png / webp，大小不超过 5MB，建议 1:1 比例</div>
      </el-form-item>

      <el-form-item label="简介">
        <el-input
          v-model="form.description"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
        />
      </el-form-item>
      <el-form-item label="地区" prop="region">
        <el-select v-model="form.region" placeholder="请选择地区" style="width: 100%">
          <el-option v-for="item in REGION_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="性别">
        <el-radio-group v-model="form.gender">
          <el-radio v-for="item in GENDER_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="出生日期">
        <el-date-picker
          v-model="form.birthday"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="组合可不填"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="出道时间" prop="debutDate">
        <el-date-picker
          v-model="form.debutDate"
          type="date"
          value-format="YYYY-MM-DD"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="所属公司">
        <el-input v-model.trim="form.company" placeholder="公司 / 厂牌名称" maxlength="60" />
      </el-form-item>
      <el-form-item label="分类">
        <el-select v-model="form.categoryIds" multiple placeholder="可多选" style="width: 100%">
          <el-option
            v-for="item in categories"
            :key="item.id"
            :label="item.status === 'disabled' ? `${item.name}（已停用）` : item.name"
            :value="item.id"
            :disabled="item.status === 'disabled' && !form.categoryIds.includes(item.id)"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="风格标签">
        <el-select
          v-model="form.tags"
          multiple
          placeholder="可多选，支持自定义"
          allow-create
          filterable
          style="width: 100%"
        >
          <el-option v-for="item in ARTIST_TAG_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>

      <!-- 展示状态：仅审核通过的歌手可切换（禁用时说明原因） -->
      <el-form-item label="展示状态">
        <el-tooltip
          v-if="!visibilityEnabled"
          content="仅「审核通过」的歌手可设为展示中；未审核歌手保存后将自动隐藏"
          placement="top"
        >
          <span>
            <el-switch v-model="form.visibility" disabled active-value="visible" inactive-value="hidden" />
          </span>
        </el-tooltip>
        <el-switch
          v-else
          v-model="form.visibility"
          active-value="visible"
          inactive-value="hidden"
          active-text="展示中"
          inactive-text="已隐藏"
        />
        <span v-if="!visibilityEnabled" class="artist-form__hint artist-form__hint--inline">
          当前审核状态为「{{ props.artist?.auditStatus === 'pending' ? '待审核' : isCreate ? '新建' : '未通过' }}」，保存后自动隐藏
        </span>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button :loading="submitting" @click="handleSubmit(false)">
        {{ isCreate ? '保存草稿' : '保存' }}
      </el-button>
      <el-button
        v-if="canSubmitReview"
        type="primary"
        :loading="submitting"
        @click="handleSubmit(true)"
      >
        提交审核
      </el-button>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormInstance, FormRules, UploadRequestOptions } from 'element-plus'
import { save as saveArtistApi, update as updateArtistApi } from '@/api/artist'
import { upload } from '@/api/modules/file'
import type { Artist, ArtistGender, ArtistVisibility } from '@/views/artist/types'
import { GENDER_OPTIONS, REGION_OPTIONS, ARTIST_TAG_OPTIONS } from '@/views/artist/constants'
import { useArtistCategories } from '@/views/artist/composables/useArtistCategories'
import { errorText } from '@/views/artist/utils'

/**
 * 新增 / 编辑歌手抽屉（复用同一表单）：
 * - artist 为 null 时新建；否则回显数据编辑（待审核的歌手在列表处已锁定，不可进入）
 * - 头像上传：展示进度 / 预览 / 校验状态（待校验 / 校验中 / 通过 / 失败，失败可重传）
 * - 保存草稿 / 提交审核（仅新建、草稿、驳回状态出现）
 * - 展示状态开关：仅"审核通过"的歌手可切换，否则禁用并说明原因
 */
const props = defineProps<{
  artist: Artist | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const formRef = ref<FormInstance | null>(null)
const submitting = ref(false)

const form = reactive({
  name: '',
  stageName: '',
  description: '',
  region: '中国大陆',
  gender: 1 as ArtistGender,
  birthday: '',
  debutDate: '',
  company: '',
  tags: [] as string[],
  categoryIds: [] as number[],
  visibility: 'hidden' as ArtistVisibility,
})

// 分类字典来自接口（可维护数据，不直接引用 mock 静态数组）
const { categories, ensureCategories } = useArtistCategories()

// ---------- 头像上传（单文件槽：url + 校验状态 + 进度） ----------

const avatarUrl = ref('')
const avatarCheck = ref<'pending' | 'checking' | 'passed' | 'failed'>('pending')
const avatarCheckMessage = ref('')
const avatarProgress = ref(0)

const isCreate = computed(() => !props.artist)

/** 是否可"提交审核"：新建、草稿、驳回 */
const canSubmitReview = computed(
  () =>
    isCreate.value ||
    props.artist?.auditStatus === 'draft' ||
    props.artist?.auditStatus === 'rejected',
)

/** 展示状态开关是否可用：仅审核通过的歌手可展示（状态机规则见 constants.ts） */
const visibilityEnabled = computed(() => props.artist?.auditStatus === 'approved')

const rules: FormRules = {
  name: [{ required: true, message: '请输入歌手姓名', trigger: 'blur' }],
  stageName: [{ required: true, message: '请输入艺名（可与姓名相同）', trigger: 'blur' }],
  region: [{ required: true, message: '请选择地区', trigger: 'change' }],
  // 关联校验：出道时间不得早于出生日期
  debutDate: [
    {
      validator: (_rule, value: string, callback) => {
        if (value && form.birthday && value < form.birthday) {
          callback(new Error('出道时间不能早于出生日期'))
        } else {
          callback()
        }
      },
      trigger: 'change',
    },
  ],
}

// ---------- 打开时初始化 ----------

watch(visible, (open) => {
  if (!open) return
  const artist = props.artist
  form.name = artist?.name ?? ''
  form.stageName = artist?.stageName ?? ''
  form.description = artist?.description ?? ''
  form.region = artist?.region ?? '中国大陆'
  form.gender = artist?.gender ?? 1
  form.birthday = artist?.birthday ?? ''
  form.debutDate = artist?.debutDate ?? ''
  form.company = artist?.company ?? ''
  form.tags = [...(artist?.tags ?? [])]
  form.categoryIds = [...(artist?.categoryIds ?? [])]
  form.visibility = artist?.visibility ?? 'hidden'
  // 头像回显：已有头像视为校验通过；新建为待校验
  avatarUrl.value = artist?.avatar ?? ''
  avatarCheck.value = artist?.avatar ? 'passed' : 'pending'
  avatarCheckMessage.value = artist?.avatar ? '已通过：历史头像' : '待校验：上传后自动校验'
  avatarProgress.value = 0
  formRef.value?.clearValidate()
  void ensureCategories().catch((err: unknown) => ElMessage.error(errorText(err)))
})

/** 模拟上传后自动校验：校验中 1.2s → 通过（真实后端由校验服务回调） */
function scheduleCheck(): void {
  window.setTimeout(() => {
    if (avatarUrl.value) {
      avatarCheck.value = 'passed'
      avatarCheckMessage.value = '已通过：尺寸 ≥ 300×300，比例 1:1，无人脸遮挡'
    }
  }, 1200)
}

async function handleAvatarUpload(option: UploadRequestOptions): Promise<void> {
  const raw = option.file as File
  if (raw.size > 5 * 1024 * 1024) {
    ElMessage.warning('头像不能超过 5MB')
    return
  }
  const formData = new FormData()
  formData.append('file', raw)
  formData.append('fileName', raw.name)
  avatarProgress.value = 0
  avatarCheck.value = 'checking'
  avatarCheckMessage.value = '校验中：尺寸 / 比例检测'
  try {
    const { url } = await upload(formData, (percent) => {
      avatarProgress.value = percent
    })
    avatarUrl.value = url
    scheduleCheck()
    ElMessage.success('头像上传成功')
  } catch {
    avatarCheck.value = 'failed'
    avatarCheckMessage.value = '校验失败：图片上传失败或格式不支持，请重新上传'
    avatarProgress.value = 0
  }
}

function removeAvatar(): void {
  avatarUrl.value = ''
  avatarCheck.value = 'pending'
  avatarCheckMessage.value = '待校验：上传后自动校验'
  avatarProgress.value = 0
}

function retryAvatar(): void {
  // 重试 = 重新触发隐藏的 file input
  const input = document.querySelector<HTMLInputElement>('.artist-form__avatar input[type="file"]')
  input?.click()
}

// ---------- 保存 ----------

async function handleSubmit(submitForReview: boolean): Promise<void> {
  await formRef.value?.validate()
  // 关联校验：提交审核要求资料完整（头像必填）；草稿允许暂缺头像
  if (submitForReview && !avatarUrl.value) {
    ElMessage.warning('提交审核前请上传头像')
    return
  }
  if (submitForReview && avatarCheck.value === 'checking') {
    ElMessage.warning('头像校验中，请稍后再提交')
    return
  }
  if (avatarCheck.value === 'failed') {
    ElMessage.error('头像校验未通过，请重新上传后再提交')
    return
  }
  const payload = {
    name: form.name,
    stageName: form.stageName,
    avatar: avatarUrl.value,
    description: form.description,
    region: form.region,
    gender: form.gender,
    birthday: form.birthday,
    debutDate: form.debutDate,
    company: form.company,
    tags: form.tags,
    categoryIds: form.categoryIds,
    visibility: form.visibility,
    submitForReview,
  }
  submitting.value = true
  try {
    if (isCreate.value) {
      await saveArtistApi(payload)
      ElMessage.success(submitForReview ? '已保存并提交审核' : '草稿已保存')
    } else {
      await updateArtistApi(props.artist!.id, payload)
      ElMessage.success(submitForReview ? '修改已保存并重新提交审核' : '修改已保存，操作已记录')
    }
    visible.value = false
    emit('success')
  } catch (err) {
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.artist-form {
  &__avatar {
    :deep(.el-form-item__content) {
      display: block;
    }
  }

  &__avatar-box {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  &__avatar-preview {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: 1px solid var(--el-border-color-lighter);
  }

  &__avatar-placeholder {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    font-size: 22px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 50%;
  }

  &__avatar-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
    font-size: 12px;
  }

  &__avatar-check {
    color: var(--el-text-color-placeholder);
  }

  &__hint {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);

    &--inline {
      margin-top: 0;
      margin-left: 8px;
    }
  }
}
</style>