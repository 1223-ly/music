# 后端接口契约总览

本文档面向后端开发，描述前端管理端调用到的**全部 HTTP 接口契约**。前端目前全部对接 mock（`mock/handlers.ts`），后端按本文档实现后，将 `VITE_API_BASE_URL` 指向后端即可完成切换，前端代码无需改动。

各模块文档按前端页面模块组织，与 `src/views/<模块>/` 一一对应：

| 模块文档 | 前端页面路径 | 前端 API 文件 |
| --- | --- | --- |
| [登录认证](./login/index.md) | `src/views/login/` | `src/api/modules/auth.ts` |
| [工作台](./dashboard/index.md) | `src/views/dashboard/` | `src/api/modules/dashboard.ts` |
| [个人中心](./profile/index.md) | `src/views/profile/` | `src/api/modules/user.ts` |
| [用户管理（C 端用户）](./user/index.md) | `src/views/user/` | `src/api/modules/user.ts` |
| [系统管理（用户/角色/菜单）](./system/index.md) | `src/views/system/` | `src/api/modules/system/*.ts` |
| [音乐管理](./music/index.md) | `src/views/music/` | `src/api/music.ts` |
| [歌手管理](./artist/index.md) | `src/views/artist/` | `src/api/artist.ts` |
| [专辑管理](./album/index.md) | `src/views/album/` | `src/api/album.ts` |
| [歌单管理](./playlist/index.md) | `src/views/playlist/` | `src/api/playlist.ts` |
| [评论管理](./comment/index.md) | `src/views/comment/` | `src/api/comment.ts` |
| [文件上传（公共）](./file/index.md) | 多模块复用 | `src/api/modules/file.ts` |

## 全局约定

### 本地参考后端服务

仓库内置了一个可直接运行的参考后端（复用 mock 业务逻辑，契约与本文档一致）：

```bash
pnpm server          # 启动于 http://localhost:8080（PORT=xxxx 可改端口）
```

前端切换为真实请求：把 `.env.development` 的 `VITE_USE_MOCK` 改为 `false` 并重启 dev server，`/api` 请求将由 Vite 代理到 `VITE_PROXY_TARGET`（默认 `http://localhost:8080`，代理会剥掉 `/api` 前缀）。该服务同时兼容带/不带 `/api` 前缀的请求并开放了 CORS，可用于联调期的真实网络请求验证。

### 基础信息

- **Base URL**：`import.meta.env.VITE_API_BASE_URL`，默认 `/api`。下文所有 URL 均为相对 base 的路径（如 `album/albums` 完整地址为 `/api/album/albums`）。
- **超时**：30 秒（前端 axios 超时）。
- **认证**：除登录接口外，所有请求需携带请求头 `Authorization: Bearer <token>`。
- **内容类型**：JSON（`application/json`），文件上传为 `multipart/form-data`。

### 统一响应包

所有接口（无论成功失败）返回 HTTP 200 + 业务状态码，结构：

```jsonc
{
  "code": 200,      // 业务状态码，见下表
  "message": "ok",  // 提示信息；失败时前端直接展示该文案
  "data": { }       // 业务数据，失败时可为 null
}
```

| code | 含义 | 前端行为 |
| --- | --- | --- |
| 200 | 成功 | 解包 `data` 交给调用方 |
| 401 | 未登录 / Token 失效 | 清除本地登录态，跳转登录页 |
| 403 | 无权限 | 展示 `message` 文案 |
| 404 | 资源不存在 | 展示 `message` 文案 |
| 500 | 服务器错误 | 展示 `message` 文案 |

HTTP 层异常（非 200 响应包）前端按状态码映射文案，后端若返回 `{"code":500,"message":"..."}` 优先使用后端 `message`。

### 分页约定

列表类查询请求体/查询参数在业务查询对象基础上扩展 `PageQuery`：

```ts
{
  pageNum: number   // 页码，从 1 开始
  pageSize: number  // 每页条数
  sortField?: string  // 服务端排序字段（可选）
  sortOrder?: 'ASC' | 'DESC'  // 排序方向（可选）
}
```

分页响应 `data` 为 `PageResult<T>`：

```ts
{
  list: T[]      // 当前页数据
  total: number  // 总条数
}
```

### 请求方法约定

前端封装（`HyRequest.requestP`）默认 POST；`GET/DELETE` 的参数通过 URL 查询串传递，`POST/PUT` 的参数为 JSON 请求体。下文每个接口均标注了实际使用的 HTTP 方法与参数位置。

### 权限约定

每个接口标注了所需权限点（与前端路由 meta 权限、mock 校验一致）。后端应校验：① 登录态；② 当前账号是否拥有该权限点。权限随登录接口返回（见登录文档）。

### 错误提示约定（对后端的要求）

- 业务失败时返回对应的 `code` 与**可直接展示给用户的中文 `message`**，前端会原样弹出。
- 部分前端调用标记了 `silent`（静默模式，前端自行处理错误），这不影响响应包结构，后端无需感知。
