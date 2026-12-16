import dayjs from 'dayjs'

type DateLike = string | number | Date | null | undefined

/** 格式化日期时间，默认 YYYY-MM-DD HH:mm:ss；空值或非法值返回 '-' */
export function formatDateTime(value: DateLike, template = 'YYYY-MM-DD HH:mm:ss'): string {
  if (value === null || value === undefined || value === '') return '-'
  const date = dayjs(value)
  return date.isValid() ? date.format(template) : '-'
}

/** 格式化日期：YYYY-MM-DD */
export function formatDate(value: DateLike): string {
  return formatDateTime(value, 'YYYY-MM-DD')
}

/** 文件大小格式化：1024 -> 1 KB */
export function formatSize(bytes?: number | null, decimals = 2): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) return '-'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exp
  return `${value.toFixed(exp === 0 ? 0 : decimals)} ${units[exp] ?? 'B'}`
}

/** 千分位数字 */
export function formatNumber(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-'
  return value.toLocaleString('zh-CN')
}

/** 小数转百分比：0.1234 -> 12.34% */
export function formatPercent(value?: number | null, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-'
  return `${(value * 100).toFixed(decimals)}%`
}
