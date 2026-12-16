import { ElMessageBox } from 'element-plus'
import { BizError } from '@/api/request'

/**
 * 统一提取接口错误文案。
 * 本模块接口均为 silent 模式（见 src/api/playlist.ts），报错由调用方自行展示，
 * 各弹窗 / 动作处理器 catch 后使用该函数转成可读文案。
 */
export function errorText(err: unknown): string {
  return err instanceof BizError ? err.message : '操作失败，请稍后重试'
}

/**
 * 敏感操作二次确认：返回 true 表示用户确认；取消 / 关闭返回 false。
 * 不向外抛 rejection，避免作为事件处理器时产生未处理的 Promise 异常。
 */
export async function confirmed(
  message: string,
  title: string,
  confirmButtonText = '确定',
): Promise<boolean> {
  try {
    await ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText,
      cancelButtonText: '取消',
    })
    return true
  } catch {
    return false
  }
}
