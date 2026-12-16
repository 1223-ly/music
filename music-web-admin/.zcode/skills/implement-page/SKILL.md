---
name: implement-page
description: 在 music-web-admin（Vue 3 + TS + Element Plus + Pinia + ECharts + mock）中实现或完善一个页面时使用：按"先规划后编码"的流程输出接口契约、常量、store、组件拆分与页面实现，对接 mock 数据，验证必跑 type-check + lint，测试（Vitest/Playwright）默认不执行、按需才跑（组件逻辑测试），不做浏览器/GUI 测试。触发词：实现页面、完善页面、新增页面、做XX页面。
---

# music-web-admin 页面实现流程

按"先规划后编码"逐步实现，不要跳步。每个步骤产出的代码直接写入仓库（不是只写文档）。

## 第一步：通读项目现状（动手前必做）

先读以下文件，掌握既有约定，新代码必须与它们保持一致：

- `src/api/request.ts` — axios 封装：Token 注入、BizError、`silent` 选项（区块内自行展示错误时必须传 silent，避免全局 ElMessage 刷屏）、`request.get<T>` 已解包 data
- `src/types/api.ts` — `ApiResponse` / `PageQuery` / `PageResult`
- `src/api/business/http.ts` — **统一请求封装 `HyRequest.requestP({ url, data })`**（用户指定的老项目风格）：默认 POST（data 为 body）；GET/DELETE 传 `method`，data 自动转 query 参数；可选 `silent/timeout/signal/onUploadProgress`
- `src/api/modules/` — 接口模块写法：每个接口一个 `export function`（中文 doc 注释），参数统一 `dataArr: any`，URL 不带前导斜杠；函数名用 legacy 惯例（列表 `retrieve`、新增/保存 `save`、修改 `update`、删除 `remove`）；类型契约仍在同文件导出（视图引用），响应是 `Promise<any>`，需要类型时在调用处标注（`const x: T = await fn()` 或 `useBlock<T>(...)`）
- `src/plugins/echarts.ts` — ECharts 按需注册；新图表类型要先在 `use([...])` 补充并扩展 `ECOption` 联合类型
- `src/components/BaseChart/index.vue` — 图表通用封装（深监听 option、自动 resize、dispose），不要重复造轮子
- `src/stores/modules/` — Pinia setup store 写法；持久化用 `{ persist: { pick: [...] } }`（插件已装）
- `src/composables/permission.ts` — `hasPermission()` 权限判断
- `src/utils/format.ts` — formatDateTime/formatNumber/formatPercent 等现成格式化函数
- `mock/handlers.ts` + `mock/store.ts` — mock 中间件：路由表、`requireAuth`/`hasPermission`/`paginate` 工具；**mock 数据结构必须与前端 TS 类型一致**
- `src/router/dynamic.ts` — 路由由后端菜单动态生成；菜单 `component` 字段是相对 `src/views` 的路径，改文件名/位置必须同步改 `mock/store.ts` 里的菜单
- `src/config/index.ts`、`src/constants/index.ts` — 全局配置与常量

## 第二步：接口契约规划

1. 列出页面需要的所有接口，在 `src/api/modules/<模块>.ts` 中按 `HyRequest.requestP` 风格实现（每个接口一个导出函数），并导出响应的 TypeScript 类型供调用处标注（避免 any 滥用；`no-explicit-any` 仅对 `src/api/**` 关闭，见 eslint.config.ts）
2. 标注每个接口的权限要求与数据范围过滤；写权限标识（如 `dashboard:export`）时同步在 mock 的 `rolePermissions` 中配置（admin 是 `'*'`）
3. 异步任务类接口定义"提交 → 返回 taskId → 轮询状态 → 完成/失败/超时"完整契约
4. mock 数据先用静态值可以，但涉及"总览数字 = 明细列表条数"一类一致性的字段，让 mock 从真实数据源（如内存用户表）计算，保证自洽

## 第三步：目录结构与组件拆分

标准页面结构（以 `views/<模块>/` 为单位）：

```
src/views/<模块>/
├── index.vue        # 页面入口：只做区块编排、加载调度、事件分发
├── constants.ts     # 所有可配置项：阈值、颜色语义、状态映射、跳转路由表
├── composables/     # 页面级组合式函数
└── components/      # 子组件，每个组件职责单一，props/emits 显式声明
```

- 共享筛选状态放 **Pinia store 并持久化 pick**（跨页返回恢复）；统计数据不持久化
- 区块数据加载用 `useBlock(fetcher, initial)` 模式（参考 `src/views/dashboard/composables/useBlock.ts`）：每区块独立 loading/error/data，单区块失败不影响其他区块
- 所有可配置项提取到 constants.ts，组件只引用常量；关键逻辑加中文注释说明"为什么这样设计"

## 第四步：编码约定（易错点，来自实战）

- `<script setup lang="ts">` + `defineOptions({ name: 'XxxYyy' })`；样式 scoped scss，复用 `app-container` / `page-card` 全局类
- **`ElNotification` 需要显式 `import { ElNotification } from 'element-plus'`**（auto-imports.d.ts 只声明了 ElMessage/ElMessageBox）
- `el-alert` 的 `type` 不支持 `danger`（用 `error`）；`el-tag` 才有 `danger`
- `<script setup>` 中的 enum 在模板里比较必须用枚举成员（`direction === ChangeDirection.UP`），不能写字符串字面量（vue-tsc 报无重叠）
- `defineProps` 结果赋值给变量但脚本中未使用会被 eslint 报 no-unused-vars——模板能直接用 props 名，无需 `const props =`
- 图表 option 用 `computed<ECOption>`，交给 BaseChart 深监听；空数据用 `el-empty`，加载用 loading 遮罩/骨架屏，错误态区块内显示重试
- 跨页跳转带筛选条件：目标列表页在 **setup 阶段**（不是 onMounted）读 `route.query` 预填，避免 DataTable 先空条件加载一次再重载
- 改 `mock/store.ts` 或 `mock/handlers.ts` 后 dev server 会自动重启（它们是 vite.config 的依赖），内存 token 会失效——正常现象
- 环比颜色语义在 constants.ts 集中约定并注释理由，组件全部引用该处

## 第五步：验证（默认不执行测试，测试按需）

必跑（静态检查，不属于"测试"）：

```bash
pnpm type-check   # vue-tsc --build，类型错误必须清零
pnpm lint         # oxlint + eslint --fix
```

**测试默认不执行**。Vitest / Playwright 按需运行，定位是组件逻辑测试：

- 为组件编写或更新了逻辑测试（`__tests__/*.spec.ts`）时，跑对应的 `pnpm exec vitest run <spec>`
- 用户明确要求跑测试时执行
- 例外：改动了已有被测文件（router/store/utils 等带 spec 的模块）时，至少跑受影响的 spec，防止破坏存量测试

不打开浏览器、不默认跑 e2e。全部通过后，向用户报告：改动文件清单、每个验收点的满足方式、mock 与真实后端的差异说明。
