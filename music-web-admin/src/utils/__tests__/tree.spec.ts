import { describe, expect, it } from 'vitest'
import { listToTree, treeToList } from '../tree'

describe('listToTree', () => {
  it('扁平列表转树形结构', () => {
    const list = [
      { id: 1, parentId: 0, title: '根' },
      { id: 2, parentId: 1, title: '子1' },
      { id: 3, parentId: 1, title: '子2' },
      { id: 4, parentId: 2, title: '孙1' },
    ]
    const tree = listToTree(list)
    expect(tree).toHaveLength(1)
    expect(tree[0]?.title).toBe('根')
    expect(tree[0]?.children).toHaveLength(2)
    expect(tree[0]?.children?.[0]?.children?.[0]?.title).toBe('孙1')
  })

  it('找不到父节点的项视为根节点，不丢失数据', () => {
    const list = [
      { id: 1, parentId: 99, title: '孤儿' },
      { id: 2, parentId: 0, title: '根' },
    ]
    const tree = listToTree(list)
    expect(tree).toHaveLength(2)
  })

  it('自身作为父节点时按根节点处理，避免死循环', () => {
    const tree = listToTree([{ id: 1, parentId: 1, title: '自引用' }])
    expect(tree).toHaveLength(1)
  })
})

describe('treeToList', () => {
  it('树形转扁平并去掉 children，保持深度优先顺序', () => {
    type Node = { id: number; title: string; children?: Node[] }
    const tree: Node[] = [
      {
        id: 1,
        title: '根',
        children: [
          { id: 2, title: '子1', children: [{ id: 4, title: '孙1' }] },
          { id: 3, title: '子2' },
        ],
      },
    ]
    const flat = treeToList(tree)
    expect(flat.map((item) => item.id)).toEqual([1, 2, 4, 3])
    expect(flat.every((item) => !('children' in item))).toBe(true)
  })
})
