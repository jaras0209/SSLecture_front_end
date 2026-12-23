/** The names an account can be found by */
interface Named {
  realName?: string
  displayName?: string
}

/**
 * Whether what was typed in a search box is part of a person's real name, nickname or username
 * (any case, spaces around it ignored). An empty search matches everyone.
 */
export function matchesPerson(query: string, username: string, account?: Named): boolean {
  const q = query.trim().toLowerCase()
  return [account?.realName, account?.displayName, username].some(
    (name) => !q || !!name?.toLowerCase().includes(q)
  )
}
