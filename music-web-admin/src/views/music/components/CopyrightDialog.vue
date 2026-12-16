<template>
  <DialogForm
    v-model="visible"
    :title="`版权信息：${props.song?.name ?? ''}`"
    :form="form"
    :rules="rules"
    :loading="submitting"
    width="560px"
    label-width="90px"
    confirm-text="保存"
    @submit="handleSubmit"
  >
    <div v-loading="loading">
      <el-form-item label="版权来源" prop="source">
        <el-select v-model="form.source" style="width: 100%">
          <el-option label="原创" value="原创" />
          <el-option label="授权引进" value="授权引进" />
          <el-option label="代理发行" value="代理发行" />
        </el-select>
      </el-form-item>
      <el-form-item label="授权方" prop="licensor">
        <el-input v-model.trim="form.licensor" placeholder="如：星海版权代理" />
      </el-form-item>
      <el-form-item label="授权范围" prop="scope">
        <el-input v-model.trim="form.scope" />
      </el-form-item>
      <el-form-item label="授权期限">
        <el-date-picker
          v-model="form.startDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="开始"
          style="width: 48%"
        />
        <el-date-picker
          v-model="form.endDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="结束（空为长期）"
          style="width: 48%; margin-left: 4%"
        />
      </el-form-item>
      <el-form-item label="下架要求">
        <el-switch v-model="form.takedownRequired" active-text="授权到期需下架" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" />
      </el-form-item>
    </div>
  </DialogForm>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { copyrightInfo, updateCopyright } from '@/api/music'
import type { Song } from '@/views/music/types'

/**
 * 版权信息弹窗：来源 / 授权方 / 授权范围 / 起止时间 / 下架要求 / 备注。
 * 变更为敏感操作：二次确认，后端记录操作日志与审计。
 */
const props = defineProps<{
  song: Song | null
}>()

const emit = defineEmits<{
  success: []
}>()

const visible = defineModel<boolean>({ required: true })

const formRef = ref<FormInstance | null>(null)
const loading = ref(false)
const submitting = ref(false)

const form = reactive({
  source: '原创',
  licensor: '',
  scope: '中国大陆信息网络传播权',
  startDate: '',
  endDate: '',
  takedownRequired: false,
  remark: '',
})

const rules: FormRules = {
  source: [{ required: true, message: '请选择版权来源', trigger: 'change' }],
  licensor: [{ required: true, message: '请输入授权方', trigger: 'blur' }],
  scope: [{ required: true, message: '请输入授权范围', trigger: 'blur' }],
}

watch(visible, (open) => {
  if (!open || !props.song) return
  loading.value = true
  copyrightInfo(props.song.id)
    .then((info) => {
      Object.assign(form, {
        source: info?.source ?? '原创',
        licensor: info?.licensor ?? '',
        scope: info?.scope ?? '中国大陆信息网络传播权',
        startDate: info?.startDate ?? '',
        endDate: info?.endDate ?? '',
        takedownRequired: info?.takedownRequired ?? false,
        remark: info?.remark ?? '',
      })
    })
    .finally(() => {
      loading.value = false
    })
})

async function handleSubmit(): Promise<void> {
  if (!props.song) return
  await formRef.value?.validate()
  await ElMessageBox.confirm(
    `确定更新歌曲「${props.song.name}」的版权信息吗？变更将记录操作日志。`,
    '版权变更确认',
    { type: 'warning', confirmButtonText: '确定变更', cancelButtonText: '取消' },
  )
  submitting.value = true
  try {
    await updateCopyright(props.song.id, { ...form })
    ElMessage.success('版权信息已更新，操作已记录')
    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}
</script>