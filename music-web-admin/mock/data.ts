import type { MockDept, MockMenu, MockRole, MockUser } from './store'
import { depts, menus, roles, users } from './store'

// ---------- 菜单树构建 ----------
type MenuNode = MockMenu & { children?: MenuNode[] }

export function buildMenuTree(list: MockMenu[]): MenuNode[] {
  const map = new Map<number, MenuNode>()
  list.forEach((item) => map.set(item.id, { ...item, children: [] }))
  const tree: MenuNode[] = []
  list.forEach((item) => {
    const node = map.get(item.id)
    if (!node) return
    const parent = map.get(item.parentId)
    if (parent) {
      parent.children?.push(node)
    } else {
      tree.push(node)
    }
  })
  // 按 sort 排序；叶子节点删除空的 children，与前端 SysMenu.children 可选保持一致
  const sortTree = (nodes: MenuNode[]) => {
    nodes.sort((a, b) => a.sort - b.sort)
    nodes.forEach((node) => {
      if (node.children && node.children.length > 0) sortTree(node.children)
      else delete node.children
    })
  }
  sortTree(tree)
  return tree
}

/** 用户可见的菜单树（后端按权限过滤后的结果） */
export function menusForRoles(roleCodes: string[]): MenuNode[] {
  const isAdmin = roleCodes.includes('admin')
  let allowedIds: number[] = []
  for (const code of roleCodes) {
    const role = roles.find((item) => item.code === code)
    if (role) allowedIds = allowedIds.concat(role.menuIds)
  }
  allowedIds = [...new Set(allowedIds)]

  // admin 拥有全部菜单；其他角色按角色分配的菜单 id 过滤
  const visible = menus.filter((menu) => {
    if (isAdmin) return true
    if (!allowedIds.includes(menu.id)) return false
    // 编辑等角色只能看到被分配的按钮下的菜单；未分配按钮的菜单仍然显示（按钮仅控制操作）
    return true
  })
  return buildMenuTree(visible)
}

// ---------- 用户查询 ----------
export function deptNameById(id?: number): string {
  return depts.find((dept) => dept.id === id)?.name ?? ''
}

export function toVoUser(user: MockUser) {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    mobile: user.mobile,
    email: user.email,
    gender: user.gender,
    status: user.status,
    deptId: user.deptId,
    deptName: deptNameById(user.deptId),
    remark: user.remark,
    createTime: user.createTime,
    updateTime: user.createTime,
  }
}

export function findUser(id: number): MockUser | undefined {
  return users.find((user) => user.id === id)
}

// ---------- 部门树 ----------
export function buildDeptTree(): Array<
  MockDept & { children?: Array<MockDept & { children?: MockDept[] }> }
> {
  const map = new Map<number, MockDept & { children?: MockDept[] }>()
  depts.forEach((dept) => map.set(dept.id, { ...dept }))
  const tree: Array<MockDept & { children?: MockDept[] }> = []
  depts.forEach((dept) => {
    const node = map.get(dept.id)
    if (!node) return
    const parent = map.get(dept.parentId)
    if (parent) {
      parent.children ??= []
      parent.children.push(node)
    } else {
      tree.push(node)
    }
  })
  return tree
}

// ---------- 角色查询 ----------
export function findRole(id: number): MockRole | undefined {
  return roles.find((role) => role.id === id)
}

export function toVoRole(role: MockRole) {
  return { ...role }
}
