# 系统管理接口契约

> 对应前端模块 `src/views/system/`（管理员账号、角色、菜单三套页面），前端 API 文件为 `src/api/modules/system/user.ts`、`role.ts`、`menu.ts`。

全局约定见 [README](../README.md)。

## 与「用户管理（C 端用户）」的区分

本文档描述的是**系统管理**模块的管理员账号（后台运营/管理人员账号），页面路径 `src/views/system/user/`，接口前缀 `system/users`。

C 端用户管理（App 注册用户，页面 `src/views/user/`，接口前缀 `user/users`，前端 API 同在 `src/api/modules/user.ts`）**另见 [用户管理文档](../user/index.md)**，两者是完全独立的数据与权限体系，请勿混淆。

## 模块概览

| 分组 | 页面 | API 文件 | 接口数 |
| --- | --- | --- | --- |
| 管理员用户 | `src/views/system/user/index.vue` | `src/api/modules/system/user.ts` | 7 |
| 角色 | `src/views/system/role/index.vue` | `src/api/modules/system/role.ts` | 5 |
| 菜单 | `src/views/system/menu/index.vue` | `src/api/modules/system/menu.ts` | 4 |

通用字典约定（前端常量 `src/constants/`）：

- `status`：`1` 启用、`0` 禁用。
- `gender`：`1` 男、`2` 女、`0` 未知。
- `dataScope`（数据范围）：`1` 全部数据、`2` 本部门及以下、`3` 本部门、`4` 仅本人。真正的数据过滤由后端在 SQL 层完成，前端只负责选择与展示。
- `menu.type`：`directory` 目录、`menu` 菜单、`button` 按钮；按钮不参与路由，仅用于按钮级权限分配。
- 时间字段格式：`yyyy-MM-dd HH:mm:ss` 字符串。

---

## 一、管理员用户

### retrieve — 分页查询管理员列表

- `GET /api/system/users`
- 使用页面：src/views/system/user/index.vue
- 权限：`system:user:list`（mock：403「没有查看用户的权限」）
- 请求参数（query，含 PageQuery）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | pageNum | number | 否 | 页码，默认 1 |
  | pageSize | number | 否 | 每页条数，默认 10，上限 100（mock 强制 `Math.min(100)`） |
  | username | string | 否 | 模糊搜索：匹配**用户名或昵称**（不区分大小写，前后去空格） |
  | status | number | 否 | 状态筛选：`1` 启用 / `0` 禁用；空或空串表示全部 |
  | createTimeStart | string | 否 | 注册时间范围起始 `yyyy-MM-dd`（闭区间，含当天 00:00:00 起）；数据总览"今日新增用户"下钻时携带 |
  | createTimeEnd | string | 否 | 注册时间范围结束 `yyyy-MM-dd`（闭区间，含当天 23:59:59 止） |
  | sortField | string | 否 | 排序字段，前端可排序列为 `username`、`createTime` |
  | sortOrder | string | 否 | `ASC` / `DESC` |

- 响应 data：`PageResult<SysUser>`

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list | SysUser[] | 当前页管理员列表，字段如下 |
  | total | number | 总条数 |

  `SysUser`（mock `toVoUser` 实际返回，不含 password）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 用户 ID |
  | username | string | 登录用户名，唯一 |
  | nickname | string | 昵称（显示名称） |
  | mobile | string | 手机号，可为空串 |
  | email | string | 邮箱，可为空串 |
  | gender | number | `1` 男 / `2` 女 / `0` 未知 |
  | status | number | `1` 启用 / `0` 禁用 |
  | deptId | number | 所属部门 ID，`0` 表示未分配 |
  | deptName | string | 部门名称（后端按 deptId 关联出，未分配为空串） |
  | remark | string | 备注 |
  | createTime | string | 创建时间 `yyyy-MM-dd HH:mm:ss` |
  | updateTime | string | 更新时间 `yyyy-MM-dd HH:mm:ss`（mock 中与 createTime 相同，待确认） |

- 错误情况：`403`「没有查看用户的权限」。

### detail — 查询管理员详情

- `GET /api/system/users/{id}`
- 使用页面：无页面直接调用（前端 API 文件已定义，预留）。
- 权限：仅要求登录（mock 未校验权限点，待确认）。
- 请求参数：路径 `id`（number，用户 ID）。
- 响应 data：`SysUser`，字段同上表（列表的 `SysUser`）。
- 错误情况：`404`「用户不存在」。

### save — 新增管理员

- `POST /api/system/users`
- 使用页面：src/views/system/user/index.vue（新增用户弹窗）
- 权限：`system:user:add`（mock：403「没有新增用户的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | username | string | 是 | 登录名，唯一；前端校验：字母开头，3~20 位字母/数字/下划线。**后端必须校验唯一性** |
  | nickname | string | 是 | 昵称 |
  | password | string | 是（新增时） | 初始密码，前端校验 6~32 位；mock 缺省时兜底为 `123456`（后端应改为必填/加密存储，待确认） |
  | mobile | string | 否 | 手机号（前端校验格式） |
  | email | string | 否 | 邮箱（前端校验格式） |
  | gender | number | 否 | `1`/`2`/`0`，默认 `0` |
  | status | number | 否 | `1` 启用 / `0` 禁用，默认 `1` |
  | deptId | number | 否 | 所属部门 ID，默认 `0`（未分配） |
  | remark | string | 否 | 备注 |

- 响应 data：`null`（成功即可）。
- 错误情况：
  - `403`「没有新增用户的权限」
  - `409`「用户名「xxx」已存在」

### update — 修改管理员

- `PUT /api/system/users/{id}`
- 使用页面：src/views/system/user/index.vue（编辑用户弹窗）
- 权限：`system:user:edit`（mock：403「没有编辑用户的权限」）
- 请求参数（body；路径 id 与 body.id 一致）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID |
  | username | string | - | 不可修改（前端编辑弹窗禁用，mock 忽略该字段） |
  | nickname | string | 否 | 昵称 |
  | mobile | string | 否 | 手机号（注意：mock 中缺省会被覆盖为空串，后端建议按"传了才更新"处理，待确认） |
  | email | string | 否 | 邮箱（同上） |
  | gender | number | 否 | 性别 |
  | status | number | 否 | 状态 |
  | deptId | number | 否 | 所属部门 ID |
  | remark | string | 否 | 备注（同 mobile，缺省覆盖为空串） |
  | password | string | - | 编辑表单不提交，mock 忽略；后端如需支持改密请另行约定（待确认） |

- 响应 data：`null`。
- 错误情况：`403`「没有编辑用户的权限」、`404`「用户不存在」。

### remove — 批量删除管理员

- `DELETE /api/system/users?ids=1,2,3`
- 使用页面：src/views/system/user/index.vue（单行删除 + 批量删除）
- 权限：`system:user:remove`（mock：403「没有删除用户的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | string | 是 | 用户 ID，逗号分隔（前端由 `number[]` join 生成） |

- 响应 data：`null`。不存在的 ID 静默忽略。
- 错误情况：`403`「没有删除用户的权限」、`400`「不能删除当前登录账号」（ids 中包含当前登录用户时；前端也做了禁用拦截）。

### updateStatus — 启用 / 禁用管理员

- `PUT /api/system/users/{id}/status`
- 使用页面：src/views/system/user/index.vue（状态开关 / 启用禁用按钮）
- 权限：`system:user:edit`（mock：403「没有修改用户状态的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | status | number | 是 | 目标状态：`1` 启用 / `0` 禁用 |

- 响应 data：`null`。
- 错误情况：`403`「没有修改用户状态的权限」、`404`「用户不存在」。
- 说明：前端对"当前登录账号自己"禁用了该操作（UI 层拦截），后端建议同样禁止自禁用（待确认）。

### getDeptTree — 部门树

- `GET /api/system/depts/tree`
- 使用页面：src/views/system/user/index.vue（新增/编辑弹窗"所属部门"树选择）
- 权限：仅要求登录（mock 未校验权限点）。
- 请求参数：无。
- 响应 data：部门树 `SysDept[]`（parentId=0 的为根节点，子级挂在 `children`，叶子节点 `children` 可缺省）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 部门 ID |
  | parentId | number | 父部门 ID，根为 `0` |
  | name | string | 部门名称（如"技术部"、"前端组"） |
  | sort | number | 排序号 |
  | status | number | `1` 启用 / `0` 禁用 |
  | children | SysDept[] | 子部门（可选，无子级时不返回） |

- 错误情况：无特殊业务错误。

---

## 二、角色

### retrieve — 查询角色列表

- `GET /api/system/roles`
- 使用页面：src/views/system/role/index.vue
- 权限：`system:user:list`（mock 复用该权限点，403「没有查看角色的权限」；待确认是否应为独立权限）
- 请求参数：无（**非分页**，全量数组返回）。
- 响应 data：`SysRole[]`：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 角色 ID |
  | name | string | 角色名称（如"超级管理员"、"内容编辑"） |
  | code | string | 角色编码，唯一；内置超管固定为 `admin` |
  | sort | number | 排序号 |
  | status | number | `1` 启用 / `0` 禁用 |
  | dataScope | number | 数据范围：`1` 全部 / `2` 本部门及以下 / `3` 本部门 / `4` 仅本人 |
  | remark | string | 备注 |
  | menuIds | number[] | 角色关联的菜单/按钮 ID 集合（含勾选与半选父级） |
  | createTime | string | 创建时间 `yyyy-MM-dd HH:mm:ss` |

- 错误情况：`403`「没有查看角色的权限」。

### detail — 查询角色详情

- `GET /api/system/roles/{id}`
- 使用页面：无页面直接调用（前端 API 文件已定义，预留）。
- 权限：仅要求登录（mock 未校验权限点，待确认）。
- 请求参数：路径 `id`（number，角色 ID）。
- 响应 data：`SysRole`，字段同上表。
- 错误情况：`404`「角色不存在」。

### save — 新增角色

- `POST /api/system/roles`
- 使用页面：src/views/system/role/index.vue（新增角色弹窗，含菜单权限树勾选）
- 权限：`system:role:add`（mock：403「没有新增角色的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 是 | 角色名称 |
  | code | string | 是 | 角色编码，唯一；前端校验：字母开头，仅含字母/数字/下划线。**后端必须校验唯一性** |
  | sort | number | 否 | 排序号，默认 `0`（前端 0~999） |
  | status | number | 否 | 默认 `1` 启用 |
  | dataScope | number | 否 | 数据范围，默认 `1`（全部数据） |
  | remark | string | 否 | 备注 |
  | menuIds | number[] | 否 | 分配的菜单/按钮 ID 集合（前端提交：全选叶子 + 半选父级），默认 `[]` |

- 响应 data：`null`。
- 错误情况：
  - `403`「没有新增角色的权限」
  - `409`「角色编码「xxx」已存在」

### update — 修改角色（含权限分配）

- `PUT /api/system/roles/{id}`
- 使用页面：src/views/system/role/index.vue（编辑角色弹窗，重新勾选权限树后整体提交）
- 权限：`system:role:edit`（mock：403「没有编辑角色的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 角色 ID |
  | name | string | 否 | 角色名称 |
  | code | string | - | 不可修改（mock 忽略；前端对 `admin` 角色禁用该输入框） |
  | sort | number | 否 | 排序号 |
  | status | number | 否 | 状态 |
  | dataScope | number | 否 | 数据范围 |
  | remark | string | 否 | 备注 |
  | menuIds | number[] | 否 | 最终权限集合（全量覆盖式提交） |

- 响应 data：`null`。
- 错误情况：`403`「没有编辑角色的权限」、`404`「角色不存在」。
- 说明：内置角色 `code === 'admin'` 前端不限制编辑（可改名称/权限），仅编码不可改，后端需按此约定（待确认）。

### remove — 批量删除角色

- `DELETE /api/system/roles?ids=1,2,3`
- 使用页面：src/views/system/role/index.vue（单行删除）
- 权限：`system:role:remove`（mock：403「没有删除角色的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | string | 是 | 角色 ID，逗号分隔 |

- 响应 data：`null`。
- 错误情况：`403`「没有删除角色的权限」。
- 说明：内置角色 `code === 'admin'` **不可删除**——mock 中对 admin 角色静默跳过（不报错），前端通过禁用按钮拦截；后端建议返回明确错误码（如 `400`「内置角色不允许删除」），待确认。

### getMenuTree — 角色可分配的菜单权限树

- `GET /api/system/menus`
- 使用页面：src/views/system/role/index.vue（权限分配树数据源）
- 权限：仅要求登录（mock 未校验权限点，待确认）。
- 请求参数：无。
- 响应 data：**完整菜单树**（含按钮节点），结构与菜单模块的 `GET /api/system/menus` 完全一致，见下文 [retrieve（菜单树）](#retrieve--菜单树)。
- 错误情况：无特殊业务错误。
- 说明：该端点与菜单管理页共用；`src/api/modules/system/role.ts` 的 `getMenuTree()` 与 `src/api/modules/system/menu.ts` 的 `retrieve()` 调用同一 URL。前端权限树以 `title` 为节点文案、`id` 为 node-key。

---

## 三、菜单

### retrieve — 菜单树

- `GET /api/system/menus`
- 使用页面：src/views/system/menu/index.vue（树形表格）；src/views/system/role/index.vue（权限分配树）
- 权限：仅要求登录（mock 未校验权限点，待确认）。
- 请求参数：无。
- 响应 data：`SysMenu[]` 树形数组（parentId=0 为根，子级挂 `children` 并按 `sort` 升序排序；叶子节点 `children` 缺省）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 菜单 ID |
  | parentId | number | 上级节点 ID，根为 `0` |
  | name | string | 路由名称，非按钮节点唯一（如 `SystemUser`）；按钮节点该字段可为空。需与前端页面组件 `name` 一致以支持 KeepAlive 缓存 |
  | path | string | 路由路径（可选）：目录以 `/` 开头，子级为相对路径；按钮无 |
  | component | string | 视图组件路径（可选）：相对 `src/views`，如 `system/user/index`；仅菜单类型有 |
  | title | string | 显示标题（侧边栏 / 面包屑） |
  | icon | string | 菜单图标名（可选） |
  | sort | number | 排序号 |
  | type | string | `directory` 目录 / `menu` 菜单 / `button` 按钮 |
  | permission | string | 权限标识（可选），如 `system:user:add`，主要在按钮类型上 |
  | visible | boolean | 是否在侧边栏显示 |
  | keepAlive | boolean | 是否缓存页面（仅菜单类型有意义） |
  | activeMenu | string | 隐藏页在侧边栏高亮的菜单路径（可选） |
  | children | SysMenu[] | 子节点（可选） |

- 错误情况：无特殊业务错误。

### save — 新增菜单

- `POST /api/system/menus`
- 使用页面：src/views/system/menu/index.vue（新增菜单弹窗 / "添加子项"）
- 权限：`system:menu:add`（mock：403「没有新增菜单的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | parentId | number | 是 | 上级节点 ID，`0` 为根 |
  | name | string | 非 button 时必填 | 路由名称，非按钮类型下唯一；**后端必须校验唯一性** |
  | path | string | 非 button 时必填 | 路由路径 |
  | component | string | type=menu 时必填 | 视图组件路径 |
  | title | string | 是 | 显示标题 |
  | icon | string | 否 | 图标名 |
  | sort | number | 否 | 排序号，默认 `0` |
  | type | string | 是 | `directory` / `menu` / `button`，mock 默认 `menu` |
  | permission | string | button 时必填 | 权限标识，前端校验格式 `模块:资源:动作`（如 `system:user:add`） |
  | visible | boolean | 否 | 是否可见，默认 `true` |
  | keepAlive | boolean | 否 | 是否缓存，默认 `false` |
  | activeMenu | string | 否 | 高亮菜单路径 |

- 响应 data：`null`。
- 错误情况：
  - `403`「没有新增菜单的权限」
  - `409`「路由名称「xxx」已存在」（与已有非按钮节点重名时）

### update — 修改菜单

- `PUT /api/system/menus/{id}`
- 使用页面：src/views/system/menu/index.vue（编辑弹窗）
- 权限：`system:menu:edit`（mock：403「没有编辑菜单的权限」）
- 请求参数（body）：字段同新增；注意 mock 实际只更新以下字段，其余（`name`/`path`/`component`/`type`）被忽略——前端编辑弹窗也将 `type`、上级节点设为禁用：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 菜单 ID（路径参数） |
  | parentId | number | 否 | 上级节点（mock 支持，前端编辑时禁用；待确认后端是否允许移动） |
  | title | string | 否 | 显示标题 |
  | icon | string | 否 | 图标名 |
  | sort | number | 否 | 排序号 |
  | permission | string | 否 | 权限标识 |
  | visible | boolean | 否 | 是否可见（mock 中 `!== false`，即缺省按 true 处理） |
  | keepAlive | boolean | 否 | 是否缓存（缺省按 false 处理） |
  | activeMenu | string | 否 | 高亮菜单路径 |

- 响应 data：`null`。
- 错误情况：`403`「没有编辑菜单的权限」、`404`「菜单不存在」。

### remove — 删除菜单

- `DELETE /api/system/menus/{id}`
- 使用页面：src/views/system/menu/index.vue（单行删除）
- 权限：`system:menu:remove`（mock：403「没有删除菜单的权限」）
- 请求参数：路径 `id`（number，菜单 ID）。
- 响应 data：`null`。
- 错误情况：
  - `403`「没有删除菜单的权限」
  - `400`「内置菜单不允许删除」（路由名称为 `System` 或 `Dashboard` 的内置菜单）
- 行为说明（后端需实现同等语义）：
  - **级联删除**：删除目录/菜单时同步删除其全部子孙节点。
  - **权限引用同步**：删除后需从所有角色的 `menuIds` 中移除已删除菜单的 ID，避免角色残留失效权限。
