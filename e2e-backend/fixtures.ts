/**
 * Helpers for the tests against a running SSLecture_backend: sign in through the page, and talk to
 * the API directly to set things up or check what the server has.
 */
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test'
import { API_URL } from '../playwright.backend.config'

export { expect }

/** The demo accounts the backend creates in dev (Liquibase, docs/database_schema.md 7.3) */
export const DEMO_PASSWORD = '123456'
export const STRONG_PASSWORD = 'Abc123!x'

let seq = 0
/** A username no other run has used */
export function newUsername(prefix = 'e2e'): string {
  seq++
  return `${prefix}.${Date.now().toString(36)}${seq}`
}

/** Something a test made, to undo afterwards (see Api.afterwards) */
export interface Cleanup {
  what: string
  method: string
  path: string
  token?: string
}

export class Api {
  private readonly request: APIRequestContext
  /** What to undo after the test (see afterwards) */
  private cleanups: Cleanup[] = []

  constructor(request: APIRequestContext) {
    this.request = request
  }

  /**
   * Undo something once the test is over, passed or failed: send `method path` with `token`
   * (the demo admin's when left out). The tests share the backend's demo accounts (teacher,
   * pastor, …): what a test leaves on them (a pending booking, a student in their care, a newly
   * bound parent) would show up in every later run until the database is reset, and change what
   * the next tests see, such as the count on a tab.
   */
  afterwards(what: string, method: string, path: string, token?: string): void {
    this.cleanups.push({ what, method, path, token })
  }

  /** Delete `username` after the test, with what still points at them (the server clears it) */
  deleteUserAfterwards(username: string): void {
    this.afterwards(`account ${username}`, 'DELETE', `/admin/users/${username}`)
  }

  /**
   * Take over the clean-ups so far, to run later with runCleanups: for data a beforeAll sets up
   * for every test in a file (the hook's own clean-up would remove it before the tests run)
   */
  takeCleanups(): Cleanup[] {
    const taken = this.cleanups
    this.cleanups = []
    return taken
  }

  /** Run clean-ups, newest first; one that fails is reported and the rest still run */
  async runCleanups(cleanups: Cleanup[] = this.takeCleanups()): Promise<void> {
    let admin = ''
    for (const { what, method, path, token } of [...cleanups].reverse()) {
      try {
        if (!token && !admin) {
          // no assertion here: a clean-up must not fail the test
          const { json } = await this.call<{ accessToken: string }>('POST', '/auth/login', {
            identifier: 'admin',
            password: DEMO_PASSWORD
          })
          admin = json?.data?.accessToken ?? ''
        }
        const { status } = await this.call(method, path, undefined, token ?? admin)
        if (status >= 400 && status !== 404) console.warn(`clean-up of ${what}: HTTP ${status}`)
      } catch (err) {
        console.warn(`clean-up of ${what} failed:`, err)
      }
    }
  }

  async call<T>(method: string, path: string, body?: unknown, token?: string) {
    const res = await this.request.fetch(API_URL + path, {
      method,
      data: body,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    const json = (await res.json().catch(() => null)) as {
      success: boolean
      data: T
      error?: { code: string }
    } | null
    return { status: res.status(), json }
  }

  /** Sign in; returns the access token */
  async token(username: string, password: string): Promise<string> {
    const { status, json } = await this.call<{ accessToken: string }>('POST', '/auth/login', {
      identifier: username,
      password
    })
    expect(status, `sign in as ${username}`).toBe(200)
    return json!.data.accessToken
  }

  /** Register a student of 愛與話語 (deleted again after the test) */
  async register(username: string, password = STRONG_PASSWORD): Promise<void> {
    const { status, json } = await this.call('POST', '/auth/register', {
      username,
      password,
      church: '愛與話語'
    })
    expect(status, JSON.stringify(json)).toBe(200)
    this.deleteUserAfterwards(username)
  }

  /** Whether the backend has the admin API (step 2 of the backend plan) */
  async hasAdminApi(adminToken: string): Promise<boolean> {
    const { status } = await this.call('GET', '/admin/users?pageSize=1', undefined, adminToken)
    return status === 200
  }

  /** Whether the backend has the care API (step 3: who sees whom, mentors, parents) */
  async hasCareApi(token: string): Promise<boolean> {
    const { status } = await this.call('GET', '/users', undefined, token)
    return status === 200
  }

  /** Whether the backend has courses, lecturers and listening records (step 4) */
  async hasProgressApi(token: string): Promise<boolean> {
    const { status } = await this.call('GET', '/courses', undefined, token)
    return status === 200
  }

  /** Register a student of 愛與話語 and give them a gender (as an admin) */
  async student(prefix: string, gender: 'male' | 'female', adminToken: string): Promise<string> {
    const username = newUsername(prefix)
    await this.register(username)
    const { status, json } = await this.call(
      'PUT',
      `/users/${username}/gender`,
      { gender },
      adminToken
    )
    expect(status, JSON.stringify(json)).toBe(200)
    return username
  }
}

export const test = base.extend<{ api: Api }>({
  api: async ({ request }, use) => {
    const api = new Api(request)
    await use(api)
    await api.runCleanups()
  }
})

/** Sign in through the login page and wait for the home page */
export async function signIn(page: Page, username: string, password: string, remember = false) {
  await page.goto('login')
  await page.fill('#login-username', username)
  await page.fill('#login-password', password)
  if (remember) await page.check('#login-remember')
  await page.locator('form.auth-form button[type=submit]').first().click()
  await page.waitForURL((url) => !url.pathname.endsWith('/login'))
}

/** The tokens the page keeps */
export function storedTokens(page: Page) {
  return page.evaluate(() => ({
    access: JSON.parse(localStorage.getItem('superstart_access_token') ?? 'null') as string | null,
    refresh: JSON.parse(localStorage.getItem('superstart_refresh_token') ?? 'null') as string | null
  }))
}
