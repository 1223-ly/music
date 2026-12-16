/**
 * 独立后端服务（复用 mock 业务逻辑）
 *
 * 把 mock/handlers.ts 的全部路由挂到真实 HTTP 服务上，使前端页面能够
 * 以真实网络请求（Vite 代理转发）的方式获取数据，而不是依赖 dev server 进程内拦截。
 *
 * 接口契约与 mock 完全一致（见 docs/api/README.md），未来替换为真正的业务后端时，
 * 前端只需把 VITE_PROXY_TARGET 指向新服务即可。
 *
 * 启动：pnpm server（默认端口 8080，与 .env 的 VITE_PROXY_TARGET 一致）
 *   PORT=9000 pnpm server 可改端口
 * 前端切换：.env.development 中 VITE_USE_MOCK=false 后重启 dev server，
 *   /api 请求会由 Vite 代理到本服务（代理会去掉 /api 前缀）。
 *
 * 路径兼容：同时接受带 /api 前缀（dev server 内直接访问）与不带前缀
 * （Vite 代理 rewrite 后）两种形式的请求，并开放 CORS 以便跨域直连调试。
 */
import { createServer } from 'node:http'
import { createJiti } from 'jiti'

const jiti = createJiti(import.meta.url)
// jiti 加载 TS：mock 链路无路径别名、无浏览器 API、无枚举等需转换语法
const { createMockHandler, createMockFileHandler } = await jiti.import('../mock/handlers.ts')

const mockApi = createMockHandler()
const mockFiles = createMockFileHandler()

const PORT = Number(process.env.PORT || 8080)

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
}

const server = createServer(async (req, res) => {
  const url = req.url ?? '/'

  // 预检请求直接放行
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS)
    res.end()
    return
  }

  Object.entries(CORS_HEADERS).forEach(([key, value]) => res.setHeader(key, value))

  // 归一化路径：无 /api 前缀（Vite 代理 rewrite 后）的接口请求补上前缀，
  // 让 mock 路由表统一按 /api/** 匹配
  if (!url.startsWith('/api') && !url.startsWith('/mock-files')) {
    req.url = `/api${url}`
  }

  // connect 风格中间件：文件服务 -> API 路由 -> 兜底 404
  mockFiles(req, res, () => {
    mockApi(req, res, () => {
      res.statusCode = 404
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(
        JSON.stringify({ code: 404, message: `未实现该接口: ${req.method} ${url}`, data: null }),
      )
    })
  })
})

server.listen(PORT, () => {
  console.log(`[server] 后端服务已启动: http://localhost:${PORT}`)
  console.log(
    `[server] 前端切换真实请求：VITE_USE_MOCK=false 后重启 dev server（/api 将代理到本服务）`,
  )
})
