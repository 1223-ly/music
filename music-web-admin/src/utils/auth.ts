import { TOKEN_KEY } from '@/constants'

/** Token 的存取统一走这里，便于以后换成 sessionStorage / Cookie 等方案 */

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}
