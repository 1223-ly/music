import { onUnmounted, ref } from 'vue'
import { getTaskStatus } from '@/api/album'
import type { AlbumTaskStatus } from '@/views/album/types'

/**
 * 专辑异步任务轮询：提交 → taskId → 轮询 getTaskStatus → 完成 / 超时 / 失败。
 * 批量展示 / 批量隐藏 / 批量校验 / 批量导入共用，避免四处各写一份 setInterval。
 */
export interface TaskPollingHandlers {
  /** 任务完成（status = success / failed）时回调，携带最终任务态 */
  onDone: (task: AlbumTaskStatus) => void
  /** 超过 POLL_TIMEOUT 仍在处理中：停止轮询并回调（真实环境可引导去任务中心查看） */
  onTimeout?: () => void
  /** 状态查询本身失败（网络 / 业务错误）时回调，携带可读文案 */
  onError?: (message: string) => void
}

// 轮询节奏与超时
const POLL_INTERVAL = 1200
const POLL_TIMEOUT = 30_000
// 看门狗略晚于轮询超时触发，兜底复位任务态
const POLL_WATCHDOG = POLL_TIMEOUT + 3000

export function useAlbumTaskPolling() {
  const progress = ref(0)
  const running = ref(false)
  let timer: number | undefined
  let watchdog: number | undefined
  let startAt = 0

  function stop(): void {
    if (timer !== undefined) window.clearInterval(timer)
    if (watchdog !== undefined) window.clearTimeout(watchdog)
    timer = undefined
    watchdog = undefined
    running.value = false
  }

  function start(taskId: string, handlers: TaskPollingHandlers): void {
    stop()
    running.value = true
    progress.value = 0
    startAt = Date.now()
    // 看门狗：即使轮询定时器被浏览器后台节流 / 异常中断，也保证任务态最终复位，
    // 避免"任务执行中…"永久卡住（调用方的按钮禁用 / 弹窗关闭拦截都依赖 running）
    watchdog = window.setTimeout(() => {
      if (!running.value) return
      stop()
      handlers.onTimeout?.()
    }, POLL_WATCHDOG)
    timer = window.setInterval(async () => {
      try {
        const task = await getTaskStatus(taskId)
        progress.value = task.progress
        if (task.status !== 'processing') {
          stop()
          handlers.onDone(task)
        } else if (Date.now() - startAt > POLL_TIMEOUT) {
          stop()
          handlers.onTimeout?.()
        }
      } catch (err) {
        stop()
        handlers.onError?.(err instanceof Error && err.message ? err.message : '任务状态查询失败')
      }
    }, POLL_INTERVAL)
  }

  // 弹窗关闭 / 组件卸载时停止轮询，避免泄漏
  onUnmounted(stop)

  return { progress, running, start, stop }
}
