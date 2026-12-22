import { ElMessage, ElMessageBox } from 'element-plus'
import { BizError } from '@/api/request'
import { hasPermission } from '@/composables/permission'
import type { PermissionValue } from '@/utils/permission'

/** 统一提取接口错误文案（silent 接口报错由调用方展示时使用） */
export function errorText(err: unknown): string {
  return err instanceof BizError ? err.message : '操作失败，请稍后重试'
}

export interface ConfirmActionOptions {
  /** 权限编码：无权限直接拒绝（不弹确认框），前端隐藏按钮之外的双保险 */
  permission?: PermissionValue
  /** 确认框标题 */
  title: string
  /** 确认框正文（支持 HTML，由调用方保证内容可信） */
  message: string
  /** 确认按钮文案，删除类传"确认删除" */
  confirmButtonText?: string
  /** 输入确认：高危操作（删除角色/删除用户）要求输入关键字才能确认 */
  inputKeyword?: string
}

/**
 * 敏感操作统一二次确认：权限前置 →（可选）输入确认 → 执行 → 统一失败提示
 *
 * 收敛自 album/artist/comment 各模块的 confirmed()；返回 true 表示已执行成功，
 * false 表示取消/无权限/失败（失败原因已 toast）。不向外抛 rejection，
 * 事件处理器可直接 await。
 */
export async function confirmAction(
  options: ConfirmActionOptions,
  action: () => Promise<unknown>,
): Promise<boolean> {
  // 1. 权限前置：与按钮 v-permission 同源判断，防止绕过隐藏按钮触发事件
  if (options.permission && !hasPermission(options.permission)) {
    ElMessage.warning('没有执行该操作的权限')
    return false
  }
  // 2. 二次确认（高危操作升级为输入确认）
  try {
    if (options.inputKeyword) {
      await ElMessageBox.prompt(
        `${options.message}<br/>请输入 <b>${options.inputKeyword}</b> 以确认执行`,
        options.title,
        {
          type: 'warning',
          confirmButtonText: options.confirmButtonText ?? '确定',
          cancelButtonText: '取消',
          dangerouslyUseHTMLString: true,
          inputPattern: new RegExp(`^${options.inputKeyword}$`),
          inputErrorMessage: `请输入 ${options.inputKeyword}`,
        },
      )
    } else {
      await ElMessageBox.confirm(options.message, options.title, {
        type: 'warning',
        confirmButtonText: options.confirmButtonText ?? '确定',
        cancelButtonText: '取消',
      })
    }
  } catch {
    return false // 用户取消 / 关闭
  }
  // 3. 执行：silent 接口由此统一 toast；403（后端二次校验拒绝）同样走这里
  try {
    await action()
    return true
  } catch (err) {
    ElMessage.error(errorText(err))
    return false
  }
}
