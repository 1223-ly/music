import { describe, expect, it } from 'vitest'
import { createChunks, DEFAULT_CHUNK_SIZE } from '../chunk'

describe('createChunks', () => {
  it('按固定大小切分文件', () => {
    const file = new File([new ArrayBuffer(11)], 'a.bin')
    const chunks = createChunks(file, 5)
    expect(chunks.map((chunk) => chunk.size)).toEqual([5, 5, 1])
    expect(chunks[0]?.start).toBe(0)
    expect(chunks[0]?.end).toBe(5)
    expect(chunks[2]?.start).toBe(10)
    expect(chunks[2]?.end).toBe(11)
  })

  it('文件小于分片大小时只有一个分片', () => {
    const file = new File(['hello'], 'a.txt')
    expect(createChunks(file, DEFAULT_CHUNK_SIZE)).toHaveLength(1)
  })
})
