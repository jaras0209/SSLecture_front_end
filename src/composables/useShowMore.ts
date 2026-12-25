import { computed, ref, watch, type Ref, type WatchSource } from 'vue'

/** Rows of a long list shown at first, and added by each "show more" */
export const ROWS_PER_STEP = 30

/**
 * Show a long list in steps (with `ShowMore`): hundreds of people at once made a page of over a
 * hundred phone screens. Searching and counting still go through the whole `list`.
 *
 * @param restartOn what the user narrows the list with: another search starts from the top again.
 *   The list itself changing (a refresh, an account deleted) keeps what was opened.
 */
export function useShowMore<T>(list: Ref<T[]>, restartOn: WatchSource[]) {
  const limit = ref(ROWS_PER_STEP)
  watch(restartOn, () => (limit.value = ROWS_PER_STEP))
  return {
    shown: computed(() => list.value.slice(0, limit.value)),
    showMore: () => {
      limit.value += ROWS_PER_STEP
    }
  }
}
