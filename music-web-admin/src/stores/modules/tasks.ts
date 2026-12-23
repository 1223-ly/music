import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AsyncTaskItem } from '@/api/modules/system/task'

/** 进行中任务的登记项：只存轻量元信息，实时进度由页面轮询详情回填 */
export interface TaskRegistryEntry {
  taskId: string
  /** 任务名（提交时生成，用于进行中卡片与通知文案） */
  name: string
  /** 失败重试次数（用于 useAsyncTask 的指数退避） */
  retryCount: number
}

/**
 * 任务中心进行中任务登记表
 *
 * 各页面提交的异步任务（导出/导入/批量审核等）在此登记，任务中心页轮询详情并驱动进度；
 * 不持久化：刷新页面后进行中任务以服务端 /system/tasks 的状态为准（历史列表可见）。
 */
export const useTasksStore = defineStore('tasks', () => {
  const entries = ref<TaskRegistryEntry[]>([])

  /** 已登记任务数（导航角标预留） */
  const runningCount = computed(() => entries.value.length)

  function register(entry: TaskRegistryEntry): void {
    if (entries.value.some((item) => item.taskId === entry.taskId)) return
    entries.value.unshift({ ...entry })
  }

  /** 轮询回填进度（登记表只保留元信息，进度数据由页面持有） */
  function update(task: AsyncTaskItem): void {
    const entry = entries.value.find((item) => item.taskId === task.taskId)
    if (entry) entry.name = task.name
  }

  /** 任务到达终态（成功/失败）后移出登记表，历史列表成为唯一展示 */
  function remove(taskId: string): void {
    entries.value = entries.value.filter((item) => item.taskId !== taskId)
  }

  function getRetryCount(taskId: string): number | undefined {
    return entries.value.find((item) => item.taskId === taskId)?.retryCount
  }

  function setRetryCount(taskId: string, count: number): void {
    const entry = entries.value.find((item) => item.taskId === taskId)
    if (entry) entry.retryCount = count
  }

  function has(taskId: string): boolean {
    return entries.value.some((item) => item.taskId === taskId)
  }

  return { entries, runningCount, register, update, remove, getRetryCount, setRetryCount, has }
})
