import { describe, expect, it } from 'vitest'
import { checkPermission } from '../permission'

describe('checkPermission', () => {
  it('未声明权限要求时视为不限制', () => {
    expect(checkPermission([], undefined)).toBe(true)
    expect(checkPermission([], [])).toBe(true)
  })

  it('超级管理员通配权限', () => {
    expect(checkPermission(['*'], 'anything:at:all')).toBe(true)
    expect(checkPermission(['*:*:*'], ['a', 'b'], 'and')).toBe(true)
  })

  it('or 模式：任一满足即可', () => {
    expect(checkPermission(['system:user:add'], 'system:user:add')).toBe(true)
    expect(checkPermission(['system:user:add', 'system:user:edit'], 'system:user:edit')).toBe(true)
    expect(checkPermission(['system:role:add'], 'system:user:add')).toBe(false)
  })

  it('and 模式：必须全部满足', () => {
    expect(checkPermission(['a', 'b'], ['a', 'b'], 'and')).toBe(true)
    expect(checkPermission(['a'], ['a', 'b'], 'and')).toBe(false)
  })
})
