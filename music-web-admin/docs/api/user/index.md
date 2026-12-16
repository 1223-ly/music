# 用户管理（C 端用户）接口契约

> 对应前端模块：`src/views/user/`；前端 API 文件：`src/api/modules/user.ts`

全局约定见 [README](../README.md)。

## 模块说明

管理平台 C 端用户（音乐 App 终端用户）的账号治理，注意与「系统管理」的**管理员账号（SysUser）**完全区分。前端页面与菜单（菜单 id 250~255）：

| 菜单 id | 页面 | 路径 |
| --- | --- | --- |
| 250 | 用户管理（目录） | /user |
| 251 | 用户列表 | src/views/user/list/index.vue |
| 252 | 用户详情（隐藏菜单，列表跳转 /user/detail?id=xx） | src/views/user/detail/index.vue |
| 253 | 用户分群 | src/views/user/segments/index.vue |
| 254 | 封禁记录 | src/views/user/bans/index.vue |
| 255 | 申诉记录 | src/views/user/appeals/index.vue |

**权限点**（由登录接口 `auth/user-info` 返回，见 [登录认证文档](../login/index.md)）：

| 权限点 | 能力 |
| --- | --- |
| user:view | 查看：列表 / 详情 / 行为 / 记录 / 分群统计 |
| user:operate | 状态操作：启禁用 / 封禁 / 解封 / 标签 / 批量 / 申诉处理 |
| user:export | 导出用户数据 |
| user:mobile:plain | 查看明文手机号 / 明文导出（单独审计） |

mock 内置 editor 角色仅有 `user:view`，无操作权限。mock 前端路由 /user 未配置 `meta.permissions`（页面级由菜单控制），接口级权限以后端校验为准。

**数据范围**：mock 模拟「部门/区域数据范围」——非全量角色仅可见 north 区用户；受影响接口的响应带 `partialData` 标记或直接过滤并返回 403（详情）。真实后端按自身数据范围模型实现。

**枚举约定**（定义见 `src/views/user/constants.ts`，与 mock 字典一致）：

- 账号状态 `status`：1 正常 / 2 禁用 / 3 封禁 / 4 已注销
- 封禁原因 `reasonCode`：play_fraud 恶意刷播放 / illegal_comment 发布违规评论 / abnormal_register 异常注册 / other 其他
- 封禁期限 `durationType`：7d / 30d / 90d / permanent / custom
- 分群 key：new_user（注册≤7天）/ old_user（注册>30天）/ high_active（≤3天内有登录）/ normal_active（≤30天内有登录）/ silent（30天未登录）/ lost（90天未登录）/ high_play（日均播放≥20次）/ high_comment（日均评论≥5条）/ has_report（有举报记录）
- 风险标记 `risks[].type`：abnormal_register / play_fraud / malicious_comment / abnormal_login
- 封禁记录状态：active 生效中 / expired 已到期（系统自动解封）/ unbanned 已解封（人工）
- 申诉状态：pending 待处理 / approved 已通过 / rejected 已驳回

---

## 一、用户列表与详情

### retrieve — 分页查询用户列表

- `GET /api/user/retrieve`
- 使用页面：src/views/user/list/index.vue
- 权限：user:view（403 文案「没有查看用户的权限」）
- 请求参数（query，均可选；`pageNum/pageSize/sortField/sortOrder` 为全局分页约定）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | string | 否 | 用户 ID，精确或模糊匹配（包含匹配） |
  | nickname | string | 否 | 昵称，不区分大小写模糊匹配 |
  | mobileLast4 | string | 否 | 手机号后四位精确匹配（后端只返回脱敏号，故按尾号查） |
  | registerStart | string | 否 | 注册日期起（yyyy-MM-dd，含当天 00:00:00 起） |
  | registerEnd | string | 否 | 注册日期止（yyyy-MM-dd，含当天 23:59:59 止） |
  | status | number | 否 | 账号状态 1/2/3/4，见枚举约定 |
  | segment | string | 否 | 分群 key，见枚举约定 |
  | riskType | string | 否 | 风险类型，见枚举约定 |
  | pageNum | number | 否 | 页码，默认 1 |
  | pageSize | number | 否 | 每页条数，默认 10，上限 100 |
  | sortField | string | 否 | 排序字段，默认 registerTime |
  | sortOrder | string | 否 | ASC / DESC，默认 DESC |

- 响应 data（`PageResult` 扩展）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list | UserListItem[] | 当前页用户行，结构见下表 |
  | total | number | 总条数 |
  | partialData | boolean | 数据范围权限生效标记：true 表示当前管理员仅能看到部分范围用户（前端列表顶部提示「部分数据视图」） |

  `UserListItem` 字段（手机号由后端脱敏）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 用户 ID |
  | nickname | string | 昵称 |
  | mobile | string | 脱敏手机号，格式 `138****1234` |
  | status | number | 账号状态 1/2/3/4 |
  | registerTime | string | 注册时间（yyyy-MM-dd HH:mm:ss） |
  | lastLoginTime | string | 最近登录时间 |
  | tags | string[] | 运营标签 |
  | segments | string[] | 命中的分群 key 列表（后端按规则实时计算） |
  | risks | Array | 风险标记：`{ type, count 触发次数, lastTime 最近触发时间 }`，空数组为无风险 |
  | banEndTime | string \| null | 封禁到期时间；null 表示未封禁或永久封禁 |

- 错误情况：无特殊业务错误（仅权限 403 / 未登录 401）

### detail — 用户详情（基础资料）

- `GET /api/user/detail/{id}`
- 使用页面：src/views/user/detail/index.vue
- 权限：user:view（403「没有查看用户的权限」）
- 请求参数（path）：`id` — 用户 ID
- 响应 data（`UserDetail`）：`UserListItem` 全部字段，另加：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | avatar | string | 头像地址，可为空串 |
  | banReasonLabel | string \| null | 当前生效封禁的原因文案（如「恶意刷播放」）；未封禁为 null |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 用户不存在 | id 无效 |
  | 403 | 没有查看该用户的权限（数据范围限制） | 目标用户不在当前管理员数据范围内 |

### behaviors — 行为概览

- `GET /api/user/{id}/behaviors`
- 使用页面：src/views/user/components/BehaviorOverview.vue（嵌在用户详情页）
- 权限：user:view（403「没有查看用户的权限」）
- 请求参数（path + query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | days | number | 否 | 统计天数，支持 7/30/90；越界收敛到 7~90，默认 30 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | days | number | 实际统计天数 |
  | playCount | number | 播放次数合计 |
  | favoriteCount | number | 收藏次数合计 |
  | commentCount | number | 评论次数合计 |
  | reportCount | number | 举报他人次数 |
  | reportedCount | number | 被举报次数 |
  | trend | Array | 按日趋势：`{ date(MM-dd), plays, favorites, comments }`，长度 = days |
  | scopeNote | string | 统计口径说明（前端 tooltip 原样展示） |
  | freshness | string | 数据更新频率：realtime 实时 / hourly 小时 / t1 T+1 |
  | updateTime | string | 数据更新时间 |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 用户不存在 | id 无效 |

---

## 二、账号状态操作

### updateStatus — 启用 / 禁用

- `PUT /api/user/{id}/status`
- 使用页面：src/views/user/list/index.vue、src/views/user/detail/index.vue
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（path + body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | status | number | 是 | 目标状态：1 启用 / 2 禁用 |
  | reason | string | 是 | 操作原因（入审计日志） |

- 响应 data：`null`
- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 用户不存在 | id 无效 |
  | 400 | 操作原因必填 | reason 为空 |
  | 400 | 当前状态不允许该操作 | 状态机仅允许 正常(1)⇄禁用(2)；封禁/注销账号需先解封 |

### ban — 封禁

- `POST /api/user/{id}/ban`
- 使用页面：src/views/user/components/BanDialog.vue（用户列表页、用户详情页的封禁弹窗）
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（path + body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | reasonCode | string | 是 | 封禁原因编码，见枚举约定 |
  | durationType | string | 是 | 期限类型：7d/30d/90d/permanent/custom |
  | endTime | string \| null | durationType=custom 时必填 | 自定义到期时间（yyyy-MM-dd HH:mm:ss），必须晚于当前时间；其余期限由后端按天数推算 |
  | remark | string | 否 | 备注 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | endTime | string \| null | 实际封禁到期时间（custom 为传入值，7d/30d/90d 为后端推算值，permanent 为 null） |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 用户不存在 | id 无效 |
  | 400 | 请选择封禁原因 | reasonCode 不在字典内 |
  | 400 | 该用户已在封禁中，到期时间 {endTime \| 永久} | 重复封禁检测，message 携带当前到期时间 |
  | 400 | 已注销账号不可操作 | status = 4 |
  | 400 | 自定义到期时间必须晚于当前时间 | durationType=custom 且 endTime 非法 |
  | 400 | 请选择封禁期限 | durationType 不合法 |

  成功后后端落封禁记录（status=active）并写操作日志；到期自动解封由后端定时任务触发（mock 在读取路径上懒触发）。

### unban — 解封

- `POST /api/user/{id}/unban`
- 使用页面：src/views/user/components/UnbanDialog.vue（用户列表页、用户详情页的解封弹窗）
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（path + body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | reason | string | 是 | 解封原因（必填，入审计日志） |

- 响应 data：`null`
- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 用户不存在 | id 无效 |
  | 400 | 解封原因必填 | reason 为空 |
  | 400 | 该用户不在封禁中 | status ≠ 3 |

  成功后关联的 active 封禁记录变为 unbanned（记录解封人与时间）并写操作日志。

---

## 三、封禁记录与申诉

### banRecords — 封禁记录分页查询

- `GET /api/user/ban-records`
- 使用页面：src/views/user/bans/index.vue、src/views/user/detail/index.vue（详情页「封禁记录」Tab）
- 权限：user:view（403「没有查看用户的权限」）
- 请求参数（query，均可选；分页参数同全局约定，默认按 startTime DESC 排序）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | userId | number | 否 | 传则为该用户记录（详情页 Tab），不传为全局列表（封禁记录页） |
  | status | string | 否 | 记录状态：active / expired / unbanned |
  | pageNum / pageSize / sortField / sortOrder | - | 否 | 全局分页排序参数 |

- 响应 data：`PageResult<BanRecord>`：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list[].id | number | 记录 ID |
  | list[].userId | number | 用户 ID |
  | list[].userNickname | string | 用户昵称（后端联查，用户已删除时回退「用户{id}」） |
  | list[].reasonCode | string | 封禁原因编码 |
  | list[].reasonLabel | string | 封禁原因文案（后端按字典翻译，未知编码回退「其他」） |
  | list[].operator | string | 操作人（管理员名） |
  | list[].startTime | string | 封禁开始时间 |
  | list[].endTime | string \| null | 到期时间，null 表示永久 |
  | list[].status | string | active / expired / unbanned |
  | list[].unbannedBy | string \| null | 解封人：管理员名或「系统自动解封」 |
  | list[].unbannedTime | string \| null | 解封时间 |
  | list[].remark | string | 备注 |
  | total | number | 总条数 |

  后端行为：查询时批量检查 active 记录，到期自动解封（status → expired，unbannedBy = 「系统自动解封」），保证列表状态准确。

- 错误情况：无特殊业务错误

### appeals — 申诉记录分页查询

- `GET /api/user/appeals`
- 使用页面：src/views/user/appeals/index.vue、src/views/user/detail/index.vue（详情页「申诉记录」Tab）
- 权限：user:view（403「没有查看用户的权限」）
- 请求参数（query，均可选；固定按 submitTime DESC 排序）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | userId | number | 否 | 传则为该用户申诉，不传为全局列表 |
  | status | string | 否 | pending / approved / rejected |
  | pageNum / pageSize | number | 否 | 全局分页参数 |

- 响应 data：`PageResult<Appeal>`：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list[].id | number | 申诉 ID |
  | list[].userId | number | 用户 ID |
  | list[].userNickname | string | 用户昵称（后端联查） |
  | list[].content | string | 申诉内容 |
  | list[].submitTime | string | 提交时间 |
  | list[].relatedBanId | number \| null | 关联封禁记录 ID |
  | list[].status | string | pending / approved / rejected |
  | list[].handleResult | string \| null | 处理结果：approved / rejected |
  | list[].handleComment | string \| null | 处理说明 |
  | list[].handler | string \| null | 处理人（管理员名） |
  | list[].handleTime | string \| null | 处理时间 |
  | total | number | 总条数 |

- 错误情况：无特殊业务错误

### handleAppeal — 处理申诉

- `POST /api/user/appeals/{id}/handle`
- 使用页面：src/views/user/components/AppealHandleDialog.vue（申诉记录页、用户详情页的处理弹窗）
- 权限：user:operate（403 文案为「没有处理申诉的权限」）
- 请求参数（path + body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 申诉 ID（path） |
  | result | string | 是 | 处理结果：approved 通过 / rejected 驳回 |
  | comment | string | 是 | 处理说明（必填） |
  | unban | boolean | 否 | 通过时是否联动解封；仅当该用户封禁中（status=3）生效，后端二次校验 |

- 响应 data：`null`
- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 申诉不存在 | id 无效 |
  | 400 | 该申诉已处理 | status ≠ pending |
  | 400 | 处理说明必填 | comment 为空 |

  成功后：申诉置为已处理（记录处理人/时间/说明）并写操作日志；`result=approved && unban=true` 且用户封禁中时联动解封（关联封禁记录置 unbanned，另写一条「解封」操作日志）。

---

## 四、操作日志与标签

### logs — 用户操作日志分页查询

- `GET /api/user/{userId}/logs`
- 使用页面：src/views/user/detail/index.vue（详情页「操作日志」Tab）
- 权限：user:view（403「没有查看用户的权限」）
- 请求参数（path + query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | userId | number | 是 | 用户 ID（path） |
  | startTime | string | 否 | 日期 yyyy-MM-dd（含当天 00:00:00 起） |
  | endTime | string | 否 | 日期 yyyy-MM-dd（含当天 23:59:59 止） |
  | pageNum / pageSize | number | 否 | 全局分页参数，固定按 time DESC 排序 |

- 响应 data：`PageResult<UserOpLog>`：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list[].id | number | 日志 ID |
  | list[].userId | number \| null | 关联用户；null 表示全局操作（如导出） |
  | list[].operator | string | 操作人（含「系统」） |
  | list[].action | string | 动作：启用/禁用/封禁/解封/自动解封/打标签/移除标签/批量打标签/批量禁用/导出/明文导出/查看明文手机号/申诉处理 等 |
  | list[].detail | string | 操作明细描述 |
  | list[].reason | string | 操作原因 |
  | list[].result | string | 执行结果（如「成功」） |
  | list[].time | string | 操作时间 |
  | total | number | 总条数 |

- 错误情况：无特殊业务错误

### addTag — 添加用户标签

- `POST /api/user/{id}/tags`
- 使用页面：src/views/user/detail/index.vue
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（path + body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | tag | string | 是 | 标签文本，非空且不可重复 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | tags | string[] | 添加后的完整标签列表 |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 400 | 参数不完整 | 用户不存在或 tag 为空 |
  | 400 | 该标签已存在 | 标签重复 |

### removeTag — 移除用户标签

- `DELETE /api/user/{id}/tags`
- 使用页面：src/views/user/detail/index.vue
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（path + query，DELETE 参数走查询串）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | tag | string | 是 | 要移除的标签文本（query） |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | tags | string[] | 移除后的完整标签列表 |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 400 | 参数不完整 | 用户不存在或 tag 为空 |

---

## 五、批量任务（异步）

### batchTags — 批量打标签（提交任务）

- `POST /api/user/batch/tags`
- 使用页面：src/views/user/components/BatchActionBar.vue（用户列表页顶部批量操作栏）
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 用户 ID 列表，非空 |
  | tags | string[] | 是 | 标签列表，非空；已存在的标签自动跳过 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 ID，用于 batchTask 轮询 |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 400 | 请选择用户并填写标签 | ids 或 tags 为空 |

  失败明细（如「用户不存在」）写入任务结果，可通过 failureFileUrl 下载。

### batchDisable — 批量禁用（提交任务）

- `POST /api/user/batch/disable`
- 使用页面：src/views/user/components/BatchActionBar.vue（用户列表页顶部批量操作栏）
- 权限：user:operate（403「没有用户管理操作的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 用户 ID 列表，非空 |
  | reason | string | 是 | 操作原因（必填，入审计日志） |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 ID |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 400 | 请选择要禁用的用户 | ids 为空 |
  | 400 | 操作原因必填 | reason 为空 |

  已是禁用（「已是禁用状态」）或已注销（「账号已注销」）的用户计入失败明细，不中断整体任务。

### batchTask — 轮询批量任务状态

- `GET /api/user/batch/task/{taskId}`
- 使用页面：src/views/user/components/BatchActionBar.vue（提交批量任务后轮询进度）
- 权限：需登录（mock 未校验额外权限点）
- 请求参数（path）：`taskId` — batchTags/batchDisable 返回的任务 ID
- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 ID |
  | status | string | processing 处理中 / success 成功 / failed 失败 |
  | progress | number | 进度 0~100 |
  | successCount | number | 成功数（processing 阶段为 0） |
  | failCount | number | 失败数（processing 阶段为 0） |
  | failureFileUrl | string \| null | 失败明细下载地址，无失败为 null |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 任务不存在 | taskId 无效或已过期 |

---

## 六、数据导出与敏感信息

### exportUsers — 提交用户数据导出任务

- `POST /api/user/export`
- 使用页面：src/views/user/list/index.vue、src/views/user/components/BatchActionBar.vue
- 权限：user:export（403「没有导出用户的权限」）；`plain=true` 时另需 user:mobile:plain（403「没有明文导出权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | query | object | 否 | 当前列表筛选条件（`UserListQuery` 去掉分页/排序字段），用于审计日志记录导出范围；选中行导出时可空 |
  | plain | boolean | 否 | 是否明文导出手机号（默认 false 脱敏）；明文导出单独审计 |
  | ids | number[] | 否 | 选中行的用户 ID；传则按选中导出，否则按 query 筛选导出 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 导出任务 ID，用于 exportTask 轮询 |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 403 | 没有导出用户的权限 | 缺 user:export |
  | 403 | 没有明文导出权限 | plain=true 且缺 user:mobile:plain |

### exportTask — 轮询导出任务状态

- `GET /api/user/export/task/{taskId}`
- 使用页面：src/views/user/list/index.vue、src/views/user/components/BatchActionBar.vue
- 权限：需登录（mock 未校验额外权限点）
- 请求参数（path）：`taskId` — exportUsers 返回的任务 ID
- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 ID |
  | status | string | processing / success / failed |
  | progress | number | 进度 0~100 |
  | fileUrl | string \| null | 导出文件下载地址，完成后返回 |
  | failureReason | string \| null | 失败原因，成功为 null |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 任务不存在 | taskId 无效或已过期 |

### plaintextMobile — 查看明文手机号

- `POST /api/user/{id}/mobile-plain`
- 使用页面：src/views/user/detail/index.vue
- 权限：user:mobile:plain（403「没有查看明文手机号的权限」）；后端必须记录审计日志（操作人、时间、原因）
- 请求参数（path + body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 用户 ID（path） |
  | reason | string | 否 | 查看原因，入审计日志；缺省记「未填写」 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | mobile | string | 明文手机号（仅本接口返回明文；列表/详情中的 mobile 始终为脱敏值 `138****1234`） |

- 错误情况：

  | code | message | 说明 |
  | --- | --- | --- |
  | 404 | 用户不存在 | id 无效 |
  | 403 | 没有查看明文手机号的权限 | 缺 user:mobile:plain |

---

## 七、分群统计

### segmentStats — 分群统计（分群页卡片数量）

- `GET /api/user/segments/stats`
- 使用页面：src/views/user/segments/index.vue
- 权限：user:view（403「没有查看用户的权限」）
- 请求参数：无
- 响应 data：`SegmentStat[]` 数组：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | [].key | string | 分群 key，见枚举约定（前端按 SEGMENTS 字典翻译为卡片标题） |
  | [].count | number | 该分群用户数（按当前管理员数据范围内用户统计） |

  仅返回当前命中的分群（count 可为 0 的固定枚举是否返回 **(待确认)**；mock 仅返回命中的 key）。

- 错误情况：无特殊业务错误

---

## 附：user.ts 中未被任何页面调用的函数

无——`src/api/modules/user.ts` 导出的 19 个接口函数全部被用户管理页面/组件调用，无「前端暂未调用」项。
