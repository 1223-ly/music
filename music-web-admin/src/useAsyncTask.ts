import { onUnmounted, ref } from 'vue'
import { ElMessage, ElNotification } from 'element-plus'
import type { AsyncTaskItem } from '@/api/modules/system/task'
import { taskDetail, taskRetry } from '@/api/modules/system/task'
import { useTasksStore } from '@/stores/modules/tasks'

/** 轮询任务状态的间隔（毫秒） */
const POLL_INTERVAL = 1500

/** 轮询超时（毫秒）：超过后停止轮询并提示到任务中心查看 */
const POLL_TIMEOUT = 120_000

/** 重试退避：第 n 次失败后等待 min(2^n, 30) 秒再重新入队 */
export const retryDelay = (n: number): number => Math.min(30, 2 ** n) * 1000

interface UseAsyncTaskOptions {
  /** 任务名：登记表与通知文案使用 */
  name: string
  /** 提交任务：返回 taskId（silent 请求，失败由本函数统一 toast） */
  submit: () => Promise<{ taskId: string }>
}

/**
 * 通用异步任务组合式函数：提交 → 登记 → 轮询 → 完成通知下载 / 失败通知（可重试）
 *
 * 从 useExportTask 泛化而来，供后续导出/导入/批量审核等异步任务复用；
 * 任务中心页对登记表中的任务独立轮询，本函数的轮询与其互不冲突
 * （两侧都以 GET /system/tasks/{taskId} 为唯一事实来源）。
 */
export function useAsyncTask(options: UseAsyncTaskOptions) {
  const tasksStore = useTasksStore()
  /** 提交/轮询进行中：按钮 loading，防止重复提交 */
  const submitting = ref(false)
  /** 本函数启动的轮询定时器：页面卸载时统一清理 */
  const timers = new Set<number>()

  /** 提交任务：成功即登记（跨页存活）并开始轮询 */
  async function start(): Promise<void> {
    if (submitting.value) return
    submitting.value = true
    try {
      const { taskId } = await options.submit()
      tasksStore.register({ taskId, name: options.name, retryCount: 0 })
      ElMessage.success('任务已提交，可在任务中心查看进度')
      poll(taskId)
    } catch {
      // 提交失败（含越权 403）：submit 为 silent 请求，此处统一提示
      ElMessage.error('任务提交失败，请稍后重试')
    } finally {
      submitting.value = false
    }
  }

  /** 轮询单个任务：成功→通知下载；失败→通知（重试入口在任务中心）；超时→提示 */
  function poll(taskId: string): void {
    const startAt = Date.now()
    const timer = window.setInterval(async () => {
      try {
        const task = await taskDetail(taskId)
        tasksStore.update(task)
        if (task.status === 'success') {
          stopPoll()
          tasksStore.remove(taskId)
          notifyDone(task)
        } else if (task.status === 'failed') {
          stopPoll()
          tasksStore.remove(taskId)
          ElNotification({
            title: '任务失败',
            message: `${task.name}：${task.failureReason ?? '未知原因，可在任务中心重试'}`,
            type: 'error',
          })
        } else if (Date.now() - startAt > POLL_TIMEOUT) {
          stopPoll()
          ElMessage.info('任务耗时较长，请到任务中心查看')
        }
      } catch {
        stopPoll()
        tasksStore.remove(taskId)
        ElMessage.error('任务状态查询失败，请到任务中心查看')
      }
    }, POLL_INTERVAL)
    timers.add(timer)

    function stopPoll(): void {
      window.clearInterval(timer)
      timers.delete(timer)
    }
  }

  function notifyDone(task: AsyncTaskItem): void {
    ElNotification({
      title: '任务完成',
      message: `${task.name}已生成，正在打开下载`,
      type: 'success',
      duration: 10_000,
    })
    // Mock 环境返回占位文件地址；真实环境为对象存储签名 URL
    if (task.fileUrl) window.open(task.fileUrl, '_blank')
  }

  /**
   * 失败重试：后端校验归属人与剩余次数并重新入队；前端带指数退避重新轮询。
   * 返回 true 表示重试已受理（任务重新进入登记表）。
   */
  async function retry(task: AsyncTaskItem): Promise<boolean> {
    if (task.retryLeft <= 0) {
      ElMessage.warning('该任务已无重试次数')
      return false
    }
    const nextCount = (tasksStore.getRetryCount(task.taskId) ?? 0) + 1
    try {
      await taskRetry(task.taskId)
    } catch {
      ElMessage.error('重试提交失败，请稍后重试')
      return false
    }
    tasksStore.setRetryCount(task.taskId, nextCount)
    tasksStore.register({ taskId: task.taskId, name: task.name, retryCount: nextCount })
    ElMessage.success(`已重新入队，第 ${nextCount} 次重试执行中`)
    // 指数退避：避免刚失败的任务立即以相同状态打满服务端
    window.setTimeout(() => poll(task.taskId), retryDelay(nextCount))
    return true
  }

  onUnmounted(() => {
    timers.forEach((timer) => window.clearInterval(timer))
    timers.clear()
  })

  return { submitting, start, retry }
}
