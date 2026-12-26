import { computed, ref, watch, type Ref, type WatchSource } from 'vue'

/** Rows of a long list shown at first, and added by each "show more" */
export const ROWS_PER_STEP = 30
/** Bookings: each takes the room of several rows, and those to act on come first */
export const BOOKINGS_PER_STEP = 10

/**
 * Show a long list in steps (with `ShowMore`): hundreds of people at once made a page of over a
 * hundred phone screens. Searching and counting still go through the whole `list`.
 *
 * @param restartOn what the user narrows the list with: another search starts from the top again.
 *   The list itself changing (a refresh, an account deleted) keeps what was opened.
 * @param step give `ShowMore` the same
 */
export function useShowMore<T>(list: Ref<T[]>, restartOn: WatchSource[], step = ROWS_PER_STEP) {
  const limit = ref(step)
  watch(restartOn, () => (limit.value = step))
  return {
    shown: computed(() => list.value.slice(0, limit.value)),
    showMore: () => {
      limit.value += step
    },
    /** Open the list as far as the row at `index` (e.g. one just added) */
    showUpTo: (index: number) => {
      while (index >= limit.value) limit.value += step
    }
  }
}
