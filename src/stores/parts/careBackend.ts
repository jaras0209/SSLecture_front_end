/**
 * @file src/stores/parts/careBackend.ts
 * @description 可見範圍內的帳號、關懷配對、家長綁定、性別：呼叫後端的版本（usesBackend() 時，見 utils/backendMode.ts）。
 *
 * 端點見 docs/backend_api_spec.md 第 6 節；「誰看得到誰」由後端決定（與 src/utils/scope.ts 相同的規則），
 * 前端把回應放進原本的資料（`usersDb`、`studentTeacherDb`），所以畫面上的規則與清單照常運作。
 */
import type { Gender, LoginMethod, UserRole } from '@/types/auth'
import type { StudentTeacherDb } from '@/types/courses'
import { apiDelete, apiGet, apiPost, apiPut } from '@/utils/api'

/** `GET /users` 的一筆（不含信箱） */
export interface MemberView {
  username: string
  role: UserRole
  church?: string | null
  displayName?: string | null
  realName?: string | null
  gender?: Gender | null
  avatarUrl?: string | null
  loginMethod: LoginMethod
  childUsernames?: string[] | null
  createdAt?: string | null
  lastAttendedAt?: string | null
  lastLoginAt?: string | null
  lastActiveAt?: string | null
}

interface AssignmentView {
  studentUsername: string
  teacher?: string | null
  pastor?: string | null
  /** Their names: a student sees no account but their own, and a teacher may not see the pastor's */
  teacherName?: string | null
  pastorName?: string | null
}

/** The names in assignments, by username */
export function caretakerNames(list: AssignmentView[]): Record<string, string> {
  const names: Record<string, string> = {}
  for (const a of list) {
    if (a.teacher && a.teacherName) names[a.teacher] = a.teacherName
    if (a.pastor && a.pastorName) names[a.pastor] = a.pastorName
  }
  return names
}

/** `POST /auth/invite-codes/preview` (no students: a parent types their children's usernames) */
export interface InvitePreview {
  role: UserRole
  church?: string | null
  expiresAt: string
}

/** An account as the app keeps it (no password: the server keeps that) */
export function memberRecord(m: MemberView) {
  return {
    passwordHash: '',
    role: m.role,
    church: m.church ?? undefined,
    childUsernames: m.role === 'parent' ? (m.childUsernames ?? []) : undefined,
    displayName: m.displayName ?? undefined,
    realName: m.realName ?? undefined,
    gender: m.gender ?? undefined,
    avatarUrl: m.avatarUrl ?? undefined,
    loginMethod: m.loginMethod,
    createdAt: m.createdAt ?? undefined,
    lastAttendedAt: m.lastAttendedAt ?? undefined,
    lastLoginAt: m.lastLoginAt ?? undefined,
    lastActiveAt: m.lastActiveAt ?? undefined
  }
}

/** `GET /parent-bindings/recent`: a parent bound to a student in the last 14 days */
export interface RecentBinding {
  parentUsername: string
  /** The parent's display name, or their username without one */
  parentName: string
  studentUsername: string
  boundAt: string
}

/** New parent bindings the signed-in mentor, pastor or admin should check */
export function fetchRecentBindings(): Promise<RecentBinding[]> {
  return apiGet<RecentBinding[]>('/parent-bindings/recent')
}

/** The accounts the signed-in person may see (and themselves) */
export function fetchMembers(): Promise<MemberView[]> {
  return apiGet<MemberView[]>('/users')
}

/** The caretakers of the students the signed-in person may see, as studentTeacherDb */
export async function fetchAssignments(): Promise<{
  caretakers: StudentTeacherDb
  names: Record<string, string>
}> {
  const list = await apiGet<AssignmentView[]>('/assignments')
  return {
    caretakers: Object.fromEntries(
      list.map((a) => [
        a.studentUsername,
        { teacher: a.teacher ?? undefined, pastor: a.pastor ?? undefined }
      ])
    ),
    names: caretakerNames(list)
  }
}

export function assignOnServer(
  student: string,
  role: 'teacher' | 'pastor',
  username: string
): Promise<AssignmentView> {
  return apiPut(`/assignments/${encodeURIComponent(student)}`, { [role]: username })
}

export function unassignOnServer(student: string, role: 'teacher' | 'pastor'): Promise<void> {
  return apiDelete(`/assignments/${encodeURIComponent(student)}/${role}`)
}

export function bindOnServer(
  parent: string,
  student: string
): Promise<{ parentUsername: string; children: string[] }> {
  return apiPut(`/parents/${encodeURIComponent(parent)}/children/${encodeURIComponent(student)}`)
}

export function unbindOnServer(
  parent: string,
  student: string
): Promise<{ parentUsername: string; children: string[] }> {
  return apiDelete(`/parents/${encodeURIComponent(parent)}/children/${encodeURIComponent(student)}`)
}

export function setGenderOnServer(
  username: string,
  gender: Gender | undefined
): Promise<{ username: string; gender?: Gender | null; mentorMismatch: boolean }> {
  return apiPut(`/users/${encodeURIComponent(username)}/gender`, { gender: gender ?? null })
}

export function previewInviteOnServer(code: string): Promise<InvitePreview> {
  return apiPost('/auth/invite-codes/preview', { code }, { skipAuth: true })
}
