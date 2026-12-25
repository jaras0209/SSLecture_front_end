import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { useLoadParts } from '@/composables/useLoadParts'
import { QUIET_MS, REFRESH_AFTER_MS, REFRESH_EVERY_MS } from '@/composables/useAutoRefresh'
import { useToastProvider } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import * as session from '@/utils/session'
import { apiPost } from '@/utils/api'
import { mountPrepared } from '@/__tests__/helpers'

const ok = () => Promise.resolve({ success: true, message: '' })
const down = () => Promise.resolve({ success: false, message: '連線失敗' })

describe('useLoadParts: a page that stays open', () => {
  let visibility: DocumentVisibilityState = 'visible'

  beforeEach(() => {
    vi.stubEnv('VITE_DEMO_MODE', 'false')
    vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    visibility = 'visible'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
    vi.spyOn(session, 'sessionExpired').mockReturnValue(false)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function open(a = vi.fn(ok), b = vi.fn(ok)) {
    let loaded!: ReturnType<typeof useLoadParts<'a' | 'b'>>
    const Page = defineComponent({
      setup() {
        loaded = useLoadParts({ a, b })
        return () => h('div')
      }
    })
    const { wrapper } = mountPrepared(Page, () => {
      useAuthStore().currentUser = {
        username: 'me',
        role: 'teacher',
        loginMethod: 'credentials'
      }
    })
    await flushPromises()
    return { a, b, wrapper, ...loaded }
  }
  const pass = (ms: number) => vi.setSystemTime(Date.now() + ms)
  async function comeBack() {
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
  }

  it('asks again once, only after a while and only when the page is on screen', async () => {
    const { a, wrapper } = await open()
    await comeBack()
    expect(a).toHaveBeenCalledTimes(1)

    pass(REFRESH_AFTER_MS)
    visibility = 'hidden'
    await comeBack()
    expect(a).toHaveBeenCalledTimes(1)

    visibility = 'visible'
    await comeBack() // both events, one refresh
    expect(a).toHaveBeenCalledTimes(2)
    expect(a).toHaveBeenLastCalledWith('me', true)

    pass(REFRESH_AFTER_MS)
    wrapper.unmount()
    await comeBack()
    expect(a).toHaveBeenCalledTimes(2)
  })

  it('refreshes every few minutes on screen, but not under a busy pointer or when hidden', async () => {
    const { a } = await open()
    await vi.advanceTimersByTimeAsync(REFRESH_EVERY_MS - 1000)
    expect(a).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event('pointermove'))
    await vi.advanceTimersByTimeAsync(QUIET_MS - 5000)
    expect(a).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(QUIET_MS)
    expect(a).toHaveBeenCalledTimes(2)

    visibility = 'hidden'
    await vi.advanceTimersByTimeAsync(3 * REFRESH_EVERY_MS)
    expect(a).toHaveBeenCalledTimes(2)
  })

  it('never says "loading"; what fails stays as it was, silently', async () => {
    let finish = () => {}
    const { a, b, parts } = await open()
    a.mockImplementation(() => new Promise((r) => (finish = () => void ok().then(r))))
    b.mockImplementation(down)
    pass(REFRESH_AFTER_MS)
    await comeBack()
    expect(parts).toEqual({ a: 'ready', b: 'ready' })
    finish()
    await flushPromises()
    expect(parts).toEqual({ a: 'ready', b: 'ready' })
    expect(useToastProvider().toasts.value).toEqual([])
  })

  it('makes up for a part that could not be loaded before', async () => {
    const { b, parts } = await open(vi.fn(ok), vi.fn(down))
    expect(parts.b).toBe('failed')
    b.mockImplementation(ok)
    pass(REFRESH_AFTER_MS)
    await comeBack()
    expect(parts.b).toBe('ready')
  })

  it('asks once more when a change was saved meanwhile (the answer may predate it)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{"success":true,"data":null}')))
    )
    const { a } = await open()
    a.mockImplementationOnce(async () => {
      await apiPost('/notes', {})
      return ok()
    })
    pass(REFRESH_AFTER_MS)
    await comeBack()
    expect(a).toHaveBeenCalledTimes(3) // opening, the refresh, and once more
  })

  it('asks for nothing when the time to stay signed in is over', async () => {
    const { a } = await open()
    vi.mocked(session.sessionExpired).mockReturnValue(true)
    pass(REFRESH_AFTER_MS)
    await comeBack()
    expect(a).toHaveBeenCalledTimes(1)
  })
})
