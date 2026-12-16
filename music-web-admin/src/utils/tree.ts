interface TreeNodeLike {
  id: number
  parentId: number
}

/** 树节点：原字段 + 可选 children（children 内递归持有同结构节点） */
export type TreeNode<T extends TreeNodeLike> = T & { children?: TreeNode<T>[] }

/** 扁平列表转树形结构 */
export function listToTree<T extends TreeNodeLike>(list: T[]): TreeNode<T>[] {
  const map = new Map<number, TreeNode<T>>()
  list.forEach((item) => map.set(item.id, { ...item }))

  const tree: TreeNode<T>[] = []
  list.forEach((item) => {
    const node = map.get(item.id)
    if (!node) return
    const parent = map.get(item.parentId)
    // 找不到父节点（或以自身为父节点）时视为根节点，避免节点丢失
    if (parent && parent !== node) {
      parent.children ??= []
      parent.children.push(node)
    } else {
      tree.push(node)
    }
  })
  return tree
}

/** 树形结构转扁平列表（深度优先，去掉 children 字段，保持原有顺序） */
export function treeToList<T extends { children?: T[] }>(tree: T[]): T[] {
  const result: T[] = []
  const walk = (nodes: T[]) => {
    nodes.forEach(({ children, ...rest }) => {
      result.push(rest as T)
      if (children?.length) walk(children)
    })
  }
  walk(tree)
  return result
}
