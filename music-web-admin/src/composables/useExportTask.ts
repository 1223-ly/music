import { onUnmounted, ref } from 'vue'
import { ElMessage, ElNotification } from 'element-plus'

/** 轮询导出任务状态的间隔（毫秒） */
const EXPORT_POLL_INTERVAL = 1500

/** 轮询超时（毫秒）：超过后停止轮询并提示用户到任务中心查看 */
const EXPORT_POLL_TIMEOUT = 60_000

/** 导出任务状态（与 api/modules/dashboard.ts 的 ExportTask 保持同构） */
interface ExportTaskState {
  status: 'pending' | 'processing' | 'success' | 'failed'
  progress: number
  fileUrl: string | null
  failureReason: string | null
}

interface UseExportTaskOptions {
  /** 报表名称：用于成功/失败通知文案 */
  reportName: string
  /** 提交导出任务：返回 taskId */
  submit: (format: 'csv' | 'excel') => Promise<{ taskId: string }>
  /** 查询任务状态：与 dashboard/export/{taskId} 同构 */
  detail: (taskId: string) => Promise<ExportTaskState>
}

/**
 * 异步导出任务组合式函数：提交 -> 轮询 -> 完成通知下载 / 失败提示
 *
 * 从数据总览的导出流程中抽出复用：提交失败（含越权 403）统一提示；
 * 页面卸载时清理轮询定时器，避免离开页面后继续轮询。
 */
export function useExportTask(options: UseExportTaskOptions) {
  /** 提交或轮询进行中：按钮 loading，防止重复提交 */
  const exporting = ref(false)
  /** 进行中的轮询定时器：页面卸载时统一清理 */
  const timers = new Set<number>()

  async function startExport(format: 'csv' | 'excel'): Promise<void> {
    if (exporting.value) return
    exporting.value = true
    try {
      const { taskId } = await options.submit(format)
      ElMessage.success('导出任务已提交，完成后将通知下载')
      pollExportTask(taskId)
    } catch {
      // 提交失败（含越权 403）：submit 为 silent 请求，此处统一提示
      ElMessage.error('导出任务提交失败，请稍后重试')
    } finally {
      exporting.value = false
    }
  }

  /** 轮询任务状态：完成通知下载；失败给出原因；超时提示稍后查看 */
  function pollExportTask(taskId: string): void {
    const startAt = Date.now()
    const timer = window.setInterval(async () => {
      try {
        const task = await options.detail(taskId)
        if (task.status === 'success') {
          stopPoll()
          ElNotification({
            title: '导出完成',
            message: `${options.reportName}已生成，正在打开下载`,
            type: 'success',
            duration: 10_000,
          })
          // Mock 环境返回占位文件地址；真实环境为对象存储签名 URL
          if (task.fileUrl) window.open(task.fileUrl, '_blank')
        } else if (task.status === 'failed') {
          stopPoll()
          ElNotification({
            title: '导出失败',
            message: task.failureReason ?? '未知原因，可在任务中心重试',
            type: 'error',
          })
        } else if (Date.now() - startAt > EXPORT_POLL_TIMEOUT) {
          stopPoll()
          ElMessage.info('导出任务处理时间较长，请稍后在任务中心查看')
        }
      } catch {
        stopPoll()
        ElMessage.error('导出任务状态查询失败，请稍后重试')
      }
    }, EXPORT_POLL_INTERVAL)
    timers.add(timer)

    function stopPoll(): void {
      window.clearInterval(timer)
      timers.delete(timer)
    }
  }

  onUnmounted(() => {
    timers.forEach((timer) => window.clearInterval(timer))
    timers.clear()
  })

  return { exporting, startExport }
}
