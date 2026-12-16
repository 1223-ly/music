<template>
  <div class="app-container">
    <el-card class="page-card" header="音频大文件分片上传（MinIO）">
      <el-alert
        class="mb-16"
        type="info"
        :closable="false"
        title="上传流程：计算文件指纹 → 查询已传分片（相同文件直接秒传）→ 并发上传分片（失败自动重试）→ 服务端合并后返回文件地址"
        description="支持暂停 / 继续 / 取消；暂停或失败后重新上传同一文件时，已完成分片会被跳过（断点续传）。分片大小默认 5MB，上传进度由各分片实时汇总。"
      />
      <ChunkUpload :chunk-size-mb="5" :concurrency="3" />
    </el-card>
  </div>
</template>
<script setup lang="ts">
import ChunkUpload from '@/components/ChunkUpload/index.vue'

defineOptions({ name: 'UploadExample' })
</script>