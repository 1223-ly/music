# MusicSmart 后台管理系统（music-web-admin）

音乐智能推荐平台的后台管理端。基于 Vue 3 全家桶构建，覆盖动态路由 + RBAC 权限、服务端分页表格、ECharts 数据可视化、大文件分片上传等后台核心能力。

## 技术栈

| 技术领域 | 方案 | 说明 |
| --- | --- | --- |
| 前端框架 | Vue 3 + TypeScript | 组件化开发、类型约束；`<script setup>` 组合式 API |
| UI 组件库 | Element Plus | 按需自动导入（unplugin），暗黑模式支持 |
| 路由管理 | Vue Router | 静态路由 + 后端菜单生成动态路由，全局守卫鉴权 |
| 状态管理 | Pinia | user / permission / tabs / app 四个模块，界面偏好持久化 |
| 网络请求 | Axios | 统一封装：Token 注入、业务码解包、错误提示、401 踢下线 |
| 数据可视化 | ECharts 6 | 按需注册（折线/柱状/饼图/漏斗），`BaseChart` 统一封装 |
| 文件上传 | 分片/普通上传 | `ChunkUploader`（指纹去重、断点续传、并发、重试）+ MinIO |
| 权限控制 | RBAC + 数据范围 | 路由守卫 + `v-permission` 按钮指令 + 后端接口二次校验 |
| 表格能力 | 服务端分页/筛选/排序 | `DataTable` 统一封装 |
| 测试 | Vitest / Playwright | 单测覆盖核心纯函数与上传器；E2E 覆盖登录流程 |

## 快速开始

```sh
pnpm install
pnpm dev          # 启动开发服务器（默认开启 Mock，不依赖后端）
```

### Mock 模式内置账号

| 账号 | 密码 | 角色 | 说明 |
| --- | --- | --- | --- |
| admin | 123456 | 超级管理员 | 全部菜单与按钮权限（数据范围：全部数据） |
| editor | 123456 | 内容编辑 | 仅数据总览 / 用户管理（只读）/ 上传示例，用于验证按钮级权限（数据范围：本部门） |

Mock 说明：

- 后端未就绪时，`mock/` 目录的 Vite 中间件在 dev server 内模拟全部接口（响应结构、状态码、权限校验与真实后端一致）；数据仅存内存，重启后复位。
- 关闭 Mock：`.env.development` 中 `VITE_USE_MOCK=false`，接口经 Vite 代理转发到 `VITE_PROXY_TARGET`（默认 `http://localhost:8080`，即本仓库配套的 Spring Boot 后端 `musicSmart`）。

## 常用脚本

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 启动开发服务器 |
| `pnpm build` | 类型检查 + 生产构建 |
| `pnpm test:unit` | 运行 Vitest 单测 |
| `pnpm test:e2e` | 运行 Playwright E2E（需先 `npx playwright install`） |
| `pnpm lint` | oxlint + ESLint 检查并修复 |
| `pnpm format` | Prettier 格式化 |

## 目录结构

```
├── mock/                  # 开发期 Mock（Vite 中间件，接口与真实后端同构）
├── src/
│   ├── api/               # 请求封装与各业务接口
│   │   ├── request.ts     # Axios 实例：Token 注入 / 响应解包 / 401 处理 / 错误提示
│   │   ├── business/http.ts # HyRequest.requestP 统一封装（老项目调用风格）
│   │   └── modules/       # auth、dashboard、file、system/{user,role,menu}（每个接口一个导出函数）
│   ├── assets/styles/     # SCSS：变量、布局、Element Plus 主题覆盖
│   ├── components/        # 通用组件（自动注册，无需 import）
│   │   ├── BaseChart/     # ECharts 封装（深监听 option、自动 resize）
│   │   ├── ChunkUpload/   # 分片上传交互组件
│   │   ├── DataTable/     # 服务端分页/筛选/排序表格
│   │   ├── DialogForm/    # 编辑弹窗（校验 + 提交态）
│   │   ├── FileUpload/    # 小文件普通上传
│   │   ├── Hamburger/     # 侧边栏折叠按钮
│   │   ├── IconSelect/    # 菜单图标选择器
│   │   └── SearchForm/    # 查询区容器（查询/重置）
│   ├── config/            # 应用常量（接口约定、白名单、分页）与菜单图标映射
│   ├── constants/         # 枚举：状态/性别/数据范围
│   ├── directives/        # v-permission 按钮权限指令
│   ├── layouts/           # 主框架：Sidebar / Navbar / TagsView / AppMain
│   ├── plugins/echarts.ts # ECharts 按需注册
│   ├── router/            # 静态路由、菜单→路由转换、全局守卫
│   ├── stores/modules/    # user / permission / tabs / app
│   ├── types/             # TS 类型（接口约定、路由 meta、axios 扩展）
│   ├── utils/             # auth、format、tree、validate、permission、
│   │                      # chunk(指纹/切片)、chunk-uploader(上传器)、hash.worker
│   └── views/             # 页面：login、dashboard、system/*、profile、example/upload、error
└── e2e/                   # Playwright 用例
```

## 权限体系约定

1. **菜单与路由**：登录后前端调用 `/auth/menus` 获取当前用户可见的菜单树；`src/router/dynamic.ts` 把菜单转换为动态路由（所有页面统一挂到 Layout 下并打平）。菜单的 `component` 字段是相对 `src/views` 的路径（如 `system/user/index`），文件名按组件名命名也可以（如 `dashboard/Dashboard`），但两者必须一致——找不到文件时该路由会被跳过，页面将显示 404。
2. **路由级权限**：路由 `meta.permissions` 声明所需权限标识，守卫校验不通过跳 `/403`。
3. **按钮级权限**：`v-permission="'system:user:add'"` 或 `v-permission="['a', 'b']"`（`.has` 修饰符表示必须全部满足）；无权限时元素直接移除。
4. **数据范围权限**：角色的 `dataScope`（全部 / 本部门及以下 / 本部门 / 仅本人）由后端在 SQL 层过滤，前端在角色管理中选择展示。
5. **双重校验**：前端的显隐只是体验优化，接口必须由后端再做一次授权判断。

### 页面缓存（KeepAlive）

路由 `name` 必须与页面组件的 `defineOptions({ name })` 一致才会被缓存；页面里已统一按此约定命名（如 `SystemUser`）。

## 对接真实后端

差异集中在两处：

1. **响应结构**：`ApiResponse<T>`（`{ code, message, data }`）与状态码定义在 `src/config/index.ts`，解包逻辑在 `src/api/request.ts`。
2. **Token 约定**：请求头 `Authorization: Bearer <token>`；401 触发「踢下线」流程（清登录态 → 跳登录页）。

业务接口按模块在 `src/api/modules/` 补充即可；Mock 路由表（`mock/handlers.ts`）与前端接口一一对应，可作为接口文档参考。
