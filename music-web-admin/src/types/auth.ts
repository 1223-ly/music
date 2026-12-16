export interface LoginParams {
  username: string
  password: string
}

export interface LoginResult {
  token: string
  /** 有效期（秒），后端未返回时为 undefined */
  expiresIn?: number
}

/** 管理员信息 */
export interface UserInfo {
  id: number
  username: string
  nickname: string
  avatar?: string
  mobile?: string
  email?: string
  gender: number
  status: number
  deptId?: number
  deptName?: string
  remark?: string
  createTime?: string
}

/** 当前登录用户：基本信息 + 权限标识 + 角色 */
export interface UserProfile {
  user: UserInfo
  /** 权限标识，如 ['system:user:list', 'system:user:add']；超级管理员为 ['*'] */
  permissions: string[]
  /** 角色编码，如 ['admin'] */
  roles: string[]
}

export interface ChangePasswordParams {
  oldPassword: string
  newPassword: string
}
