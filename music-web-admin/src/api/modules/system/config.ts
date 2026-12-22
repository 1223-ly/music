import { HyRequest } from '@/api/business/http'
import type { SysConfigChange, SysConfigGroup } from '@/types/system'

/**
 * 系统配置（分组下发，值统一字符串承载）
 */
export function getConfig() {
  return HyRequest.requestP<SysConfigGroup[]>({
    url: 'system/config',
    method: 'GET',
  })
}

/**
 * 保存配置变更（仅提交有变化的键；后端校验 system:config:edit、
 * 逐键校验取值格式、生成变更记录 diff 并写操作日志）
 */
export function saveConfig(changes: Array<{ key: string; value: string }>) {
  return HyRequest.requestP({
    url: 'system/config',
    method: 'PUT',
    data: { changes },
  })
}

/**
 * 配置变更记录（进阶批次的"变更记录"Tab 使用；先落接口便于联调）
 */
export function getConfigChanges(params: { pageNum: number; pageSize: number }) {
  return HyRequest.requestP<{ list: SysConfigChange[]; total: number }>({
    url: 'system/config/changes',
    method: 'GET',
    data: params,
  })
}
