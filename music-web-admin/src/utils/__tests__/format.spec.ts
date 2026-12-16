import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatNumber, formatPercent, formatSize } from '../format'

describe('formatDateTime', () => {
  it('格式化日期时间', () => {
    expect(formatDateTime('2026-01-05T08:07:09Z'.replace('Z', ''))).toBe('2026-01-05 08:07:09')
  })

  it('空值返回 -', () => {
    expect(formatDateTime(null)).toBe('-')
    expect(formatDateTime(undefined)).toBe('-')
    expect(formatDateTime('')).toBe('-')
  })

  it('非法值返回 -', () => {
    expect(formatDateTime('not-a-date')).toBe('-')
  })

  it('支持自定义模板', () => {
    expect(formatDate('2026-03-08 12:34:56')).toBe('2026-03-08')
  })
})

describe('formatSize', () => {
  it('0 与空值', () => {
    expect(formatSize(0)).toBe('0 B')
    expect(formatSize(null)).toBe('-')
    expect(formatSize(-1)).toBe('-')
  })

  it('各单位的换算', () => {
    expect(formatSize(1024)).toBe('1.00 KB')
    expect(formatSize(1536)).toBe('1.50 KB')
    expect(formatSize(5 * 1024 * 1024)).toBe('5.00 MB')
  })
})

describe('formatNumber', () => {
  it('千分位', () => {
    expect(formatNumber(12846)).toBe('12,846')
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(null)).toBe('-')
  })
})

describe('formatPercent', () => {
  it('小数转百分比', () => {
    expect(formatPercent(0.2136)).toBe('21.36%')
    expect(formatPercent(1)).toBe('100.00%')
    expect(formatPercent(undefined)).toBe('-')
  })
})
