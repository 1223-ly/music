# 个人中心接口契约

> 对应前端模块：`src/views/profile/`；前端 API 文件：`src/api/modules/auth.ts`（页面展示数据经 `src/stores/modules/user.ts`）

全局约定见 [README](../README.md)。

## 模块说明

个人中心页（`src/views/profile/index.vue`）由两块组成：

1. **个人信息展示**：不调用任何独立接口，直接读取 Pinia `useUserStore().userInfo / roles`，其数据来源于全局认证接口 `auth/user-info`（登录后由路由守卫调用并写入 store）。因此本模块依赖**登录认证模块的 `getUserInfo` 接口**，字段结构以 [登录认证文档](../login/index.md) 为准，此处不重复定义。
2. **修改密码**：调用 `auth/password`。

**与 `src/api/modules/user.ts` 的关系**：该文件虽被本文档约定为共享 API 文件，但个人中心页面**实际未直接调用其中任何函数**（`user.ts` 的接口均为「用户管理·C 端用户」模块使用，契约见 [用户管理文档](../user/index.md)）。个人中心用到的接口均在 `auth.ts` 中，与登录认证模块共用。

## 接口列表

### getUserInfo — 获取当前登录用户信息（个人中心展示数据源）

- `GET /api/auth/user-info`
- 使用页面：src/views/profile/index.vue（经 `src/stores/modules/user.ts` 的 `fetchProfile()` 间接调用；完整契约见 [登录认证文档](../login/index.md)）
- 权限：需登录
- 请求参数：无
- 响应 data：`{ user, permissions, roles }`，个人中心实际消费的字段：

  | 字段 | 类型 | 页面展示 |
  | --- | --- | --- |
  | user.username | string | 「用户名」 |
  | user.nickname | string | 「昵称」及卡片头像下方名称（昵称为空回退 username） |
  | user.deptName | string | 「部门」 |
  | user.mobile | string | 「手机号」 |
  | user.email | string | 「邮箱」 |
  | user.gender | number | 「性别」：0 未知 / 1 男 / 2 女 |
  | user.avatar | string | 卡片头像（mock 未返回，回退昵称首字）**(待确认)** |
  | user.createTime | string | 「注册时间」（页面标签文案） |
  | roles | string[] | 「角色」：角色编码以「、」拼接展示 |

  字段说明与错误情况详见 [登录认证文档 · getUserInfo](../login/index.md)。**本接口与登录认证模块共用。**

- 错误情况：详见 [登录认证文档 · getUserInfo](../login/index.md)（无特殊业务错误）

### changePassword — 修改密码

- `POST /api/auth/password`
- 使用页面：src/views/profile/index.vue
- 权限：需登录。**本接口与登录认证模块共用**
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | oldPassword | string | 是 | 原密码 |
  | newPassword | string | 是 | 新密码；前端校验 6~32 位、不得与原密码相同 |

- 响应 data：`null`
- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 400 | 原密码不正确 | oldPassword 校验失败 |
  | 400 | 新密码长度不能少于 6 位 | newPassword 长度 < 6 |

  前端行为：成功后提示「密码修改成功，请重新登录」，随即调用 `auth/logout`（见下）并跳转登录页。

### logout — 退出登录（修改密码后强制下线）

- `POST /api/auth/logout`
- 使用页面：src/views/profile/index.vue（修改密码成功后调用）；Navbar 退出按钮同样使用
- 权限：需登录
- 请求参数：无
- 响应 data：`null`
- 错误情况：无特殊业务错误。**本接口与登录认证模块共用。**
