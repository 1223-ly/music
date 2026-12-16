<template>
  <el-drawer
    v-model="visible"
    :title="isCreate ? '上传歌曲' : `编辑歌曲：${props.song?.name ?? ''}`"
    size="640px"
    :close-on-click-modal="false"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px" @submit.prevent>
      <el-form-item label="歌曲名称" prop="name">
        <el-input v-model.trim="form.name" placeholder="歌曲名称" maxlength="60" />
      </el-form-item>
      <el-form-item label="歌手" prop="artistIds">
        <el-select v-model="form.artistIds" multiple placeholder="可多选" style="width: 100%">
          <el-option
            v-for="artist in MUSIC_ARTISTS"
            :key="artist.id"
            :label="artist.name"
            :value="artist.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="专辑">
        <el-input v-model.trim="form.albumName" placeholder="所属专辑" maxlength="60" />
      </el-form-item>
      <el-form-item label="时长（秒）">
        <el-input-number v-model="form.durationSec" :min="0" :max="3600" />
      </el-form-item>
      <el-form-item label="分类" prop="category">
        <el-select v-model="form.category" placeholder="请选择分类" style="width: 100%">
          <el-option v-for="item in MUSIC_CATEGORIES" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="标签">
        <el-select
          v-model="form.tags"
          multiple
          placeholder="可多选，支持自定义"
          allow-create
          filterable
          style="width: 100%"
        >
          <el-option v-for="item in MUSIC_TAGS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="语言" prop="language">
        <el-select v-model="form.language" style="width: 100%">
          <el-option v-for="item in MUSIC_LANGUAGES" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="发行日期">
        <el-date-picker
          v-model="form.releaseDate"
          type="date"
          value-format="YYYY-MM-DD"
          style="width: 100%"
        />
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

      <!-- 资源文件：上传进度 + 校验状态 + 失败重试 -->
      <el-form-item label="资源文件" required>
        <div class="song-upload__files">
          <div
            v-for="type in ['audio', 'cover', 'lyrics'] as SongFileType[]"
            :key="type"
            class="song-upload__file"
            :data-type="type"
          >
            <div class="song-upload__file-row">
              <span class="song-upload__file-label">
                {{ FILE_TYPE_LABELS[type] }}
                <el-tag v-if="type === 'audio'" size="small" type="danger" effect="plain"
                  >必填</el-tag
                >
              </span>
              <el-upload
                class="song-upload__file-input"
                :show-file-list="false"
                :accept="
                  type === 'audio'
                    ? '.mp3,.flac,.wav'
                    : type === 'cover'
                      ? '.jpg,.jpeg,.png'
                      : '.lrc,.txt'
                "
                :http-request="(option) => handleUpload(option, type)"
              >
                <el-button size="small">
                  {{ fileSlots[type] ? '重新上传' : '选择文件' }}
                </el-button>
              </el-upload>
            </div>
            <template v-if="fileSlots[type]">
              <div class="song-upload__file-info">
                <span
                  >{{ fileSlots[type]!.name }}（{{
                    (fileSlots[type]!.sizeBytes / 1024 / 1024).toFixed(2)
                  }}
                  MB）</span
                >
                <el-tag
                  :type="FILE_CHECK_META[fileSlots[type]!.checkStatus]?.tagType ?? 'info'"
                  size="small"
                >
                  {{
                    FILE_CHECK_META[fileSlots[type]!.checkStatus]?.label ??
                    fileSlots[type]!.checkStatus
                  }}
                </el-tag>
              </div>
              <el-progress
                v-if="progressMap[type] > 0 && progressMap[type] < 100"
                :percentage="progressMap[type]"
                :stroke-width="6"
              />
              <div class="song-upload__check">{{ fileSlots[type]!.checkMessage }}</div>
              <el-button
                v-if="fileSlots[type]!.checkStatus === 'failed'"
                size="small"
                type="danger"
                text
                @click="retryUpload(type)"
              >
                校验失败，点击重试上传
              </el-button>
            </template>
          </div>
        </div>
      </el-form-item>

      <!-- 版权信息 -->
      <el-divider content-position="left">版权信息</el-divider>
      <el-form-item label="版权来源">
        <el-select v-model="form.copyright.source" style="width: 100%">
          <el-option label="原创" value="原创" />
          <el-option label="授权引进" value="授权引进" />
          <el-option label="代理发行" value="代理发行" />
        </el-select>
      </el-form-item>
      <el-form-item label="授权方">
        <el-input v-model.trim="form.copyright.licensor" placeholder="如：星海版权代理" />
      </el-form-item>
      <el-form-item label="授权范围">
        <el-input v-model.trim="form.copyright.scope" />
      </el-form-item>
      <el-form-item label="授权期限">
        <el-date-picker
          v-model="form.copyright.startDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="开始"
          style="width: 48%"
        />
        <el-date-picker
          v-model="form.copyright.endDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="结束（空为长期）"
          style="width: 48%; margin-left: 4%"
        />
      </el-form-item>
      <el-form-item label="下架要求">
        <el-switch v-model="form.copyright.takedownRequired" active-text="授权到期需下架" />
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
import { save as saveSongApi, update as updateSongApi } from '@/api/music'
import { upload } from '@/api/modules/file'
import type { Song, SongFile, SongFileType } from '@/views/music/types'
import { FILE_CHECK_META, FILE_TYPE_LABELS } from '@/views/music/constants'
import { MUSIC_ARTISTS, MUSIC_CATEGORIES, MUSIC_LANGUAGES, MUSIC_TAGS } from '@/views/music/mock'

/**
 * 上传 / 编辑歌曲抽屉（复用同一表单）：
 * - song 为 null 时新建；否则回显数据编辑
 * - 资源文件上传：展示进度与校验状态（待校验/校验中/通过/失败），失败可重传
 * - 编辑模式下敏感字段（名称/歌手/版权）变更需二次确认
 * - 保存草稿 / 提交审核（仅新建、草稿、驳回状态出现）
 */
const props = defineProps<{
  song: Song | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const formRef = ref<FormInstance | null>(null)
const submitting = ref(false)

const form = reactive({
  name: '',
  artistIds: [] as number[],
  albumName: '',
  durationSec: 0,
  category: '',
  tags: [] as string[],
  language: '国语',
  releaseDate: '',
  description: '',
  copyright: {
    source: '原创',
    licensor: '',
    scope: '中国大陆信息网络传播权',
    startDate: '',
    endDate: '',
    takedownRequired: false,
    remark: '',
  },
})

/** 每种资源一个文件槽：null 表示未上传 */
const fileSlots = reactive<Record<SongFileType, SongFile | null>>({
  audio: null,
  cover: null,
  lyrics: null,
})

/** 上传进度（0 ~ 100），按文件类型记录 */
const progressMap = reactive<Record<SongFileType, number>>({ audio: 0, cover: 0, lyrics: 0 })

/** 是否新建（song 为空） */
const isCreate = computed(() => !props.song)

/** 是否可"提交审核"：新建、草稿、驳回 */
const canSubmitReview = computed(
  () => isCreate.value || props.song?.status === 'draft' || props.song?.status === 'rejected',
)

const rules: FormRules = {
  name: [{ required: true, message: '请输入歌曲名称', trigger: 'blur' }],
  artistIds: [
    { required: true, type: 'array', min: 1, message: '请至少选择一位歌手', trigger: 'change' },
  ],
  category: [{ required: true, message: '请选择分类', trigger: 'change' }],
  language: [{ required: true, message: '请选择语言', trigger: 'change' }],
}

// ---------- 打开时初始化 ----------

watch(visible, (open) => {
  if (!open) return
  const song = props.song
  form.name = song?.name ?? ''
  form.artistIds = [...(song?.artistIds ?? [])]
  form.albumName = song?.albumName ?? ''
  form.durationSec = song?.durationSec ?? 0
  form.category = song?.category ?? ''
  form.tags = [...(song?.tags ?? [])]
  form.language = song?.language ?? '国语'
  form.releaseDate = song?.releaseDate ?? ''
  form.description = song?.description ?? ''
  Object.assign(form.copyright, {
    source: song?.copyright?.source ?? '原创',
    licensor: song?.copyright?.licensor ?? '',
    scope: song?.copyright?.scope ?? '中国大陆信息网络传播权',
    startDate: song?.copyright?.startDate ?? '',
    endDate: song?.copyright?.endDate ?? '',
    takedownRequired: song?.copyright?.takedownRequired ?? false,
    remark: song?.copyright?.remark ?? '',
  })
  // 文件槽回显（编辑时）。注意：不能用 "([" 开头，会被解析为对上一条语句的调用
  const fileTypes: SongFileType[] = ['audio', 'cover', 'lyrics']
  fileTypes.forEach((type) => {
    fileSlots[type] = song?.files.find((file) => file.type === type) ?? null
    progressMap[type] = 0
  })
})

// ---------- 资源上传（复用文件上传接口；校验状态由 mock 延迟置为通过） ----------

/** 模拟上传后自动校验：校验中 1.2s → 通过（真实后端由校验服务回调） */
function scheduleCheck(file: SongFile): void {
  window.setTimeout(() => {
    if (fileSlots[file.type] === file) {
      file.checkStatus = 'passed'
      file.checkMessage =
        file.type === 'audio'
          ? '已通过：格式、比特率、响度均符合标准'
          : file.type === 'cover'
            ? '已通过：满足封面规范'
            : '已通过：时间轴与音频对齐'
    }
  }, 1200)
}

async function handleUpload(option: UploadRequestOptions, type: SongFileType): Promise<void> {
  const raw = option.file as File
  const formData = new FormData()
  formData.append('file', raw)
  formData.append('fileName', raw.name)
  progressMap[type] = 0
  try {
    const { url } = await upload(formData, (percent) => {
      progressMap[type] = percent
    })
    const file: SongFile = {
      type,
      name: raw.name,
      url,
      format: raw.name.split('.').pop() ?? 'bin',
      sizeBytes: raw.size,
      durationSec: type === 'audio' ? form.durationSec || undefined : undefined,
      checkStatus: 'checking',
      checkMessage: '校验中：格式 / 比特率检测',
    }
    fileSlots[type] = file
    scheduleCheck(file)
    ElMessage.success(`${FILE_TYPE_LABELS[type]}上传成功`)
  } catch {
    // 上传失败保留失败状态便于重试（progress 归零）
    progressMap[type] = 0
  }
}

function retryUpload(type: SongFileType): void {
  // 重试 = 重新触发对应隐藏的 input
  const input = document.querySelector<HTMLInputElement>(
    `.song-upload__file[data-type="${type}"] input[type="file"]`,
  )
  input?.click()
}

// ---------- 保存 ----------

/** 敏感字段对比：编辑模式下变更需二次确认 */
function sensitiveChanged(): boolean {
  const song = props.song
  if (!song) return false
  return (
    form.name !== song.name ||
    form.artistIds.join(',') !== song.artistIds.join(',') ||
    form.copyright.licensor !== (song.copyright?.licensor ?? '') ||
    form.copyright.scope !== (song.copyright?.scope ?? '')
  )
}

async function handleSubmit(submitForReview: boolean): Promise<void> {
  await formRef.value?.validate()
  if (!fileSlots.audio) {
    ElMessage.warning('请上传音频文件')
    return
  }
  if (fileSlots.audio.checkStatus === 'failed') {
    ElMessage.error('音频校验未通过，请重新上传后再提交')
    return
  }
  if (submitForReview && isCreate.value && fileSlots.audio.checkStatus !== 'passed') {
    // 提交审核前自动完成校验（真实后端为提交触发校验服务）
    if (fileSlots.audio.checkStatus === 'checking') {
      ElMessage.warning('音频校验中，请稍后再提交')
      return
    }
  }
  if (!isCreate.value && sensitiveChanged()) {
    await ElMessageBox.confirm(
      '检测到歌曲名称 / 歌手 / 版权信息等敏感字段被修改，变更将记入操作记录。确定保存吗？',
      '敏感变更确认',
      { type: 'warning', confirmButtonText: '确定保存', cancelButtonText: '取消' },
    )
  }
  const payload = {
    name: form.name,
    artistIds: form.artistIds,
    albumName: form.albumName,
    durationSec: form.durationSec || fileSlots.audio.durationSec || 0,
    category: form.category,
    tags: form.tags,
    language: form.language,
    releaseDate: form.releaseDate,
    description: form.description,
    copyright: { ...form.copyright },
    files: (['audio', 'cover', 'lyrics'] as SongFileType[])
      .map((type) => fileSlots[type])
      .filter((file): file is SongFile => !!file),
    submitForReview,
  }
  submitting.value = true
  try {
    if (isCreate.value) {
      await saveSongApi(payload)
      ElMessage.success(submitForReview ? '已保存并提交审核' : '草稿已保存')
    } else {
      await updateSongApi(props.song!.id, payload)
      ElMessage.success('修改已保存，操作已记录')
    }
    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped lang="scss">
.song-upload {
  &__files {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
  }

  &__file {
    padding: 8px 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__file-row {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }

  &__file-label {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__file-info {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 6px;
    font-size: 12px;
  }

  &__check {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}
</style>