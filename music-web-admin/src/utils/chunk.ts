import SparkMD5 from 'spark-md5'
import type { HashResponse } from './hash.worker'

/** 默认分片大小：5MB */
export const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024

export interface FileChunk {
  /** 分片序号，从 0 开始 */
  index: number
  blob: Blob
  start: number
  end: number
  size: number
}

/** 按固定大小切分文件 */
export function createChunks(file: File, chunkSize = DEFAULT_CHUNK_SIZE): FileChunk[] {
  const chunks: FileChunk[] = []
  const total = Math.ceil(file.size / chunkSize)
  for (let index = 0; index < total; index++) {
    const start = index * chunkSize
    const end = Math.min(start + chunkSize, file.size)
    chunks.push({ index, blob: file.slice(start, end), start, end, size: end - start })
  }
  return chunks
}

/** 不依赖 Worker 的降级实现：在主线程分片计算，每片之间让出事件循环 */
async function calcFileHashOnMain(
  file: File,
  chunkSize: number,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const chunks = createChunks(file, chunkSize)
  const spark = new SparkMD5.ArrayBuffer()
  for (const chunk of chunks) {
    spark.append(await chunk.blob.arrayBuffer())
    onProgress?.(Math.round(((chunk.index + 1) / chunks.length) * 100))
    // 让出主线程，避免长时间占用导致页面卡顿
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
  return spark.end()
}

/**
 * 计算文件 MD5 指纹（用于秒传与断点续传）
 * 优先在 Web Worker 中计算；环境不支持 Worker 时降级到主线程
 */
export function calcFileHash(
  file: File,
  chunkSize = DEFAULT_CHUNK_SIZE,
  onProgress?: (percent: number) => void,
): Promise<string> {
  if (typeof Worker === 'undefined') {
    return calcFileHashOnMain(file, chunkSize, onProgress)
  }

  return new Promise<string>((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./hash.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      resolve(calcFileHashOnMain(file, chunkSize, onProgress))
      return
    }

    const chunks = createChunks(file, chunkSize)
    worker.onerror = (event) => {
      worker.terminate()
      reject(new Error(event.message || '文件指纹计算失败'))
    }
    worker.onmessage = (event: MessageEvent<HashResponse>) => {
      const message = event.data
      if (message.type === 'error') {
        worker.terminate()
        reject(new Error(message.message))
        return
      }
      if (message.type === 'done') {
        worker.terminate()
        resolve(message.hash)
        return
      }
      onProgress?.(message.percent)
      // 收到上一片的进度后再发送下一片，控制同时驻留内存的分片数量
      void sendNext()
    }

    let cursor = 0
    const sendNext = async () => {
      const chunk = chunks[cursor]
      if (!chunk) {
        worker.postMessage({ type: 'end' })
        return
      }
      cursor++
      try {
        const buffer = await chunk.blob.arrayBuffer()
        worker.postMessage({ type: 'append', buffer, index: chunk.index, total: chunks.length }, [
          buffer,
        ])
      } catch (error) {
        worker.terminate()
        reject(error instanceof Error ? error : new Error('读取文件失败'))
      }
    }

    void sendNext()
  })
}
