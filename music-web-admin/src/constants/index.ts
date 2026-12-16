export const STORAGE_PREFIX = 'music-admin:'

/** Token 在 localStorage 中的键名 */
export const TOKEN_KEY = `${STORAGE_PREFIX}token`

/** 通用启用/禁用状态 */
export const Status = {
  DISABLED: 0,
  ENABLED: 1,
} as const
export type StatusType = (typeof Status)[keyof typeof Status]

export const STATUS_LABELS: Record<StatusType, string> = {
  [Status.DISABLED]: '禁用',
  [Status.ENABLED]: '启用',
}

/** 性别 */
export const Gender = {
  UNKNOWN: 0,
  MALE: 1,
  FEMALE: 2,
} as const
export type GenderType = (typeof Gender)[keyof typeof Gender]

export const GENDER_LABELS: Record<GenderType, string> = {
  [Gender.UNKNOWN]: '未知',
  [Gender.MALE]: '男',
  [Gender.FEMALE]: '女',
}

export * from './dataScope'
