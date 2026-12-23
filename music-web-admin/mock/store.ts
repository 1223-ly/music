/** Mock 数据仓储：仅存内存，dev server 重启后恢复初始状态 */

export interface MockUser {
  id: number
  username: string
  nickname: string
  mobile: string
  email: string
  password: string
  gender: number
  status: number
  deptId: number
  remark: string
  createTime: string
  roleCodes: string[]
}

export interface MockDept {
  id: number
  parentId: number
  name: string
  sort: number
  status: number
}

export interface MockRole {
  id: number
  name: string
  code: string
  sort: number
  status: number
  dataScope: number
  /** 指定范围（dataScope=5）时的可见部门 id 集合 */
  deptIds?: number[]
  remark: string
  menuIds: number[]
  createTime: string
}

export interface MockMenu {
  id: number
  parentId: number
  name: string
  path?: string
  component?: string
  title: string
  icon?: string
  sort: number
  type: 'directory' | 'menu' | 'button'
  permission?: string
  visible: boolean
  keepAlive: boolean
  activeMenu?: string
}

// ---------- 部门 ----------
export const depts: MockDept[] = [
  { id: 1, parentId: 0, name: 'MusicSmart 科技', sort: 0, status: 1 },
  { id: 2, parentId: 1, name: '技术部', sort: 1, status: 1 },
  { id: 3, parentId: 1, name: '运营部', sort: 2, status: 1 },
  { id: 4, parentId: 2, name: '前端组', sort: 1, status: 1 },
  { id: 5, parentId: 2, name: '后端组', sort: 2, status: 1 },
  { id: 6, parentId: 3, name: '内容运营组', sort: 1, status: 1 },
]

// ---------- 菜单（管理端完整树）----------
export const menus: MockMenu[] = [
  {
    id: 100,
    parentId: 0,
    name: 'Dashboard',
    path: '/',
    component: 'dashboard/index',
    title: '数据总览',
    icon: 'Odometer',
    sort: 1,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 数据分析：多页分析模块（一级目录）
    id: 500,
    parentId: 0,
    name: 'Analytics',
    path: '/analytics',
    title: '数据分析',
    icon: 'TrendCharts',
    sort: 2,
    type: 'directory',
    visible: true,
    keepAlive: false,
  },
  {
    id: 510,
    parentId: 500,
    name: 'AnalyticsFunnel',
    path: 'funnel',
    component: 'analytics/funnel/index',
    title: '转化漏斗',
    icon: 'Filter',
    sort: 1,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 511,
    parentId: 510,
    name: 'AnalyticsFunnelExport',
    title: '导出漏斗报表',
    sort: 1,
    type: 'button',
    permission: 'analytics:export',
    visible: true,
    keepAlive: false,
  },
  {
    id: 520,
    parentId: 500,
    name: 'AnalyticsPlay',
    path: 'play',
    component: 'analytics/play/index',
    title: '播放分析',
    icon: 'Histogram',
    sort: 2,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 530,
    parentId: 500,
    name: 'AnalyticsUser',
    path: 'user',
    component: 'analytics/user/index',
    title: '用户分析',
    icon: 'User',
    sort: 3,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 540,
    parentId: 500,
    name: 'AnalyticsRetention',
    path: 'retention',
    component: 'analytics/retention/index',
    title: '留存分析',
    icon: 'DataLine',
    sort: 4,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 550,
    parentId: 500,
    name: 'AnalyticsQuality',
    path: 'quality',
    component: 'analytics/quality/index',
    title: '数据质量监控',
    icon: 'Warning',
    sort: 5,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 240,
    parentId: 200,
    name: 'SystemAudit',
    path: 'audit',
    component: 'system/audit/index',
    title: '操作日志',
    icon: 'Document',
    sort: 4,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 241,
    parentId: 240,
    name: 'SystemAuditExport',
    title: '导出日志',
    sort: 1,
    type: 'button',
    permission: 'system:audit:export',
    visible: true,
    keepAlive: false,
  },
  {
    id: 200,
    parentId: 0,
    name: 'System',
    path: '/system',
    title: '系统管理',
    icon: 'Setting',
    sort: 3,
    type: 'directory',
    visible: true,
    keepAlive: false,
  },
  {
    id: 210,
    parentId: 200,
    name: 'SystemUser',
    path: 'user',
    component: 'system/user/index',
    title: '用户管理',
    icon: 'User',
    sort: 1,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 211,
    parentId: 210,
    name: 'SystemUserAdd',
    title: '新增用户',
    sort: 1,
    type: 'button',
    permission: 'system:user:add',
    visible: true,
    keepAlive: false,
  },
  {
    id: 212,
    parentId: 210,
    name: 'SystemUserEdit',
    title: '编辑用户',
    sort: 2,
    type: 'button',
    permission: 'system:user:edit',
    visible: true,
    keepAlive: false,
  },
  {
    id: 213,
    parentId: 210,
    name: 'SystemUserRemove',
    title: '删除用户',
    sort: 3,
    type: 'button',
    permission: 'system:user:remove',
    visible: true,
    keepAlive: false,
  },
  {
    id: 220,
    parentId: 200,
    name: 'SystemRole',
    path: 'role',
    component: 'system/role/index',
    title: '角色管理',
    icon: 'Avatar',
    sort: 2,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 221,
    parentId: 220,
    name: 'SystemRoleAdd',
    title: '新增角色',
    sort: 1,
    type: 'button',
    permission: 'system:role:add',
    visible: true,
    keepAlive: false,
  },
  {
    id: 222,
    parentId: 220,
    name: 'SystemRoleEdit',
    title: '编辑角色',
    sort: 2,
    type: 'button',
    permission: 'system:role:edit',
    visible: true,
    keepAlive: false,
  },
  {
    id: 223,
    parentId: 220,
    name: 'SystemRoleRemove',
    title: '删除角色',
    sort: 3,
    type: 'button',
    permission: 'system:role:remove',
    visible: true,
    keepAlive: false,
  },
  {
    id: 230,
    parentId: 200,
    name: 'SystemMenu',
    path: 'menu',
    component: 'system/menu/index',
    title: '菜单管理',
    icon: 'Menu',
    sort: 3,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 231,
    parentId: 230,
    name: 'SystemMenuAdd',
    title: '新增菜单',
    sort: 1,
    type: 'button',
    permission: 'system:menu:add',
    visible: true,
    keepAlive: false,
  },
  {
    id: 232,
    parentId: 230,
    name: 'SystemMenuEdit',
    title: '编辑菜单',
    sort: 2,
    type: 'button',
    permission: 'system:menu:edit',
    visible: true,
    keepAlive: false,
  },
  {
    id: 233,
    parentId: 230,
    name: 'SystemMenuRemove',
    title: '删除菜单',
    sort: 3,
    type: 'button',
    permission: 'system:menu:remove',
    visible: true,
    keepAlive: false,
  },
  {
    // 系统配置：基础参数 + 运行配置（登录安全策略在此维护），仅 admin 分配
    // 菜单 id 240/241 已被操作日志占用，配置使用 242/243
    id: 242,
    parentId: 200,
    name: 'SystemConfig',
    path: 'config',
    component: 'system/config/index',
    title: '系统配置',
    icon: 'Operation',
    sort: 5,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 243,
    parentId: 242,
    name: 'SystemConfigEdit',
    title: '修改系统配置',
    sort: 1,
    type: 'button',
    permission: 'system:config:edit',
    visible: true,
    keepAlive: false,
  },
  {
    // 系统健康：运维快照（接口异常/消息积压/存储/关键任务），仅 admin 可见（演示菜单级 RBAC）
    id: 244,
    parentId: 200,
    name: 'SystemHealth',
    path: 'health',
    component: 'system/health/index',
    title: '系统健康',
    icon: 'Warning',
    sort: 6,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 用户管理：平台 C 端用户（账号治理 / 风险 / 分群 / 合规）
    id: 250,
    parentId: 0,
    name: 'UserMgmt',
    path: '/user',
    title: '用户管理',
    icon: 'User',
    sort: 2,
    type: 'directory',
    visible: true,
    keepAlive: false,
  },
  {
    id: 251,
    parentId: 250,
    name: 'UserList',
    path: 'list',
    component: 'user/list/index',
    title: '用户列表',
    icon: 'UserFilled',
    sort: 1,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 详情页不出现在菜单，通过列表 /user/detail?id=xx 进入
    id: 252,
    parentId: 250,
    name: 'UserDetail',
    path: 'detail',
    component: 'user/detail/index',
    title: '用户详情',
    sort: 2,
    type: 'menu',
    visible: false,
    keepAlive: true,
  },
  {
    id: 253,
    parentId: 250,
    name: 'UserSegments',
    path: 'segments',
    component: 'user/segments/index',
    title: '用户分群',
    icon: 'Histogram',
    sort: 3,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 254,
    parentId: 250,
    name: 'UserBans',
    path: 'bans',
    component: 'user/bans/index',
    title: '封禁记录',
    icon: 'CircleClose',
    sort: 4,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 255,
    parentId: 250,
    name: 'UserAppeals',
    path: 'appeals',
    component: 'user/appeals/index',
    title: '申诉记录',
    icon: 'ChatDotRound',
    sort: 5,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 音乐管理：歌曲全生命周期（一级菜单单页）
    id: 350,
    parentId: 0,
    name: 'Music',
    path: '/music',
    component: 'music/index',
    title: '音乐管理',
    icon: 'Headset',
    sort: 3,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 歌手管理：歌手全生命周期（一级菜单单页）
    id: 360,
    parentId: 0,
    name: 'Artist',
    path: '/artist',
    component: 'artist/index',
    title: '歌手管理',
    icon: 'Avatar',
    sort: 4,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 专辑管理：专辑全生命周期（一级菜单单页）
    id: 370,
    parentId: 0,
    name: 'Album',
    path: '/album',
    component: 'album/index',
    title: '专辑管理',
    icon: 'Film',
    sort: 5,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 歌单管理：歌单全生命周期（一级菜单单页）
    id: 380,
    parentId: 0,
    name: 'Playlist',
    path: '/playlist',
    component: 'playlist/index',
    title: '歌单管理',
    icon: 'Files',
    sort: 6,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 评论管理：评论治理全流程（一级菜单单页）
    id: 390,
    parentId: 0,
    name: 'Comment',
    path: '/comment',
    component: 'comment/index',
    title: '评论管理',
    icon: 'ChatDotRound',
    sort: 7,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    // 推荐管理：推荐运营全流程（一级菜单单页）
    id: 420,
    parentId: 0,
    name: 'Recommend',
    path: '/recommend',
    component: 'recommend/index',
    title: '推荐管理',
    icon: 'MagicStick',
    sort: 8,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 560,
    parentId: 200,
    name: 'SystemTask',
    path: 'task',
    component: 'system/task/index',
    title: '任务中心',
    icon: 'List',
    sort: 4,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 561,
    parentId: 560,
    name: 'SystemTaskRetry',
    title: '重试任务',
    sort: 1,
    type: 'button',
    permission: 'system:task:retry',
    visible: true,
    keepAlive: false,
  },
  {
    id: 300,
    parentId: 0,
    name: 'UploadExample',
    path: '/upload',
    component: 'example/upload/index',
    title: '上传示例',
    icon: 'Upload',
    sort: 9,
    type: 'menu',
    visible: true,
    keepAlive: true,
  },
  {
    id: 400,
    parentId: 0,
    name: 'Profile',
    path: '/profile',
    component: 'profile/index',
    title: '个人中心',
    icon: 'UserFilled',
    sort: 10,
    type: 'menu',
    visible: false,
    keepAlive: true,
  },
]

// ---------- 角色 ----------
const allMenuIds = [
  100, 200, 210, 211, 212, 213, 220, 221, 222, 223, 230, 231, 232, 233, 240, 241, 242, 243, 250,
  251, 252, 253, 254, 255, 300, 350, 360, 370, 380, 390, 400, 420, 500, 510, 511, 520, 530, 540,
  550, 560, 561, 244,
]

export const roles: MockRole[] = [
  {
    id: 1,
    name: '超级管理员',
    code: 'admin',
    sort: 1,
    status: 1,
    dataScope: 1,
    remark: '拥有全部权限',
    menuIds: allMenuIds,
    createTime: '2026-01-01 09:00:00',
  },
  {
    id: 2,
    name: '内容编辑',
    code: 'editor',
    sort: 2,
    status: 1,
    dataScope: 3,
    remark: '可查看用户，无增删改权限',
    // 数据分析：各分析页仅可查看（510/520/530/540/550）；导出（analytics:export）未分配，按钮级权限演示
    // 任务中心（560）仅可查看；重试（system:task:retry）未分配，按钮级权限演示（本人任务后端仍允许重试）
    menuIds: [100, 210, 250, 251, 252, 253, 254, 255, 300, 350, 360, 370, 380, 390, 400, 420, 510, 520, 530, 540, 550, 560],
    createTime: '2026-01-02 10:00:00',
  },
]

/** 角色编码 -> 权限标识 */
export const rolePermissions: Record<string, string[]> = {
  admin: ['*'],
  editor: [
    'dashboard:view',
    'system:user:list',
    'upload:file',
    'profile:view',
    // 用户管理：仅可查看（列表/详情/分群/记录），导出、明文手机号、状态操作均需更高权限
    'user:view',
    // 音乐管理：仅可查看；上下架/删除/导入/版权维护需更高权限
    'music:view',
    // 歌手管理：仅可查看；资料维护/审核/关联/删除/导入/分类维护需更高权限
    'artist:view',
    // 专辑管理：仅可查看；资料与曲目维护/展示控制/版本管理/删除/导入需更高权限
    'album:view',
    // 歌单管理：仅可查看；审核/下架/删除/举报处理/精选排期/统计导出需更高权限
    'playlist:view',
    // 评论管理：仅可查看；审核/处置/举报处理/处罚/复核/敏感词配置需更高权限
    'comment:view',
    // 推荐管理：仅可查看；策略/运营位/名单/冷启动维护与发布/灰度/回滚/实验操作需更高权限
    'recommend:view',
  ],
}

// ---------- 用户 ----------
export const users: MockUser[] = [
  {
    id: 1,
    username: 'admin',
    nickname: '超级管理员',
    mobile: '13800000001',
    email: 'admin@musicsmart.cn',
    password: '123456',
    gender: 1,
    status: 1,
    deptId: 2,
    remark: '内置账号',
    createTime: '2026-01-01 09:00:00',
    roleCodes: ['admin'],
  },
  {
    id: 2,
    username: 'editor',
    nickname: '内容编辑',
    mobile: '13800000002',
    email: 'editor@musicsmart.cn',
    password: '123456',
    gender: 2,
    status: 1,
    deptId: 6,
    remark: '内置账号',
    createTime: '2026-01-02 10:00:00',
    roleCodes: ['editor'],
  },
]

const nicknames = [
  '张伟',
  '王芳',
  '李娜',
  '刘洋',
  '陈静',
  '杨帆',
  '赵磊',
  '黄敏',
  '周涛',
  '吴倩',
  '徐强',
  '孙丽',
  '马超',
  '朱婷',
  '胡军',
  '郭靖',
  '林霞',
  '何平',
  '高飞',
  '梁雪',
]
const deptIds = [4, 5, 6]

for (let i = 0; i < 26; i++) {
  const day = String((i % 28) + 1).padStart(2, '0')
  // 前 3 个用户注册时间取"今天"，保证数据总览"今日新增用户"下钻后列表条数与卡片一致
  const isToday = i < 3
  const today = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  users.push({
    id: 10 + i,
    username: `user${String(i + 1).padStart(3, '0')}`,
    nickname: nicknames[i % nicknames.length] ?? `用户${i + 1}`,
    mobile: `1380000${String(i).padStart(4, '0')}`,
    email: `user${i + 1}@musicsmart.cn`,
    password: '123456',
    gender: (i % 3) as 0 | 1 | 2,
    status: i % 7 === 3 ? 0 : 1,
    deptId: deptIds[i % deptIds.length] ?? 4,
    remark: '',
    createTime: isToday
      ? `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())} ${pad(9 + i)}:${pad((i * 7) % 60)}:00`
      : `2026-0${(i % 3) + 1}-${day} ${String(9 + (i % 9)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:00`,
    roleCodes: i % 9 === 0 ? ['editor'] : [],
  })
}

let nextUserId = 100

export function allocUserId(): number {
  return nextUserId++
}

// ---------- 文件上传（分片）状态 ----------
/** hash -> 已上传分片序号集合 */
export const chunkMap = new Map<string, Set<number>>()
/** hash -> 已合并文件的访问地址（用于秒传） */
export const mergedFiles = new Map<string, string>()
/** hash -> 原始文件名 */
export const fileNames = new Map<string, string>()

// ---------- 登录态 ----------
export const tokens = new Map<string, string>()

// ---------- 平台用户（C 端用户管理） ----------
// 注意：以下均为 Mock 数据。对接真实后端时由用户服务提供，契约见 src/types/user.ts

export interface MockRiskMark {
  type: string
  count: number
  lastTime: string
}

export interface MockPlatformUser {
  id: number
  nickname: string
  /** Mock 用空串占位，真实环境为头像 URL */
  avatar: string
  /** 手机号明文仅存于 mock 内存，接口返回前一律脱敏 */
  mobile: string
  /** 1 正常 / 2 禁用 / 3 封禁 / 4 已注销 */
  status: 1 | 2 | 3 | 4
  /** 所属区域：数据范围权限的模拟维度（非全量范围角色仅可见 north） */
  region: 'north' | 'south'
  registerTime: string
  lastLoginTime: string
  tags: string[]
  /** 行为特征（分群规则用）：high_play / high_comment / has_report */
  features: string[]
  banEndTime: string | null
  banReasonCode: string | null
  risks: MockRiskMark[]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** 以"今天"为基准偏移 N 天的时间文本（保证新用户/沉默/流失等分群随时间自洽） */
function dayOffsetText(days: number, hour = 10, minute = 30): string {
  const d = new Date(Date.now() + days * 86400_000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(hour)}:${pad(minute)}:00`
}

const platformNicknames = [
  '晚风曾来',
  'Momo酱',
  '不睡觉的猫',
  '深海电台',
  '一颗柠',
  '山与雾',
  'C酱不想上班',
  '白日梦蓝',
  '耳机不离身',
  '落日收藏家',
  '宇宙漫游者',
  '柠檬味的风',
  '夜航西飞',
  '云边有只猪',
  '半糖去冰',
  '小城夏天',
  '银河漫游队',
  '融化冰块',
  'CD机少女',
  '风起于青萍',
  'Melody',
  '不晚',
  '拾荒者',
  '低音炮',
  '午睡精灵',
  '橘子汽水',
  '独居青年',
  'PlayItLoud',
  '慢热型选手',
  '南方姑娘',
  '北岛',
  '雾里看花',
  '碎银几两',
  '早八人',
  '月亮邮差',
  'R&B爱好者',
  '情绪稳定',
  '穿堂风',
  '声控',
  '深夜自习室',
  '追光者',
  '橘子海',
]

const tagPool = ['高活跃', 'K歌爱好者', '夜间用户', '付费会员', '流行乐迷', '民谣控']

// 用显式下标控制状态分布，保证封禁/禁用/注销都有样例可验收
const disabledIdx = new Set([5, 16, 27])
const bannedIdx = new Set([7, 18, 29, 40])
const deletedIdx = new Set([9, 20])

export const platformUsers: MockPlatformUser[] = platformNicknames.map((nickname, i) => {
  const banned = bannedIdx.has(i)
  // 注册时间：前 4 个 7 天内（新用户分群），前 10 个 30 天内，其余 40~200 天前
  const registerDays = i < 4 ? -(i + 1) : i < 10 ? -(10 + i) : -(40 + i * 4)
  // 最近登录：制造高活跃/普通/沉默/流失的分布
  const loginDays =
    i % 9 === 0 ? -1 : i % 9 === 1 ? -3 : i % 9 === 2 ? -15 : i % 9 === 3 ? -35 : -(i % 7)
  const risks: MockRiskMark[] = []
  if (i % 8 === 2)
    risks.push({ type: 'play_fraud', count: 3 + (i % 5), lastTime: dayOffsetText(-1, 22) })
  if (i % 10 === 3)
    risks.push({ type: 'malicious_comment', count: 2 + (i % 3), lastTime: dayOffsetText(-2, 14) })
  if (i === 11) risks.push({ type: 'abnormal_register', count: 6, lastTime: dayOffsetText(-3, 3) })
  if (i === 23) risks.push({ type: 'abnormal_login', count: 4, lastTime: dayOffsetText(-1, 8) })

  return {
    id: 1001 + i,
    nickname,
    avatar: '',
    mobile: `138${String(41562300 + i * 137).slice(0, 8)}`,
    status: banned ? 3 : disabledIdx.has(i) ? 2 : deletedIdx.has(i) ? 4 : 1,
    region: i % 2 === 0 ? ('north' as const) : ('south' as const),
    registerTime: dayOffsetText(registerDays, 9 + (i % 12), (i * 7) % 60),
    lastLoginTime: dayOffsetText(loginDays, 8 + (i % 14), (i * 11) % 60),
    tags:
      i % 3 === 0
        ? [tagPool[i % tagPool.length] ?? '高活跃']
        : i % 5 === 0
          ? [tagPool[0] ?? '高活跃', tagPool[1] ?? 'K歌爱好者']
          : [],
    features:
      i % 5 === 0
        ? ['high_play']
        : i % 7 === 0
          ? ['high_comment']
          : i % 9 === 3
            ? ['has_report']
            : [],
    banEndTime: banned ? dayOffsetText(i % 2 === 0 ? 15 : 30, 0, 0) : null,
    banReasonCode: banned ? (i % 2 === 0 ? 'play_fraud' : 'illegal_comment') : null,
    risks,
  }
})

// ---------- 封禁记录 ----------
// 状态：active 生效中 / expired 到期自动解封 / unbanned 人工解封
export const banRecords: Array<{
  id: number
  userId: number
  reasonCode: string
  operator: string
  startTime: string
  endTime: string | null
  status: 'active' | 'expired' | 'unbanned'
  unbannedBy: string | null
  unbannedTime: string | null
  remark: string
}> = [
  // 生效中：与上面 4 个封禁用户（id 1008 / 1019 / 1030 / 1041）对应
  {
    id: 1,
    userId: 1008,
    reasonCode: 'play_fraud',
    operator: 'admin',
    startTime: dayOffsetText(-2),
    endTime: dayOffsetText(15, 0, 0),
    status: 'active',
    unbannedBy: null,
    unbannedTime: null,
    remark: '单日播放量异常',
  },
  {
    id: 2,
    userId: 1019,
    reasonCode: 'illegal_comment',
    operator: 'admin',
    startTime: dayOffsetText(-5),
    endTime: dayOffsetText(30, 0, 0),
    status: 'active',
    unbannedBy: null,
    unbannedTime: null,
    remark: '多次发布违规评论',
  },
  {
    id: 3,
    userId: 1030,
    reasonCode: 'play_fraud',
    operator: 'editor',
    startTime: dayOffsetText(-1),
    endTime: dayOffsetText(30, 0, 0),
    status: 'active',
    unbannedBy: null,
    unbannedTime: null,
    remark: '',
  },
  {
    id: 4,
    userId: 1041,
    reasonCode: 'abnormal_register',
    operator: 'admin',
    startTime: dayOffsetText(-3),
    endTime: null,
    status: 'active',
    unbannedBy: null,
    unbannedTime: null,
    remark: '设备指纹批量注册',
  },
  // 历史：已到期（系统自动解封）
  {
    id: 5,
    userId: 1002,
    reasonCode: 'illegal_comment',
    operator: 'admin',
    startTime: dayOffsetText(-40),
    endTime: dayOffsetText(-10, 0, 0),
    status: 'expired',
    unbannedBy: '系统自动解封',
    unbannedTime: dayOffsetText(-10, 0, 0),
    remark: '',
  },
  {
    id: 6,
    userId: 1012,
    reasonCode: 'other',
    operator: 'editor',
    startTime: dayOffsetText(-60),
    endTime: dayOffsetText(-20, 0, 0),
    status: 'expired',
    unbannedBy: '系统自动解封',
    unbannedTime: dayOffsetText(-20, 0, 0),
    remark: '批量导歌单引流',
  },
  // 历史：人工提前解封
  {
    id: 7,
    userId: 1004,
    reasonCode: 'malicious_comment',
    operator: 'admin',
    startTime: dayOffsetText(-30),
    endTime: dayOffsetText(7, 0, 0),
    status: 'unbanned',
    unbannedBy: 'admin',
    unbannedTime: dayOffsetText(-12, 16),
    remark: '申诉通过后解封',
  },
  {
    id: 8,
    userId: 1015,
    reasonCode: 'play_fraud',
    operator: 'admin',
    startTime: dayOffsetText(-45),
    endTime: dayOffsetText(-15, 0, 0),
    status: 'unbanned',
    unbannedBy: 'admin',
    unbannedTime: dayOffsetText(-25, 11),
    remark: '确认误判',
  },
]

// ---------- 申诉记录 ----------
export const appeals: Array<{
  id: number
  userId: number
  content: string
  submitTime: string
  relatedBanId: number | null
  status: 'pending' | 'approved' | 'rejected'
  handleResult: 'approved' | 'rejected' | null
  handleComment: string | null
  handler: string | null
  handleTime: string | null
}> = [
  {
    id: 1,
    userId: 1008,
    content: '我没有刷播放，是家里平板和手机同时在线听歌，请核实解封。',
    submitTime: dayOffsetText(-1, 20),
    relatedBanId: 1,
    status: 'pending',
    handleResult: null,
    handleComment: null,
    handler: null,
    handleTime: null,
  },
  {
    id: 2,
    userId: 1019,
    content: '评论是正常的歌曲推荐，不存在违规内容，请求复审。',
    submitTime: dayOffsetText(-2, 12),
    relatedBanId: 2,
    status: 'pending',
    handleResult: null,
    handleComment: null,
    handler: null,
    handleTime: null,
  },
  {
    id: 3,
    userId: 1004,
    content: '当时账号被盗发布的言论不是我本人，现已改绑手机号。',
    submitTime: dayOffsetText(-14, 9),
    relatedBanId: 7,
    status: 'approved',
    handleResult: 'approved',
    handleComment: '核实为盗号，已解封并建议开启二次验证',
    handler: 'admin',
    handleTime: dayOffsetText(-12, 16),
  },
  {
    id: 4,
    userId: 1015,
    content: '播放量高是因为我是主播，直播放歌被误判刷量。',
    submitTime: dayOffsetText(-27, 15),
    relatedBanId: 8,
    status: 'approved',
    handleResult: 'approved',
    handleComment: '确认为主播场景误判，提前解封',
    handler: 'admin',
    handleTime: dayOffsetText(-25, 11),
  },
  {
    id: 5,
    userId: 1006,
    content: '凭什么封我号？',
    submitTime: dayOffsetText(-18, 21),
    relatedBanId: null,
    status: 'rejected',
    handleResult: 'rejected',
    handleComment: '未关联封禁记录，且存在多次违规评论记录，驳回',
    handler: 'admin',
    handleTime: dayOffsetText(-17, 10),
  },
  {
    id: 6,
    userId: 1013,
    content: '我是被朋友拿去发评论的，号不是我操作的。',
    submitTime: dayOffsetText(-33, 13),
    relatedBanId: 6,
    status: 'rejected',
    handleResult: 'rejected',
    handleComment: '封禁期内同类违规再次发生，证据充分，驳回',
    handler: 'editor',
    handleTime: dayOffsetText(-32, 9),
  },
]

// ---------- 用户域操作日志 ----------
// 所有敏感操作（状态变更/封禁/解封/标签/导出/申诉处理）追加到这里；
// 真实后端写入审计表，详情页"操作日志"Tab 与系统管理均可检索
export const userOpLogs: Array<{
  id: number
  userId: number | null
  operator: string
  action: string
  detail: string
  reason: string
  result: string
  time: string
}> = [
  {
    id: 1,
    userId: 1008,
    operator: 'admin',
    action: '封禁',
    detail: '封禁用户 1008（晚风曾来）至 ' + dayOffsetText(15, 0, 0),
    reason: '恶意刷播放',
    result: '成功',
    time: dayOffsetText(-2),
  },
  {
    id: 2,
    userId: 1019,
    operator: 'admin',
    action: '封禁',
    detail: '封禁用户 1019（Momo酱）至 ' + dayOffsetText(30, 0, 0),
    reason: '发布违规评论',
    result: '成功',
    time: dayOffsetText(-5),
  },
  {
    id: 3,
    userId: 1004,
    operator: 'admin',
    action: '解封',
    detail: '解封用户 1004（不睡觉的猫）',
    reason: '申诉通过',
    result: '成功',
    time: dayOffsetText(-12, 16),
  },
  {
    id: 4,
    userId: 1015,
    operator: 'admin',
    action: '解封',
    detail: '解封用户 1015（CD机少女）',
    reason: '确认误判',
    result: '成功',
    time: dayOffsetText(-25, 11),
  },
  {
    id: 5,
    userId: 1002,
    operator: '系统',
    action: '自动解封',
    detail: '封禁到期，系统自动解封用户 1002',
    reason: '封禁到期',
    result: '成功',
    time: dayOffsetText(-10, 0, 0),
  },
  {
    id: 6,
    userId: 1005,
    operator: 'admin',
    action: '禁用',
    detail: '禁用用户 1005（山与雾）',
    reason: '涉嫌营销引流',
    result: '成功',
    time: dayOffsetText(-8, 14),
  },
  {
    id: 7,
    userId: 1005,
    operator: 'admin',
    action: '打标签',
    detail: '为用户 1005（山与雾）添加标签「营销观察」',
    reason: '风控标记',
    result: '成功',
    time: dayOffsetText(-8, 15),
  },
  {
    id: 8,
    userId: null,
    operator: 'admin',
    action: '导出',
    detail: '导出用户列表（筛选：状态=正常，共 32 条，脱敏）',
    reason: '运营周报',
    result: '成功',
    time: dayOffsetText(-6, 17),
  },
  {
    id: 9,
    userId: 1003,
    operator: 'admin',
    action: '查看明文手机号',
    detail: '查看用户 1003（深海电台）手机号明文',
    reason: '客诉回访',
    result: '成功',
    time: dayOffsetText(-4, 10),
  },
  {
    id: 10,
    userId: 1001,
    operator: 'admin',
    action: '申诉处理',
    detail: '处理用户 1001 申诉：驳回',
    reason: '证据充分',
    result: '成功',
    time: dayOffsetText(-17, 10),
  },
]

let nextUserOpLogId = userOpLogs.length + 1

// ---------- 系统配置 ----------
// 值统一字符串承载（开关 '0'/'1'）；元信息（分组/名称/类型）在 handlers.ts 的 CONFIG_DEFS 定义
export const systemConfig: Record<string, string> = {
  'site.name': 'MusicAI 智能音乐平台',
  'site.title': 'MusicAI 管理后台',
  'site.description': '音乐智能推荐平台的管理端',
  'upload.maxSize': '200',
  'upload.chunkThreshold': '5',
  'upload.allowTypes': 'mp3,flac,wav,jpg,png',
  'maintain.enabled': '0',
  'maintain.notice': '系统升级中，预计 30 分钟后恢复',
  'security.tokenExpireHours': '24',
  'security.maxLoginFails': '5',
  'security.lockMinutes': '30',
}

/** 配置变更记录：保存配置时逐键生成（谁/何时/前后值），供变更记录 Tab 检索 */
export interface MockConfigChange {
  id: number
  operator: string
  key: string
  label: string
  oldValue: string
  newValue: string
  time: string
}

export const configChanges: MockConfigChange[] = []
let nextConfigChangeId = 1

export function addConfigChange(entry: Omit<MockConfigChange, 'id'>): void {
  configChanges.unshift({ id: nextConfigChangeId++, ...entry })
}

/** 追加一条用户域操作日志（敏感操作留痕） */
export function addUserOpLog(entry: {
  userId: number | null
  operator: string
  action: string
  detail: string
  reason: string
  result: string
}): void {
  userOpLogs.unshift({
    id: nextUserOpLogId++,
    time: dayOffsetText(0, new Date().getHours(), new Date().getMinutes()),
    ...entry,
  })
}

// ---------- 系统任务（任务中心） ----------
// 各模块的异步任务（导出/导入/批量审核/数据统计）统一登记到这里；
// processing 状态读取时按已耗时计算进度（约 4 秒完成），与 /dashboard/export、/analytics/export 的模拟节奏一致
export interface MockTaskRecord {
  taskId: string
  type: 'export' | 'import' | 'audit' | 'report'
  name: string
  status: 'pending' | 'processing' | 'success' | 'failed'
  /** processing 起始时间戳（毫秒）：缺省视为已完成态 */
  processingSince?: number
  fileUrl: string | null
  failureReason: string | null
  /** 剩余可重试次数：0 表示不可重试 */
  retryLeft: number
  operator: string
  createdAt: string
  finishedAt: string | null
}

export const systemTasks: MockTaskRecord[] = [
  {
    taskId: 'task-import-2602',
    type: 'import',
    name: '歌曲批量导入（2月批次）',
    status: 'success',
    fileUrl: '/mock-files/import-result-task-import-2602.xlsx',
    failureReason: null,
    retryLeft: 1,
    operator: 'admin',
    createdAt: '2026-02-10 09:12:00',
    finishedAt: '2026-02-10 09:13:05',
  },
  {
    taskId: 'task-audit-2518',
    type: 'audit',
    name: '评论批量审核（举报队列）',
    status: 'failed',
    fileUrl: null,
    failureReason: '3 条评论已被删除，无法批量通过；其余 47 条已处理',
    retryLeft: 2,
    operator: 'editor',
    createdAt: '2026-02-09 15:40:00',
    finishedAt: '2026-02-09 15:40:32',
  },
  {
    taskId: 'task-report-2501',
    type: 'report',
    name: '用户行为月度统计（1月）',
    status: 'failed',
    fileUrl: null,
    failureReason: '统计服务超时，请稍后重试',
    retryLeft: 1,
    operator: 'admin',
    createdAt: '2026-02-02 08:00:00',
    finishedAt: '2026-02-02 08:02:10',
  },
  {
    taskId: 'task-export-2412',
    type: 'export',
    name: '转化漏斗报表导出（1月）',
    status: 'success',
    fileUrl: '/mock-files/analytics-funnel-task-export-2412.csv',
    failureReason: null,
    retryLeft: 1,
    operator: 'admin',
    createdAt: '2026-01-28 17:20:00',
    finishedAt: '2026-01-28 17:20:08',
  },
  {
    taskId: 'task-audit-2405',
    type: 'audit',
    name: '歌单批量审核（待审队列）',
    status: 'success',
    fileUrl: '/mock-files/audit-result-task-audit-2405.xlsx',
    failureReason: null,
    retryLeft: 2,
    operator: 'editor',
    createdAt: '2026-01-25 10:05:00',
    finishedAt: '2026-01-25 10:07:42',
  },
]

/** 用户域异步任务（批量操作 / 导出）：taskId -> 任务态 */
export interface MockUserTask {
  createdAt: number
  /** 约 3 秒完成的模拟任务 */
  result: {
    successCount: number
    failCount: number
    failures: Array<{ id: number; nickname: string; reason: string }>
  }
  fileUrl: string | null
}

export const userTasks = new Map<string, MockUserTask>()
