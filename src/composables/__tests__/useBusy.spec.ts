import { describe, it, expect, vi } from 'vitest'
import { useBusy } from '@/composables/useBusy'

describe('useBusy', () => {
  it('runs one submission at a time, each key on its own', async () => {
    const { isBusy, once } = useBusy()
    let finish = () => {}
    const slow = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const other = vi.fn()
    const first = once(slow, 'a')
    void once(slow, 'a')
    void once(other, 'b')
    expect(slow).toHaveBeenCalledTimes(1)
    expect(other).toHaveBeenCalledTimes(1)
    expect([isBusy('a'), isBusy('c')]).toEqual([true, false])
    finish()
    await first
    expect(isBusy('a')).toBe(false)
  })

  it('is free again after a failure', async () => {
    const { isBusy, once } = useBusy()
    await expect(once(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
    expect(isBusy()).toBe(false)
  })
})
