import type { PageQuery } from './api'
import type { DataScope, GenderType, StatusType } from '@/constants'

// ---------- 用户 ----------
export interface SysUser {
  id: number
  username: string
  nickname: string
  mobile?: string
  email?: string
  avatar?: string
  gender: GenderType
  status: StatusType
  deptId?: number
  deptName?: string
  remark?: string
  createTime?: string
  updateTime?: string
}

/** 新增/编辑用户表单 */
export interface SysUserForm {
  id?: number
  username: string
  nickname: string
  /** 新增时必填，编辑时留空表示不修改 */
  password?: string
  mobile?: string
  email?: string
  avatar?: string
  gender: GenderType
  status: StatusType
  deptId?: number
  remark?: string
}

export interface SysUserQuery extends PageQuery {
  username?: string
  status?: StatusType | ''
  /** 注册时间范围（闭区间，yyyy-MM-dd）：数据总览"今日新增用户"下钻时使用 */
  createTimeStart?: string
  createTimeEnd?: string
}

// ---------- 部门 ----------
export interface SysDept {
  id: number
  parentId: number
  name: string
  sort: number
  status: StatusType
  children?: SysDept[]
}

// ---------- 角色 ----------
export interface SysRole {
  id: number
  name: string
  code: string
  sort: number
  status: StatusType
  /** 数据范围权限 */
  dataScope: DataScope
  /** 指定范围（dataScope=自定义）时的可见部门 id 集合 */
  deptIds?: number[]
  remark?: string
  /** 角色关联的菜单/按钮 id（含半选的父级） */
  menuIds: number[]
  createTime?: string
}

export interface SysRoleForm {
  id?: number
  name: string
  code: string
  sort: number
  status: StatusType
  dataScope: DataScope
  /** 指定范围（dataScope=自定义）时的可见部门 id 集合 */
  deptIds?: number[]
  remark?: string
  menuIds: number[]
}

// ---------- 菜单 ----------
export type SysMenuType = 'directory' | 'menu' | 'button'

/** 菜单/按钮。后端以树形结构返回，按钮只用于分配权限，不参与路由 */
export interface SysMenu {
  id: number
  parentId: number
  /** 路由名称（唯一）。菜单类型下需与页面组件的 name 一致，才能被 KeepAlive 缓存 */
  name: string
  /** 路由路径。目录以 / 开头，子级可写相对路径 */
  path?: string
  /** 视图组件路径，相对 src/views，如 system/user/index */
  component?: string
  title: string
  icon?: string
  sort: number
  type: SysMenuType
  /** 按钮权限标识，如 system:user:add */
  permission?: string
  /** 是否在侧边栏显示 */
  visible: boolean
  /** 是否缓存页面 */
  keepAlive: boolean
  /** 隐藏页面在侧边栏中高亮的菜单路径 */
  activeMenu?: string
  children?: SysMenu[]
}

export interface SysMenuForm {
  id?: number
  parentId: number
  name: string
  path?: string
  component?: string
  title: string
  icon?: string
  sort: number
  type: SysMenuType
  permission?: string
  visible: boolean
  keepAlive: boolean
  activeMenu?: string
}

// ---------- 系统配置 ----------

/** 配置项控件类型：文本 / 数字 / 开关 / 多行文本 */
export type SysConfigItemType = 'text' | 'number' | 'switch' | 'textarea'

/** 单条配置项：后端下发元信息（键/名称/类型/备注）与当前值 */
export interface SysConfigItem {
  key: string
  label: string
  /** 值统一以字符串承载（开关 '0'/'1'），前端按 type 转换渲染 */
  value: string
  type: SysConfigItemType
  /** 单位或补充说明（如 MB、分钟） */
  remark?: string
}

/** 配置分组（页签） */
export interface SysConfigGroup {
  key: string
  label: string
  items: SysConfigItem[]
}

/** 配置变更记录（谁/何时/改了什么：前后值），保存配置时由后端生成 */
export interface SysConfigChange {
  id: number
  operator: string
  key: string
  label: string
  oldValue: string
  newValue: string
  time: string
}
