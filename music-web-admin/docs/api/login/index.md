# 登录认证接口契约

> 对应前端模块：`src/views/login/`；前端 API 文件：`src/api/modules/auth.ts`

全局约定见 [README](../README.md)。

登录认证是整个管理端的全局认证基础：登录拿到 Token 后，路由守卫在每次进入系统（含刷新页面）时调用「获取当前登录用户信息」与「获取菜单树」来重建登录态与动态路由；本文件同时定义了全局唯一的权限点来源（`auth/user-info` 返回的 `permissions`）。

## 认证流程说明（前端实际时序）

1. 登录页提交 `username/password` → `auth/login`，仅取回 `token` 并存入 `localStorage`（key 见 `src/utils/auth.ts`）。
2. 路由守卫（`src/router/guard.ts`）检测到已登录但动态路由未生成时，依次调用 `auth/user-info`（存入 `useUserStore`：`userInfo` / `permissions` / `roles`）与 `auth/menus`（转换注册动态路由）。
3. 任一步失败 → 清空本地登录态并回到登录页。
4. 之后所有请求携带 `Authorization: Bearer <token>`；后端返回 `code: 401` 时前端清登录态跳登录页。

## mock 账号（仅演示用）

| 账号 | 密码 | 角色 | 权限 |
| --- | --- | --- | --- |
| admin | 123456 | admin（超级管理员） | `['*']`（全部权限） |
| editor | 123456 | editor（内容编辑） | `dashboard:view`、`system:user:list`、`upload:file`、`profile:view`、`user:view`、`music:view`、`artist:view`、`album:view`、`playlist:view`、`comment:view` |

## 接口列表

### login — 登录获取 Token

- `POST /api/auth/login`
- 使用页面：src/views/login/index.vue（经 `src/stores/modules/user.ts` 的 `login()` 调用）
- 权限：无需登录
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | username | string | 是 | 用户名；前端校验为字母开头的 3~20 位字母、数字或下划线 |
  | password | string | 是 | 密码；前端校验长度 6~32 位 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | token | string | 访问令牌；后续请求放入 `Authorization: Bearer <token>`。mock 中为 `mock-<username>-<随机串>` 格式，仅供演示 |
  | expiresIn | number | Token 有效期（秒）。mock 固定返回 `86400`（24 小时）；前端在未返回时按 undefined 处理 |

  注意：**登录接口不返回用户信息与权限**，前端登录成功后由路由守卫另调 `auth/user-info` 与 `auth/menus` 获取。

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 401 | 用户名或密码错误 | 用户名不存在或密码不匹配 |
  | 403 | 账号已被禁用，请联系管理员 | 账号状态 `status === 0`（禁用） |

### logout — 退出登录

- `POST /api/auth/logout`
- 使用页面：src/layouts/components/Navbar.vue（顶部导航退出按钮）、src/views/profile/index.vue（修改密码成功后强制重新登录）；均经 `src/stores/modules/user.ts` 的 `logout()` 调用
- 权限：需登录（携带 Token）
- 请求参数：无
- 响应 data：`null`
- 错误情况：无特殊业务错误。前端将该请求标记为 `silent`，且无论成败都会清空本地登录态，后端应保证 Token 失效

### getUserInfo — 获取当前登录用户信息、权限点、角色

- `GET /api/auth/user-info`
- 使用页面：全局认证（`src/router/guard.ts` 路由守卫经 `src/stores/modules/user.ts` 的 `fetchProfile()` 调用）；`src/views/profile/index.vue`（个人中心展示用户信息，数据同样来自本接口）
- 权限：需登录（无额外权限点要求）
- 请求参数：无
- 响应 data（前端类型 `UserProfile`）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | user | object | 当前管理员基本信息，结构见下表 |
  | permissions | string[] | 权限点集合（角色权限并集去重）。超级管理员为 `['*']`；`*` 表示拥有全部权限。前端按钮级权限（`hasPermission`）与路由级权限（`meta.permissions`）均以此判断 |
  | roles | string[] | 角色编码数组，如 `['admin']`、`['editor']`；个人中心「角色」栏直接展示该编码 |

  `user` 对象字段（mock `toVoUser` 实际返回）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 管理员 ID |
  | username | string | 登录名 |
  | nickname | string | 昵称；前端顶栏/个人中心优先展示昵称 |
  | mobile | string | 手机号（管理员手机号，未脱敏） |
  | email | string | 邮箱 |
  | gender | number | 性别：0 未知 / 1 男 / 2 女 |
  | status | number | 账号状态：0 禁用 / 1 正常 |
  | deptId | number | 部门 ID |
  | deptName | string | 部门名称（后端按 deptId 联查返回） |
  | remark | string | 备注 |
  | createTime | string | 创建时间（yyyy-MM-dd HH:mm:ss） |
  | updateTime | string | 更新时间 |
  | avatar | string | 头像地址。mock 未返回（前端 `UserInfo.avatar` 为可选，个人中心头像回退为昵称首字），真实后端如支持请返回，**(待确认)** |

- 错误情况：无特殊业务错误；未携带/携带失效 Token 时按全局约定返回 `401`（mock 文案「登录状态已过期，请重新登录」）

### getMenus — 获取当前用户可见菜单树

- `GET /api/auth/menus`
- 使用页面：全局认证（`src/stores/modules/permission.ts` 的 `generateRoutes()` 在路由守卫中调用，用于渲染侧边栏并注册动态路由）
- 权限：需登录（无额外权限点要求）
- 请求参数：无
- 响应 data：菜单树数组 `MenuNode[]`（后端已按当前账号角色过滤，仅返回可见节点），节点结构：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 菜单 ID（如用户管理模块为 250~255） |
  | parentId | number | 父菜单 ID，顶级为 0 |
  | name | string | 路由名（唯一），如 `UserMgmt`、`UserList` |
  | path | string | 路由路径；顶级为绝对路径（`/user`），子级为相对路径（`list`） |
  | component | string | 组件路径（仅 `type === 'menu'` 时有值），如 `user/list/index` |
  | title | string | 菜单标题（侧边栏展示） |
  | icon | string | 图标名（Element Plus 图标组件名），顶级/目录节点才有 |
  | sort | number | 排序号，树内按升序排列 |
  | type | string | `directory`（目录）/ `menu`（菜单页面）/ `button`（按钮权限） |
  | visible | boolean | 是否在侧边栏显示（如用户详情 252 为 `false`，仅作路由） |
  | keepAlive | boolean | 页面是否缓存 |
  | children | MenuNode[] | 子菜单；叶子节点该字段缺省 |

  过滤规则：admin 返回全部菜单；其他角色仅返回其角色分配（`menuIds`）内的节点，`button` 类型节点由角色分配决定按钮权限。

- 错误情况：无特殊业务错误；Token 失效时返回全局 `401`

### changePassword — 修改当前登录用户密码

- `POST /api/auth/password`
- 使用页面：src/views/profile/index.vue（个人中心「修改密码」卡片）
- 权限：需登录（无额外权限点要求）。**本接口与个人中心模块共用**（页面归属个人中心，API 函数位于 `src/api/modules/auth.ts`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | oldPassword | string | 是 | 原密码 |
  | newPassword | string | 是 | 新密码；前端校验 6~32 位且不与原密码相同，后端至少需校验「长度 ≥ 6」 |

- 响应 data：`null`
- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 400 | 原密码不正确 | oldPassword 与库中不一致 |
  | 400 | 新密码长度不能少于 6 位 | newPassword 长度 < 6 |

  前端行为：修改成功后弹出「密码修改成功，请重新登录」并立即调用 `auth/logout` 清空登录态跳转登录页。
