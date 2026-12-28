/**
 * src/utils/api.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * 集中式 API 請求工具
 *
 * 功能：
 *   1. 統一 base URL（從 VITE_API_BASE_URL 環境變數讀取）
 *   2. 自動注入 JWT Authorization header
 *   3. 統一錯誤格式解析（ApiError），前端產生的錯誤訊息走 i18n
 *   4. 401 時以 Refresh Token 換發一次再重試（接上後端時，見 utils/backendMode.ts）；後端說登入已失效時通知
 *      onSessionExpired() 註冊的處理（App.vue：登出並回到登入頁）。伺服器暫時無法換發時保留登入，回報那個錯誤
 *   5. 逾時（預設 DEFAULT_TIMEOUT_MS）與呼叫端取消（AbortSignal）
 *   6. 204 No Content / 空 body 回傳 undefined
 *
 * 使用方式：
 *   import { apiGet, apiPost, apiPut, apiDelete } from '@/utils/api'
 *   const data = await apiGet<UserDTO>('/auth/me')
 *   const result = await apiPost<TokenDTO>('/auth/exchange', { code })
 *   await apiDelete<void>('/lecturers/l1')                      // 無回傳資料
 *   await apiGet<Report>('/stats', { timeoutMs: 60_000 })       // 較慢的請求
 *   await apiGet<Course[]>('/courses', { signal: ctrl.signal }) // 元件卸載時取消
 *
 * 錯誤碼（ApiError.code）：
 *   後端回傳的 error.code，或前端產生的 UNAUTHORIZED / TIMEOUT / NETWORK_ERROR /
 *   PARSE_ERROR / HTTP_<status>。呼叫端自行取消時拋出原本的 AbortError（非 ApiError）。
 *   docs/backend_api_spec.md 第 12 節列出的錯誤碼，訊息由前端依目前語系翻譯
 *   （i18n 的 api.codes.*）；其他錯誤碼（含 VALIDATION_ERROR，需指出哪個欄位）沿用後端訊息。
 *
 * 接上後端：設定 VITE_API_BASE_URL 並把 VITE_DEMO_MODE 設為 false（utils/backendMode.ts）。
 * 目前登入、註冊、登出、修改密碼與個人資料已改接（stores/parts/authBackend.ts），其他 store 依
 * docs/backend_phase1_plan.md 逐步改接。
 */

import { safeGet, safeRemove, safeSet } from '@/utils/storage'
import { translate as t, hasMessage } from '@/i18n'
import { usesBackend } from '@/utils/backendMode'

// ─── 常數 ────────────────────────────────────────────────────────────────────

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''

/** 預設逾時（毫秒）：從送出請求到讀完回應內容 */
export const DEFAULT_TIMEOUT_MS = 15_000

// ─── 型別 ────────────────────────────────────────────────────────────────────

/** 後端統一回應格式 */
export interface ApiResponse<T = unknown> {
  success: boolean
  data: T
  error?: {
    code: string
    message: string
  }
}

/** 各請求方法共用的選項 */
export interface RequestOptions {
  /** 不帶 Authorization header（登入、換 token 等公開 API） */
  skipAuth?: boolean
  /** 逾時毫秒數，預設 DEFAULT_TIMEOUT_MS；0 表示不設逾時 */
  timeoutMs?: number
  /** 呼叫端取消請求（例如元件卸載時）；取消時拋出原本的 AbortError */
  signal?: AbortSignal
  /** 帶這個 Access Token，不用保存的；遇到 401 不自動換發（登出時，Token 已先從這台裝置清除） */
  accessToken?: string
  /** 頁面關閉或離開後仍把請求送完（fetch 的 keepalive），例如登出 */
  keepalive?: boolean
}

/** API 呼叫失敗時拋出的錯誤 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

// ─── Token 管理 ───────────────────────────────────────────────────────────────

/** 從 localStorage 讀取 Access Token */
function getAccessToken(): string {
  return safeGet<string>('superstart_access_token', '')
}

const ACCESS_KEY = 'superstart_access_token'
const REFRESH_KEY = 'superstart_refresh_token'

/** 登入或換發後保存 Token */
export function saveTokens(accessToken: string, refreshToken: string): void {
  safeSet(ACCESS_KEY, accessToken)
  safeSet(REFRESH_KEY, refreshToken)
}

/** 目前保存的 Token（沒有時為空字串） */
export function storedTokens(): { access: string; refresh: string } {
  return { access: getAccessToken(), refresh: safeGet<string>(REFRESH_KEY, '') }
}

/** 清除所有 Token（登出時使用） */
export function clearTokens(): void {
  safeRemove(ACCESS_KEY)
  safeRemove(REFRESH_KEY)
}

/** Whether this device holds a sign-in to the backend */
export function hasTokens(): boolean {
  return !!getAccessToken() || !!safeGet<string>(REFRESH_KEY, '')
}

let sessionExpiredHandler: (() => void) | null = null

/**
 * What to do when the sign-in has ended on the server (the Refresh Token expired, was revoked, or
 * the account changed): App.vue signs out and goes to the login page. Returns a function that
 * removes the handler.
 */
export function onSessionExpired(handler: () => void): () => void {
  sessionExpiredHandler = handler
  return () => {
    if (sessionExpiredHandler === handler) sessionExpiredHandler = null
  }
}

// ─── Refresh Token 機制 ───────────────────────────────────────────────────────

let _isRefreshing = false
let _refreshPromise: Promise<ApiError | null> | null = null

const signInEnded = () => new ApiError(401, 'UNAUTHORIZED', t('api.errors.unauthorized'))

/**
 * 以 Refresh Token 向後端換發新的 Token（POST /auth/refresh）。成功時回傳 null，否則回傳原因。
 * 後端說登入已失效（過期、已撤銷、帳號已變更或停用）時清除 Token；連不上、伺服器重啟或忙碌（5xx、429）
 * 不代表登入失效，保留 Token，下一個請求再試。示範模式沒有後端，一律失敗。
 */
async function refreshToken(): Promise<ApiError | null> {
  if (!usesBackend()) return signInEnded()
  const refresh = safeGet<string>(REFRESH_KEY, '')
  if (!refresh) return signInEnded()
  try {
    const { res, text } = await send(
      API_BASE + '/auth/refresh',
      {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh })
      },
      {}
    )
    const tokens = parseResponse<{ accessToken: string; refreshToken: string }>(res, text)
    saveTokens(tokens.accessToken, tokens.refreshToken)
    return null
  } catch (err) {
    if (!(err instanceof ApiError)) throw err
    if (err.status !== 401 && err.code !== 'ACCOUNT_DISABLED') return err
    clearTokens()
    return signInEnded()
  }
}

async function ensureTokenRefreshed(): Promise<ApiError | null> {
  if (_isRefreshing && _refreshPromise) return _refreshPromise
  _isRefreshing = true
  _refreshPromise = refreshToken().finally(() => {
    _isRefreshing = false
    _refreshPromise = null
  })
  return _refreshPromise
}

// ─── 核心 Fetch ───────────────────────────────────────────────────────────────

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

let writesStarted = 0
let writesFinished = 0

/**
 * Whether what is asked for from now on can be trusted to hold every change made here: call it
 * before a background refresh, and the function it returns afterwards. False when a change was
 * being sent meanwhile: an answer from just before it would put the old value back on screen.
 */
export function watchWrites(): () => boolean {
  const before = writesFinished
  return () => writesStarted === before && writesFinished === before
}

async function request<T>(
  method: Method,
  path: string,
  body?: unknown,
  options: RequestOptions = {}
): Promise<T> {
  if (method === 'GET') return requestOnce<T>(method, path, body, options)
  writesStarted++
  try {
    return await requestOnce<T>(method, path, body, options)
  } finally {
    writesFinished++
  }
}

async function requestOnce<T>(
  method: Method,
  path: string,
  body?: unknown,
  options: RequestOptions & { isRetry?: boolean } = {}
): Promise<T> {
  const url = API_BASE + path
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  if (!options.skipAuth) {
    const token = options.accessToken ?? getAccessToken()
    if (token) headers['Authorization'] = 'Bearer ' + token
  }

  const { res, text } = await send(
    url,
    { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined },
    options
  )

  // 401 → 換發 Token 再重試一次。不帶 Token 的請求（登入、註冊）的 401 是它本身的結果
  // （如 INVALID_CREDENTIALS），照常回報
  if (
    res.status === 401 &&
    !options.skipAuth &&
    options.accessToken === undefined &&
    !options.isRetry
  ) {
    const hadSignIn = hasTokens()
    const problem = await ensureTokenRefreshed()
    if (!problem) {
      return requestOnce<T>(method, path, body, { ...options, isRetry: true })
    }
    // The sign-in ended on the server (not just a server in trouble: the tokens are gone)
    if (hadSignIn && !hasTokens()) sessionExpiredHandler?.()
    throw problem
  }

  return parseResponse<T>(res, text)
}

/**
 * 送出請求並讀完回應內容。逾時涵蓋整段（含讀取 body），
 * 逾時 → TIMEOUT、連線失敗 → NETWORK_ERROR；呼叫端取消則拋出原本的 AbortError。
 */
async function send(
  url: string,
  init: RequestInit,
  { timeoutMs = DEFAULT_TIMEOUT_MS, signal, keepalive }: RequestOptions
): Promise<{ res: Response; text: string }> {
  // Already cancelled by the caller: don't send at all
  signal?.throwIfAborted()

  const controller = new AbortController()
  let timedOut = false
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true
          controller.abort()
        }, timeoutMs)
      : null
  const forwardAbort = () => controller.abort()
  signal?.addEventListener('abort', forwardAbort, { once: true })

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      ...(keepalive ? { keepalive: true } : {})
    })
    const text = await res.text()
    return { res, text }
  } catch (err) {
    if (timedOut) throw new ApiError(0, 'TIMEOUT', t('api.errors.timeout'))
    if (signal?.aborted) throw err
    throw new ApiError(0, 'NETWORK_ERROR', t('api.errors.network'))
  } finally {
    if (timer !== null) clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}

/** The message for a documented error code in the current language, if there is one */
function codeMessage(code: string): string | undefined {
  const key = `api.codes.${code}`
  return hasMessage(key) ? t(key) : undefined
}

/** Seconds to wait from a Retry-After header (seconds, or an HTTP date), if it says */
function retryAfterSeconds(res: Response): number | undefined {
  const value = res.headers.get('Retry-After')?.trim()
  if (!value) return undefined
  if (/^\d+$/.test(value)) return Number(value)
  const at = Date.parse(value)
  return Number.isNaN(at) ? undefined : Math.max(0, Math.round((at - Date.now()) / 1000))
}

/**
 * Too many attempts (login, invite code...): say how long to wait when the server says. Read
 * before the body, which may be a proxy's plain-text page rather than our JSON.
 */
function tooManyRequests(res: Response): ApiError {
  const seconds = retryAfterSeconds(res)
  const message =
    seconds && seconds > 0
      ? t('api.errors.tooManyRequestsIn', { minutes: Math.ceil(seconds / 60) })
      : t('api.codes.TOO_MANY_REQUESTS')
  return new ApiError(429, 'TOO_MANY_REQUESTS', message)
}

/** 解析後端統一回應格式；空 body（如 204）成功時回傳 undefined。 */
function parseResponse<T>(res: Response, text: string): T {
  if (res.status === 429) throw tooManyRequests(res)

  const httpError = () =>
    new ApiError(res.status, `HTTP_${res.status}`, t('api.errors.http', { status: res.status }))

  if (text.trim() === '') {
    if (res.ok) return undefined as T
    throw httpError()
  }

  let data: ApiResponse<T>
  try {
    data = JSON.parse(text)
  } catch {
    data = null as unknown as ApiResponse<T>
  }
  if (typeof data !== 'object' || data === null) {
    // 非 JSON（或非物件）的回應，例如反向代理回傳的 502 HTML 錯誤頁，視為 HTTP 錯誤
    if (!res.ok) throw httpError()
    throw new ApiError(res.status, 'PARSE_ERROR', t('api.errors.parse'))
  }

  if (!res.ok || !data.success) {
    // 優先使用後端提供的 code / message，缺的部分用前端預設值補上
    const fallback = res.ok
      ? new ApiError(res.status, 'UNKNOWN', t('api.errors.parse'))
      : httpError()
    const code = data.error?.code ?? fallback.code
    throw new ApiError(
      res.status,
      code,
      codeMessage(code) ?? data.error?.message ?? fallback.message
    )
  }

  return data.data
}

// ─── 公開 API 方法 ────────────────────────────────────────────────────────────

/** GET 請求 */
export function apiGet<T>(path: string, options?: RequestOptions): Promise<T> {
  return request<T>('GET', path, undefined, options)
}

/** POST 請求 */
export function apiPost<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>('POST', path, body, options)
}

/** PUT 請求 */
export function apiPut<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>('PUT', path, body, options)
}

/** PATCH 請求 */
export function apiPatch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>('PATCH', path, body, options)
}

/** DELETE 請求 */
export function apiDelete<T>(path: string, options?: RequestOptions): Promise<T> {
  return request<T>('DELETE', path, undefined, options)
}
