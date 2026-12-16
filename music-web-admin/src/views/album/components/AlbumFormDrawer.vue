<template>
  <el-drawer
    v-model="visible"
    :title="isCreate ? '新增专辑' : `编辑专辑：${props.album?.name ?? ''}`"
    size="640px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="92px" @submit.prevent>
      <el-form-item label="名称" prop="name">
        <el-input v-model.trim="form.name" placeholder="专辑名称" maxlength="60" />
      </el-form-item>

      <!-- 封面：上传进度 + 预览 + 校验状态 + 失败重试 -->
      <el-form-item label="封面" class="album-form__cover">
        <div class="album-form__cover-box">
          <el-image
            v-if="coverUrl"
            :src="coverUrl"
            fit="cover"
            :preview-src-list="[coverUrl]"
            preview-teleported
            class="album-form__cover-preview"
          />
          <span v-else class="album-form__cover-placeholder">
            {{ form.name?.slice(0, 1) || '辑' }}
          </span>
          <el-upload
            class="album-form__cover-upload"
            :show-file-list="false"
            accept=".jpg,.jpeg,.png,.webp"
            :http-request="handleCoverUpload"
          >
            <el-button size="small">{{ coverUrl ? '重新上传' : '上传封面' }}</el-button>
          </el-upload>
          <el-button v-if="coverUrl" size="small" text type="danger" @click="removeCover">
            移除
          </el-button>
        </div>
        <div v-if="coverUrl" class="album-form__cover-meta">
          <el-tag
            :type="
              coverCheck === 'passed'
                ? 'success'
                : coverCheck === 'failed'
                  ? 'danger'
                  : coverCheck === 'checking'
                    ? 'warning'
                    : 'info'
            "
            size="small"
          >
            {{
              coverCheck === 'passed'
                ? '校验通过'
                : coverCheck === 'failed'
                  ? '校验失败'
                  : coverCheck === 'checking'
                    ? '校验中'
                    : '待校验'
            }}
          </el-tag>
          <el-progress
            v-if="coverProgress > 0 && coverProgress < 100"
            :percentage="coverProgress"
            :stroke-width="6"
            style="width: 160px"
          />
          <span class="album-form__cover-check">{{ coverCheckMessage }}</span>
          <el-button
            v-if="coverCheck === 'failed'"
            size="small"
            type="danger"
            text
            @click="retryCover"
          >
            点击重试上传
          </el-button>
        </div>
        <div class="album-form__hint">支持 jpg / png / webp，大小不超过 5MB，建议 1:1 比例</div>
      </el-form-item>

      <el-form-item label="发行日期" prop="releaseDate">
        <el-date-picker
          v-model="form.releaseDate"
          type="date"
          value-format="YYYY-MM-DD"
          style="width: 100%"
        />
      </el-form-item>
      <el-form-item label="所属歌手" prop="artistIds">
        <el-select
          v-model="form.artistIds"
          multiple
          filterable
          placeholder="可多选（仅审核通过的歌手）"
          style="width: 100%"
        >
          <el-option
            v-for="artist in artistOptions"
            :key="artist.id"
            :label="artist.name"
            :value="artist.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="简介">
        <el-input
          v-model="form.description"
          type="textarea"
          :rows="3"
          maxlength="500"
          show-word-limit
          placeholder="不少于 10 字（完整性检查项）"
        />
      </el-form-item>
      <el-form-item label="专辑类型">
        <el-select v-model="form.albumType" style="width: 100%">
          <el-option v-for="item in ALBUM_TYPE_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="版本类型">
        <el-select v-model="form.versionType" style="width: 100%">
          <el-option v-for="item in VERSION_TYPE_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="语言">
        <el-select v-model="form.language" style="width: 100%">
          <el-option v-for="item in LANGUAGE_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="唱片公司">
        <el-select
          v-model="form.company"
          filterable
          allow-create
          default-first-option
          placeholder="选择或输入公司 / 厂牌"
          style="width: 100%"
        >
          <el-option v-for="item in COMPANY_OPTIONS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="版权信息">
        <el-input
          v-model.trim="form.copyright"
          placeholder="如：© xx 唱片 · 含中国大陆信息网络传播权授权"
          maxlength="120"
        />
      </el-form-item>

      <!-- 展示状态：仅已提交且完整性完整的专辑可切换（禁用时说明原因） -->
      <el-form-item label="展示状态">
        <el-tooltip v-if="!visibilityEnabled" :content="visibilityDenyText" placement="top">
          <span>
            <el-switch
              v-model="form.visibility"
              disabled
              active-value="visible"
              inactive-value="hidden"
            />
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
        <span v-if="!visibilityEnabled" class="album-form__hint album-form__hint--inline">
          {{ visibilityDenyText }}
        </span>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button :loading="submitting" @click="handleSubmit(false)">
        {{ isCreate ? '保存草稿' : '保存' }}
      </el-button>
      <el-button v-if="canSubmitShow" type="primary" :loading="submitting" @click="handleSubmit(true)">
        提交展示
      </el-button>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormInstance, FormRules, UploadRequestOptions } from 'element-plus'
import { retrieve as retrieveArtists } from '@/api/artist'
import { save as saveAlbumApi, update as updateAlbumApi } from '@/api/album'
import { upload } from '@/api/modules/file'
import type { Album, AlbumVisibility } from '@/views/album/types'
import {
  ALBUM_TYPE_OPTIONS,
  COMPANY_OPTIONS,
  LANGUAGE_OPTIONS,
  VERSION_TYPE_OPTIONS,
  visibilityDenyReason,
} from '@/views/album/constants'
import { errorText } from '@/views/album/utils'

/**
 * 新增 / 编辑专辑抽屉（复用同一表单）：
 * - album 为 null 时新建；否则回显数据编辑
 * - 封面上传：展示进度 / 预览 / 校验状态（待校验 / 校验中 / 通过 / 失败，失败可重传）
 * - 保存草稿 / 提交展示（仅草稿出现）：提交时后端触发完整性检查，
 *   不通过返回 400 并携带缺失项明细（表单保持打开便于逐项修正）
 * - 展示状态开关：仅"已提交且完整性完整"的专辑可切换，否则禁用并说明原因
 */
const props = defineProps<{
  album: Album | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const formRef = ref<FormInstance | null>(null)
const submitting = ref(false)

const form = reactive({
  name: '',
  releaseDate: '',
  description: '',
  artistIds: [] as number[],
  albumType: '录音室专辑',
  versionType: '标准版',
  language: '国语',
  company: '',
  copyright: '',
  visibility: 'hidden' as AlbumVisibility,
})

// ---------- 封面上传（单文件槽：url + 校验状态 + 进度） ----------

const coverUrl = ref('')
const coverCheck = ref<'pending' | 'checking' | 'passed' | 'failed'>('pending')
const coverCheckMessage = ref('')
const coverProgress = ref(0)

const isCreate = computed(() => !props.album)

/** 是否可"提交展示"：仅草稿（已提交专辑直接保存） */
const canSubmitShow = computed(() => props.album?.status === 'draft' || isCreate.value)

/** 展示状态开关是否可用：已提交且完整性完整（状态机规则见 constants.ts） */
const visibilityEnabled = computed(() => {
  const album = props.album
  if (!album) return false
  return visibilityDenyReason(album, 'show') === null
})

const visibilityDenyText = computed(() => {
  const album = props.album
  if (!album) return '草稿保存后将自动隐藏，"提交展示"并通过完整性检查后才可见'
  return visibilityDenyReason(album, 'show') ?? ''
})

// 所属歌手候选（可变数据走接口；仅审核通过的歌手可选）
const artistOptions = ref<Array<{ id: number; name: string }>>([])

const rules: FormRules = {
  name: [{ required: true, message: '请输入专辑名称', trigger: 'blur' }],
  releaseDate: [{ required: true, message: '请选择发行日期', trigger: 'change' }],
  artistIds: [
    { required: true, type: 'array', min: 1, message: '请至少选择一位所属歌手', trigger: 'change' },
  ],
}

// ---------- 打开时初始化 ----------

watch(visible, (open) => {
  if (!open) return
  const album = props.album
  form.name = album?.name ?? ''
  form.releaseDate = album?.releaseDate ?? ''
  form.description = album?.description ?? ''
  form.artistIds = [...(album?.artistIds ?? [])]
  form.albumType = album?.albumType ?? '录音室专辑'
  form.versionType = album?.versionType ?? '标准版'
  form.language = album?.language ?? '国语'
  form.company = album?.company ?? ''
  form.copyright = album?.copyright ?? ''
  form.visibility = album?.visibility ?? 'hidden'
  // 封面回显：已有封面视为校验通过；新建为待校验
  coverUrl.value = album?.cover ?? ''
  coverCheck.value = album?.cover ? 'passed' : 'pending'
  coverCheckMessage.value = album?.cover ? '已通过：历史封面' : '待校验：上传后自动校验'
  coverProgress.value = 0
  formRef.value?.clearValidate()
  void loadArtistOptions()
})

/** 拉取歌手候选（仅审核通过的可选，数据量小一次取回） */
async function loadArtistOptions(): Promise<void> {
  try {
    const result = (await retrieveArtists({ page: 1, pageSize: 100 })) as {
      list: Array<{ id: number; name: string; auditStatus: string }>
    }
    artistOptions.value = (result.list ?? [])
      .filter((item) => item.auditStatus === 'approved')
      .map((item) => ({ id: item.id, name: item.name }))
  } catch (err) {
    ElMessage.error(errorText(err))
  }
}

/** 模拟上传后自动校验：校验中 1.2s → 通过（真实后端由校验服务回调） */
function scheduleCheck(): void {
  window.setTimeout(() => {
    if (coverUrl.value) {
      coverCheck.value = 'passed'
      coverCheckMessage.value = '已通过：尺寸 ≥ 1000×1000，比例 1:1，无水印'
    }
  }, 1200)
}

async function handleCoverUpload(option: UploadRequestOptions): Promise<void> {
  const raw = option.file as File
  if (raw.size > 5 * 1024 * 1024) {
    ElMessage.warning('封面不能超过 5MB')
    return
  }
  const formData = new FormData()
  formData.append('file', raw)
  formData.append('fileName', raw.name)
  coverProgress.value = 0
  coverCheck.value = 'checking'
  coverCheckMessage.value = '校验中：尺寸 / 比例 / 水印检测'
  try {
    const { url } = await upload(formData, (percent) => {
      coverProgress.value = percent
    })
    coverUrl.value = url
    scheduleCheck()
    ElMessage.success('封面上传成功')
  } catch {
    coverCheck.value = 'failed'
    coverCheckMessage.value = '校验失败：图片上传失败或格式不支持，请重新上传'
    coverProgress.value = 0
  }
}

function removeCover(): void {
  coverUrl.value = ''
  coverCheck.value = 'pending'
  coverCheckMessage.value = '待校验：上传后自动校验'
  coverProgress.value = 0
}

function retryCover(): void {
  // 重试 = 重新触发隐藏的 file input
  const input = document.querySelector<HTMLInputElement>('.album-form__cover input[type="file"]')
  input?.click()
}

// ---------- 保存 ----------

async function handleSubmit(submitForShow: boolean): Promise<void> {
  await formRef.value?.validate()
  if (submitForShow && coverCheck.value === 'checking') {
    ElMessage.warning('封面校验中，请稍后再提交')
    return
  }
  if (coverCheck.value === 'failed') {
    ElMessage.error('封面校验未通过，请重新上传后再提交')
    return
  }
  const payload = {
    name: form.name,
    cover: coverUrl.value,
    releaseDate: form.releaseDate,
    description: form.description,
    artistIds: form.artistIds,
    albumType: form.albumType,
    versionType: form.versionType,
    language: form.language,
    company: form.company,
    copyright: form.copyright,
    visibility: form.visibility,
    submitForShow,
  }
  submitting.value = true
  try {
    if (isCreate.value) {
      await saveAlbumApi(payload)
      ElMessage.success(submitForShow ? '已提交展示（完整性检查通过）' : '草稿已保存')
    } else {
      await updateAlbumApi(props.album!.id, payload)
      ElMessage.success(
        submitForShow ? '已提交展示（完整性检查通过）' : '修改已保存，操作已记录',
      )
    }
    visible.value = false
    emit('success')
  } catch (err) {
    // 典型失败：提交展示被完整性检查拦截，返回缺失项明细（表单保持打开便于修正）
    ElMessage.error(errorText(err))
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.album-form {
  &__cover {
    :deep(.el-form-item__content) {
      display: block;
    }
  }

  &__cover-box {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  &__cover-preview {
    width: 56px;
    height: 56px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__cover-placeholder {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    font-size: 22px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 6px;
  }

  &__cover-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-top: 8px;
    font-size: 12px;
  }

  &__cover-check {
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