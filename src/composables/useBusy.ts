import { reactive } from 'vue'

/**
 * One submission at a time: while the server hasn't answered, another click (or Enter) does
 * nothing, so an impatient double tap doesn't record the same thing twice. Show it with
 * `BusyButton`. A page with several independent buttons gives each its own key.
 *
 * @example
 *   const { isBusy, once } = useBusy()
 *   const save = () => once(async () => { await store.saveOnServer(form) })
 */
export function useBusy() {
  const running = reactive(new Set<string>())

  async function once(submit: () => unknown, key = ''): Promise<void> {
    if (running.has(key)) return
    running.add(key)
    try {
      await submit()
    } finally {
      running.delete(key)
    }
  }

  return { isBusy: (key = '') => running.has(key), once }
}
