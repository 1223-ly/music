// 文件指纹计算 Worker：使用 spark-md5 增量计算，避免大文件在主线程计算时阻塞页面
//
// 消息协议：
//   主线程 -> Worker：{ type: 'append', buffer, index, total } | { type: 'end' }
//   Worker -> 主线程：{ type: 'progress', percent } | { type: 'done', hash } | { type: 'error', message }
import SparkMD5 from 'spark-md5'

type HashRequest =
  { type: 'append'; buffer: ArrayBuffer; index: number; total: number } | { type: 'end' }

type HashResponse =
  | { type: 'progress'; percent: number }
  | { type: 'done'; hash: string }
  | { type: 'error'; message: string }

export type { HashResponse }

// 复用 DOM 库里的 Worker 类型，避免同时引入 webworker 库造成全局类型冲突
const ctx = self as unknown as Worker

let spark: SparkMD5.ArrayBuffer | null = null

ctx.onmessage = (event: MessageEvent<HashRequest>) => {
  const message = event.data
  try {
    if (message.type === 'append') {
      spark ??= new SparkMD5.ArrayBuffer()
      spark.append(message.buffer)
      ctx.postMessage({
        type: 'progress',
        percent: Math.round(((message.index + 1) / message.total) * 100),
      })
    } else {
      const hash = spark ? spark.end() : ''
      spark = null
      ctx.postMessage({ type: 'done', hash })
    }
  } catch (error) {
    spark = null
    ctx.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : '文件指纹计算失败',
    })
  }
}
