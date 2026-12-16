import { HyRequest } from '@/api/business/http'
import type { ChunkUploadApi } from '@/utils/chunk-uploader'

/**
 * 普通上传（头像、图片等小文件）
 * 后端接收 multipart/form-data，字段名 file，返回文件的访问地址
 *
 * @param dataArr   FormData，包含 file 字段
 * @param onUploadProgress 上传进度回调（百分比 0 ~ 100）
 * @param signal    取消上传的信号
 */
export function upload(
  dataArr: any,
  onUploadProgress?: (percent: number) => void,
  signal?: AbortSignal,
) {
  return HyRequest.requestP<{ url: string }>({
    url: 'file/upload',
    data: dataArr,
    // 错误由调用方处理，避免与组件内的提示重复
    silent: true,
    signal,
    onUploadProgress,
  })
}

/**
 * 分片上传接口（供 ChunkUploader 使用）
 */
export function createChunkApi(): ChunkUploadApi {
  return {
    // 查询已上传的分片；服务端已有相同文件时返回 url
    check: ({ hash, fileName, total }) =>
      HyRequest.requestP({
        url: 'file/upload/chunk/status',
        method: 'GET',
        data: { hash, fileName, total },
        silent: true,
      }),
    uploadChunk: ({ hash, index, total, fileName, chunk }, { signal, onUploadProgress }) => {
      const formData = new FormData()
      formData.append('file', chunk)
      formData.append('hash', hash)
      formData.append('index', String(index))
      formData.append('total', String(total))
      formData.append('fileName', fileName)
      return HyRequest.requestP({
        url: 'file/upload/chunk',
        data: formData,
        signal,
        silent: true,
        onUploadProgress,
      })
    },
    merge: (data) =>
      HyRequest.requestP({
        url: 'file/upload/merge',
        data,
        // 合并大文件耗时较长，放宽超时
        timeout: 120_000,
        silent: true,
      }),
  }
}
