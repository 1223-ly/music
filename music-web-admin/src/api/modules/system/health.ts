import { HyRequest } from '@/api/business/http'

// ---------- 类型契约（store 与视图引用，保持导出不变） ----------

/** 健康状态分级：正常 / 警告 / 异常 */
export type HealthStatus = 'ok' | 'warn' | 'error'

/** 单项健康检查：key 固定四类（见 /system/health 契约），新增检查项后端扩展 key 即可 */
export interface SystemHealthItem {
  /** 检查项编码：api 接口异常 / mq 消息积压 / storage 存储空间 / jobs 关键任务 */
  key: string
  label: string
  status: HealthStatus
  /** 状态描述（如 "5xx 率 0.3%" / "积压 1.2w 条（埋点上报队列）"） */
  detail: string
  /** 该项检查时间（HH:mm） */
  checkedAt: string
}

/** 健康快照响应 */
export interface SystemHealthData {
  items: SystemHealthItem[]
  /** 快照产出时间 */
  updateTime: string
}

// ---------- 接口 ----------

/**
 * 系统健康快照：接口异常 / 消息积压 / 存储空间 / 关键任务产出四类检查项
 * 页面 30s 轮询 + 手动刷新共用；接口失败时前端保留上一次快照并提示
 */
export function getSystemHealth() {
  return HyRequest.requestP<SystemHealthData>({
    url: 'system/health',
    method: 'GET',
    silent: true,
  })
}
