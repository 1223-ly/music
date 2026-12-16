import { beforeEach, describe, expect, it } from 'vitest'
import { ChunkUploader, UploadCancelledError, type ChunkUploadApi } from '../chunk-uploader'

/** 构造测试文件（内容无意义，只需要确定的大小） */
function makeFile(size: number): File {
  return new File([new ArrayBuffer(size)], 'test.bin')
}

/** 可编程的模拟上传接口 */
function makeApi(options?: {
  /** 已上传的分片（模拟断点续传） */
  uploaded?: number[]
  /** 已存在的文件地址（模拟秒传） */
  existUrl?: string
  /** 前几次分片上传失败 */
  failFirst?: number
}) {
  const calls = { check: 0, uploadChunk: 0, merge: 0 }
  const api: ChunkUploadApi = {
    async check() {
      calls.check++
      return { uploaded: options?.uploaded ?? [], url: options?.existUrl }
    },
    async uploadChunk(_params, { onUploadProgress }) {
      calls.uploadChunk++
      if (options?.failFirst && calls.uploadChunk <= options.failFirst) {
        throw new Error('模拟网络错误')
      }
      onUploadProgress(100)
      return null
    },
    async merge() {
      calls.merge++
      return { url: 'http://mock/files/test.bin' }
    },
  }
  return { api, calls }
}

beforeEach(() => {
  // 避免用例间共享 localStorage 等状态
  localStorage.clear()
})

describe('ChunkUploader', () => {
  it('空文件直接抛错', () => {
    expect(
      () => new ChunkUploader({ file: new File([], 'empty.bin'), api: makeApi().api }),
    ).toThrow('不能上传空文件')
  })

  it('完整上传流程：分片全部上传后合并', async () => {
    const { api, calls } = makeApi()
    const uploader = new ChunkUploader({ file: makeFile(12), api, chunkSize: 5 })
    const url = await uploader.start()
    expect(url).toBe('http://mock/files/test.bin')
    expect(calls.check).toBe(1)
    expect(calls.uploadChunk).toBe(3) // 12B / 5B = 3 片
    expect(calls.merge).toBe(1)
    expect(uploader.getProgress().status).toBe('success')
    expect(uploader.getProgress().percent).toBe(100)
  })

  it('秒传：服务端已有相同指纹时直接返回地址', async () => {
    const { api, calls } = makeApi({ existUrl: 'http://mock/files/exist.bin' })
    const uploader = new ChunkUploader({ file: makeFile(12), api, chunkSize: 5 })
    const url = await uploader.start()
    expect(url).toBe('http://mock/files/exist.bin')
    expect(calls.uploadChunk).toBe(0)
    expect(calls.merge).toBe(0)
    expect(uploader.getProgress().percent).toBe(100)
  })

  it('断点续传：已上传分片被跳过', async () => {
    const { api, calls } = makeApi({ uploaded: [0] })
    const uploader = new ChunkUploader({ file: makeFile(12), api, chunkSize: 5 })
    await uploader.start()
    expect(calls.uploadChunk).toBe(2) // 3 片中第 1 片已完成
  })

  it('分片失败自动重试后成功', async () => {
    const { api, calls } = makeApi({ failFirst: 1 })
    const uploader = new ChunkUploader({ file: makeFile(12), api, chunkSize: 5, retryDelay: 1 })
    const url = await uploader.start()
    expect(url).toBe('http://mock/files/test.bin')
    expect(calls.uploadChunk).toBe(4) // 1 次失败 + 3 次成功
    expect(uploader.getProgress().status).toBe('success')
  })

  it('超过最大重试次数后进入 error 状态', async () => {
    const { api } = makeApi({ failFirst: 99 })
    const uploader = new ChunkUploader({
      file: makeFile(12),
      api,
      chunkSize: 5,
      maxRetries: 1,
      retryDelay: 1,
    })
    await expect(uploader.start()).rejects.toThrow('模拟网络错误')
    expect(uploader.getProgress().status).toBe('error')
  })

  it('取消后 reject UploadCancelledError', async () => {
    const { api } = makeApi()
    const uploader = new ChunkUploader({
      file: makeFile(1024 * 1024),
      api,
      chunkSize: 256 * 1024,
      retryDelay: 1,
    })
    const promise = uploader.start()
    uploader.cancel()
    await expect(promise).rejects.toBeInstanceOf(UploadCancelledError)
    expect(uploader.getProgress().status).toBe('cancelled')
  })
})
