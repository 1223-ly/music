import { calcFileHash, createChunks, DEFAULT_CHUNK_SIZE, type FileChunk } from './chunk'

export type UploadStatus =
  | 'pending'
  | 'hashing'
  | 'checking'
  | 'uploading'
  | 'paused'
  | 'merging'
  | 'success'
  | 'error'
  | 'cancelled'

export interface UploadProgress {
  status: UploadStatus
  /** 0 ~ 100 */
  percent: number
  /** 文件指纹（计算完成后才有值） */
  hash: string
  uploadedChunks: number
  totalChunks: number
}

/** 分片上传依赖的接口，由 src/api/modules/file.ts 实现；测试时可注入模拟实现 */
export interface ChunkUploadApi {
  /** 查询已上传的分片；文件已存在时直接返回 url（秒传） */
  check: (params: {
    hash: string
    fileName: string
    total: number
  }) => Promise<{ uploaded: number[]; url?: string }>
  /** 上传单个分片 */
  uploadChunk: (
    params: { hash: string; index: number; total: number; fileName: string; chunk: Blob },
    config: { signal: AbortSignal; onUploadProgress: (percent: number) => void },
  ) => Promise<unknown>
  /** 通知后端合并分片 */
  merge: (params: {
    hash: string
    fileName: string
    total: number
    size: number
  }) => Promise<{ url: string }>
}

export interface ChunkUploaderOptions {
  file: File
  api: ChunkUploadApi
  /** 分片大小（字节） */
  chunkSize?: number
  /** 并发上传数 */
  concurrency?: number
  /** 单个分片的最大重试次数 */
  maxRetries?: number
  /** 首次重试等待时间（毫秒），之后指数递增 */
  retryDelay?: number
  onProgress?: (progress: UploadProgress) => void
}

export class UploadCancelledError extends Error {
  constructor() {
    super('上传已取消')
    this.name = 'UploadCancelledError'
  }
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * 大文件分片上传器
 *
 * 流程：计算文件指纹 -> 查询已上传分片（秒传/断点续传）-> 并发上传分片（失败自动重试）-> 合并
 * 与 UI 解耦，ChunkUpload 组件只是它的一个使用方。
 */
export class ChunkUploader {
  readonly file: File
  private readonly api: ChunkUploadApi
  private readonly chunkSize: number
  private readonly concurrency: number
  private readonly maxRetries: number
  private readonly retryDelay: number
  private readonly onProgress?: (progress: UploadProgress) => void

  private chunks: FileChunk[] = []
  private pending: number[] = []
  private readonly done = new Set<number>()
  /** 上传中分片的进度 0 ~ 1 */
  private readonly partial = new Map<number, number>()
  private readonly controllers = new Set<AbortController>()

  private status: UploadStatus = 'pending'
  private hash = ''
  private paused = false
  private cancelled = false

  private result: Promise<string> | null = null
  private resolveResult: ((url: string) => void) | null = null
  private rejectResult: ((error: unknown) => void) | null = null

  constructor(options: ChunkUploaderOptions) {
    if (options.file.size <= 0) {
      throw new Error('不能上传空文件')
    }
    this.file = options.file
    this.api = options.api
    this.chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE
    this.concurrency = Math.max(1, options.concurrency ?? 3)
    this.maxRetries = Math.max(0, options.maxRetries ?? 3)
    this.retryDelay = options.retryDelay ?? 1000
    this.onProgress = options.onProgress
    this.chunks = createChunks(options.file, this.chunkSize)
  }

  getProgress(): UploadProgress {
    return {
      status: this.status,
      percent: this.calcPercent(),
      hash: this.hash,
      uploadedChunks: this.done.size,
      totalChunks: this.chunks.length,
    }
  }

  /** 开始上传，返回文件访问地址。多次调用返回同一个 Promise */
  start(): Promise<string> {
    if (!this.result) {
      this.result = this.createResult()
      void this.run()
    }
    return this.result
  }

  /** 暂停：中断进行中的分片，已完成的分片保留 */
  pause(): void {
    if (this.status !== 'uploading') return
    this.paused = true
    this.abortAll()
    this.setStatus('paused')
  }

  /** 继续上传 */
  resume(): void {
    if (!this.paused) return
    this.paused = false
    this.result = this.createResult()
    void this.run()
  }

  /** 出错后重试：保留文件指纹与已完成的分片 */
  retry(): Promise<string> {
    if (this.status !== 'error') {
      return this.result ?? Promise.reject(new Error('上传尚未开始'))
    }
    this.result = this.createResult()
    void this.run()
    return this.result
  }

  /** 取消上传 */
  cancel(): void {
    if (this.status === 'success' || this.status === 'cancelled') return
    this.cancelled = true
    this.paused = false
    this.abortAll()
    this.setStatus('cancelled')
    this.rejectResult?.(new UploadCancelledError())
  }

  private createResult(): Promise<string> {
    const promise = new Promise<string>((resolve, reject) => {
      this.resolveResult = resolve
      this.rejectResult = reject
    })
    // 调用方不一定 await（例如由按钮触发继续/重试），默认兜底处理拒绝，状态变化统一通过 onProgress 通知
    promise.catch(() => undefined)
    return promise
  }

  private async run(): Promise<void> {
    try {
      if (!this.hash) {
        this.setStatus('hashing')
        this.hash = await calcFileHash(this.file, this.chunkSize, (percent) => {
          this.emitProgress(percent)
        })
        if (this.cancelled) return

        this.setStatus('checking')
        const { uploaded, url } = await this.api.check({
          hash: this.hash,
          fileName: this.file.name,
          total: this.chunks.length,
        })
        if (this.cancelled) return
        uploaded.forEach((index) => this.done.add(index))
        this.pending = this.chunks
          .map((chunk) => chunk.index)
          .filter((index) => !this.done.has(index))

        // 服务端已有相同文件：秒传
        if (url) {
          this.chunks.forEach((chunk) => this.done.add(chunk.index))
          this.pending = []
          this.setStatus('success')
          this.resolveResult?.(url)
          return
        }
      }

      this.setStatus('uploading')
      await this.uploadQueue()
      if (this.paused || this.cancelled) return

      this.setStatus('merging')
      const { url } = await this.api.merge({
        hash: this.hash,
        fileName: this.file.name,
        total: this.chunks.length,
        size: this.file.size,
      })
      this.setStatus('success')
      this.resolveResult?.(url)
    } catch (error) {
      this.abortAll()
      if (this.cancelled) return
      this.setStatus('error')
      this.rejectResult?.(error)
    }
  }

  private async uploadQueue(): Promise<void> {
    const workerCount = Math.min(this.concurrency, this.pending.length)
    await Promise.all(Array.from({ length: workerCount }, () => this.uploadWorker()))
  }

  /** 从队列中依次取分片上传，暂停/取消/出错时退出 */
  private async uploadWorker(): Promise<void> {
    while (!this.paused && !this.cancelled && this.status === 'uploading') {
      const index = this.pending.shift()
      if (index === undefined) return
      await this.uploadChunkWithRetry(index)
    }
  }

  private async uploadChunkWithRetry(index: number): Promise<void> {
    const chunk = this.chunks[index]
    if (!chunk) return

    for (let attempt = 0; ; attempt++) {
      // 等待重试期间可能已被暂停/取消
      if (this.paused) {
        this.pending.unshift(index)
        return
      }
      if (this.cancelled || this.status !== 'uploading') return

      const controller = new AbortController()
      this.controllers.add(controller)
      this.partial.set(index, 0)
      try {
        await this.api.uploadChunk(
          {
            hash: this.hash,
            index,
            total: this.chunks.length,
            fileName: this.file.name,
            chunk: chunk.blob,
          },
          {
            signal: controller.signal,
            onUploadProgress: (percent) => {
              this.partial.set(index, Math.min(1, Math.max(0, percent / 100)))
              this.emitProgress()
            },
          },
        )
        this.done.add(index)
        return
      } catch (error) {
        // 暂停导致的中断不算失败，把分片放回队首等待续传
        if (this.paused) {
          this.pending.unshift(index)
          return
        }
        if (this.cancelled || this.status !== 'uploading') return
        if (attempt >= this.maxRetries) throw error
        await delay(this.retryDelay * 2 ** attempt)
      } finally {
        // 先清掉本片的"部分进度"再回调，避免与已完成数量重复计算
        this.partial.delete(index)
        this.controllers.delete(controller)
        this.emitProgress()
      }
    }
  }

  private abortAll(): void {
    this.controllers.forEach((controller) => controller.abort())
    this.controllers.clear()
    this.partial.clear()
  }

  private calcPercent(): number {
    if (this.status === 'success') return 100
    if (this.status === 'hashing') return this.lastHashPercent
    if (this.status === 'checking' || this.status === 'pending') return 0
    const total = this.chunks.length || 1
    const finished =
      this.done.size + [...this.partial.values()].reduce((sum, value) => sum + value, 0)
    // 合并完成前最多显示 99%，避免"100% 但未完成"的误解
    return Math.min(99, Math.round((finished / total) * 100))
  }

  private lastHashPercent = 0

  private emitProgress(percent?: number): void {
    if (percent !== undefined) this.lastHashPercent = percent
    this.onProgress?.(this.getProgress())
  }

  private setStatus(status: UploadStatus): void {
    this.status = status
    this.emitProgress()
  }
}
