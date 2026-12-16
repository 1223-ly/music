import { expect, test } from '@playwright/test'

// 未登录访问任意页面都会被守卫拦截到登录页
test('未登录跳转到登录页', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('后台管理系统')
})

test('登录 -> 进入数据总览 -> 侧边栏出现菜单', async ({ page }) => {
  await page.goto('/login')
  await page.getByPlaceholder('用户名').fill('admin')
  await page.getByPlaceholder('密码').fill('123456')
  await page.getByRole('button', { name: /登\s*录/ }).click()

  // 登录成功后进入首页（数据总览）
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('数据总览', { exact: true }).first()).toBeVisible()

  // 侧边栏按权限渲染菜单
  await expect(page.getByText('系统管理')).toBeVisible()
  await expect(page.getByText('上传示例')).toBeVisible()
})

test('错误密码提示且不跳转', async ({ page }) => {
  await page.goto('/login')
  await page.getByPlaceholder('用户名').fill('admin')
  await page.getByPlaceholder('密码').fill('wrong-password')
  await page.getByRole('button', { name: /登\s*录/ }).click()

  await expect(page.getByText('用户名或密码错误')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})
