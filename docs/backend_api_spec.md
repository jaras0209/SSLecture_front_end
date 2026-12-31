# SSLecture 後端 API 規格文件

> **文件版本**：v1.25.0
> **最後更新**：2026-12-28
> **前端版本**：Vue 3 + TypeScript（目前以 localStorage 模擬，待串接）
> **後端**：[`SSLecture_backend`](https://github.com/jaras0209/SSLecture_backend)（Spring Boot 4 + Spring Security；OAuth2 Client + JWT）
> **相關文件**：[文件導覽](./README.md)・[資料庫設計](./database_schema.md)・[社群登入](./oauth2_social_login_spec.md)・各版本異動見文末[版本紀錄](#版本紀錄)

---

## 目錄

1. [通用規範](#1-通用規範)（含[可見範圍規則](#可見範圍規則誰看得到誰)）
2. [認證 Auth](#2-認證-auth)（含 OAuth2 社群登入）
3. [課程 Courses](#3-課程-courses)
4. [聽課紀錄 Listen Sessions](#4-聽課紀錄-listen-sessions)
5. [講師管理 Lecturers](#5-講師管理-lecturers)
6. [學員關懷配對 Assignments](#6-學員關懷配對-assignments)（含家長綁定、性別）
7. [閃耀計畫 Shining Project](#7-閃耀計畫-shining-project)
8. [管理員 Admin](#8-管理員-admin)
9. [年度教學統計 Teaching Stats](#9-年度教學統計-teaching-stats)
10. [聽課預約 Booking System](#10-聽課預約-booking-system)
11. [資料模型定義](#11-資料模型定義)
12. [錯誤碼一覽](#12-錯誤碼一覽)
13. [前端串接遷移指南](#13-前端串接遷移指南)

附錄：[版本紀錄](#版本紀錄)

> **OAuth2 社群登入詳細設計**：請參閱 [`docs/oauth2_social_login_spec.md`](./oauth2_social_login_spec.md)，
> 內含 Google / LINE 完整流程、Spring Boot SecurityConfig、前端 LoginCallback、onboarding 流程等。

---


## 1. 通用規範

### Base URL
```
https://api.sslecture.example.com/v1
```

### 請求格式
- Content-Type: `application/json`
- 字元編碼：`UTF-8`

### 認證方式
所有需要登入的 API 須在 Header 帶上 JWT Token：
```
Authorization: Bearer <access_token>
```

### 可見範圍規則（誰看得到誰）

前端規則集中在 `src/utils/scope.ts`；目前只在瀏覽器端過濾，**後端必須在每個回傳或修改學員資料的
API 套用同樣的規則**，否則前端的限制可以被繞過。以下各節的「只能查詢其管理的學員」都指這張表：

| 檢視者 | 看得到的學員 |
|--------|--------------|
| `teacher` | 同教會、**同性別**的學員；教師或學員任一方尚未設定 `gender` 時看不到 |
| `pastor` | 同教會的所有學員（不分性別） |
| `admin` / SS 中央（無所屬教會） | 所有學員 |
| `parent` | 綁定的孩子（見[家長綁定](#家長綁定-parent-bindings)） |
| `student` | 只有自己 |

**講師例外**：講師資料（`Lecturer`）若連結到教師或牧者帳號（`linkedUsername`），該帳號在**自己授課的預約**
（`session.lecturerId` 屬於自己）中看得到全部學員，不分性別，並可記錄出席；學員名冊等其他 API 仍依上表。
對應前端 `canViewAttendee()`。

**同一預約中看不到的學員**：教師管理的預約若含有其看不到的學員（例如資料是在規則實施前建立的），
回應中不列出這些學員，只回傳人數 `hiddenAttendeeCount`。

### 時間格式

- **使用者選的時間**（聽課時間 `listenedAt`、預約時間 `proposedAt` / `confirmedAt`）：`YYYY-MM-DDTHH:mm`，**不帶時區**，
  代表台灣時間（`Asia/Taipei`）。後端以台灣時間解讀後儲存，回傳同樣格式
- **系統時間戳記**（`createdAt`、`updatedAt`、`lastLoginAt` 等）：ISO 8601，UTC（例如 `2026-10-28T06:30:00.000Z`）
- 詳見 `docs/database_schema.md` 5.14

### 識別碼

各資源的 `id` 由後端產生（UUID），前端一律當不透明字串，不解析內容。前端 mock 期間的 `sess_...`、`l_...` 等格式只是暫時的。
預約學員沒有自己的 `id`，以「場次 + 學員帳號」定位。

### 標準回應格式

#### 成功
```json
{
  "success": true,
  "data": { ... }
}
```

#### 失敗
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "請先登入"
  }
}
```

### 嘗試次數限制

可以拿來「猜」的 API 都要限制嘗試次數，否則接上網路後就能用程式把密碼或邀請碼一個個試過去：
邀請碼就是註冊成該角色（含管理員）的唯一憑證，密碼最短只要 6 個字元。

| API | 建議限制（同時以「帳號」與「來源 IP」各算一份） |
|-----|-----------------------------------------------|
| `POST /auth/login` | 同一帳號 15 分鐘內失敗 5 次 → 鎖 15 分鐘；同一 IP 15 分鐘內失敗 20 次 → 鎖 15 分鐘 |
| `POST /auth/register`、`PUT /auth/complete-profile`（帶邀請碼） | 同一 IP 每小時邀請碼或家長填寫的孩子帳號錯誤 10 次 → 鎖 1 小時 |
| `POST /auth/register`（沒有邀請碼） | 同一 IP 每小時 20 次，**成功失敗都算**（防止大量建立假帳號，也讓「帳號已被使用」不能被大量用來試出有哪些帳號）；上限可調（後端 `REGISTRATIONS_PER_HOUR`）。教會以同一個網路一次讓很多學員註冊時，請改發學員的邀請碼（不受這個限制） |
| `POST /auth/password/forgot` | 同一帳號每小時 3 封、同一 IP 每小時 10 次（避免被拿來大量寄信） |
| `POST /auth/password/reset`、`POST /auth/exchange` | 同一 IP 每 15 分鐘 20 次 |
| 修改密碼（`POST /auth/reset-password` 改自己的密碼） | 同一帳號 15 分鐘內目前密碼錯誤 5 次 → 鎖 15 分鐘 |

- 超過時回 `429 TOO_MANY_REQUESTS`，並在 `Retry-After` 標頭給還要等幾秒；前端據此顯示「請 N 分鐘後再試」
  （`src/utils/api.ts`）。被鎖期間即使這次是對的也照樣回 429，否則鎖住沒有意義。
- 只計算**失敗**的嘗試，成功後清除該帳號的計數。
- 不讓回應洩漏帳號是否存在：登入時帳號不存在與密碼錯誤都回 `401 INVALID_CREDENTIALS`（前端模擬登入也一樣），
  忘記密碼不論帳號是否存在都回相同的成功訊息；被鎖的帳號與不存在的帳號同樣回 429。
- 記錄被鎖的事件，讓管理員看得到有人在試。

### 跨網域（CORS）

前端部署在 GitHub Pages（`https://jaras0209.github.io/SSLecture_front_end/`），API 在另一個網域，
瀏覽器會先送預檢請求（`OPTIONS`），後端須允許：

| 項目 | 設定 |
|------|------|
| `Access-Control-Allow-Origin` | 前端的來源（正式：`https://jaras0209.github.io`；開發：`http://localhost:5173`）；**不可用 `*`** |
| `Access-Control-Allow-Methods` | `GET, POST, PUT, PATCH, DELETE, OPTIONS` |
| `Access-Control-Allow-Headers` | `Authorization, Content-Type` |
| `Access-Control-Expose-Headers` | `Retry-After`（前端用來顯示「請 N 分鐘後再試」） |
| `Access-Control-Max-Age` | 例如 `600`，減少預檢次數 |

- Token 以 `Authorization` 標頭傳送，不用 Cookie，所以不需要 `Access-Control-Allow-Credentials`
- 社群登入完成後，後端導回前端的 `/SSLecture_front_end/login/callback?code=...`（見 OAuth 文件）
- 前端的內容安全政策（CSP）只允許連線到 `VITE_API_BASE_URL` 的來源（`src/utils/csp.ts`）：
  API 網址改變時須更新該環境變數並重新建置前端，否則請求會被瀏覽器擋下
- 之後若改由自己的伺服器提供前端，請另加 `Content-Security-Policy` 回應標頭並包含 `frame-ancestors 'none'`
  （`<meta>` 版本的 CSP 無法設定此項）

### 欄位長度上限

所有文字欄位都有長度上限，單位為**字元**（中文、英文都算 1 個）。前端以 `maxlength` 擋住超過的輸入
（同一份清單在 `src/utils/limits.ts`），資料庫欄位也設為相同大小（`docs/database_schema.md` 5.16）。
後端須再檢查一次：超過時回 `400 VALIDATION_ERROR`，`error.message` 須說明是哪個欄位超過（前端直接顯示這段訊息）。

| 欄位 | 上限 | 用在 |
|------|------|------|
| 帳號 `username` | 30 | 註冊、建立帳號、首次社群登入（另有 3 字以上與字元規則） |
| 信箱 `email` | 254 | 註冊、建立帳號、`PATCH /auth/me` |
| 登入名稱 `identifier` | 254 | `POST /auth/login`（帳號或信箱） |
| 新密碼 | 64 | 註冊、修改密碼、建立帳號、重設密碼（見[密碼規則](#密碼規則)） |
| 邀請碼 | 20 | 註冊、首次社群登入 |
| 暱稱 `displayName` | 20 | `PATCH /auth/me`；從 Google / LINE 帶入的名稱超過時截斷 |
| 真實姓名 `realName` | 50 | `PATCH /auth/me` |
| 頭像網址 `avatarUrl` | 2048 | `PATCH /auth/me` |
| 講師名稱（講師名冊、聽課紀錄、預約、閃耀計畫的講者） | 50 | `/lecturers`、聽課紀錄的 `lecturer`、預約、閃耀計畫 |
| 專題主題名稱 | 50 | `/themes`、閃耀計畫的專題課 |
| 聽課心得 `notes` | 2000 | 聽課紀錄 |
| 心得回覆 | 1000 | `POST /progress/:username/:courseId/feedback` |
| 閃耀計畫：姓名 / 聚會教會 / 學校年級 | 50 / 100 / 50 | `PATCH /shining/:username` |
| 閃耀計畫：自訂挑戰 | 200 | `PATCH /shining/:username` |
| 預約：每段預習經文 / 預習說明 / 補充材料 | 100 / 2000 / 500 | 建立與修改預約 |
| 預約：取消原因 / 整場備註 | 500 / 2000 | 取消、完成預約 |
| 預約：每位學員的教師回饋 / 學員心得 | 1000 / 1000 | 完成預約、學員填寫心得 |

### 分頁格式（列表類 API）
```json
{
  "success": true,
  "data": {
    "items": [ ... ],
    "total": 100,
    "page": 1,
    "pageSize": 20
  }
}
```

---

## 2. 認證 Auth

### `POST /auth/login`
**說明**：帳號密碼登入，回傳 JWT Token

**權限**：公開

**Request Body**：
```json
{
  "identifier": "student01",
  "password": "123456",
  "rememberMe": false // 選填，預設 false；見「記住我與閒置登出」
}
```

**Response**：
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGci...",
    "refreshToken": "eyJhbGci...",
    "expiresIn": 3600,
    "user": {
      "id": "u_001",
      "username": "student01",
      "role": "student",
      "church": "愛與話語",
      "email": "student01@example.com",
      "avatarUrl": "https://...",
      "mustChangePassword": false,
      "previousLoginAt": "2026-11-08T01:30:00Z"
    }
  }
}
```

- `identifier`：帳號或信箱，去掉前後空白、不分大小寫比對（前端 `authStore.findUsername()`）
- `mustChangePassword = true` 時，這組 token 只能呼叫 `POST /auth/reset-password`（改自己的密碼）與
  `POST /auth/logout`，其他 API 回傳 `403 PASSWORD_CHANGE_REQUIRED`；前端會導向「請先設定新密碼」頁
- `previousLoginAt`：這一次之前最後一次登入的時間，第一次登入時不回傳。前端顯示為「上次登入」，讓本人看出帳號有沒有
  被別人用過；只有登入時知道，所以不在 `GET /auth/me` 裡

**錯誤**：
- `401 INVALID_CREDENTIALS`：帳號或密碼錯誤（帳號不存在也回這個，不透露帳號是否存在）
- `429 TOO_MANY_REQUESTS`：失敗太多次，暫時鎖住（見[嘗試次數限制](#嘗試次數限制)）
- `401 USE_SOCIAL_LOGIN`：此帳號沒有密碼，只能用 Google / LINE 登入
- `403 ACCOUNT_DISABLED`：帳號被停用

---

### `POST /auth/register`
**說明**：註冊新帳號。若有提供邀請碼（`inviteCode`），系統將驗證該邀請碼，並依邀請碼綁定的角色及教會配發權限。若未提供邀請碼，則強制註冊為一般學員（`student`），且必須指定所屬教會。

**權限**：公開

**Request Body**：
```json
{
  "username": "new_user",
  "email": "new_user@example.com", // 可選
  "password": "123456",
  "church": "愛與話語",          // 若無邀請碼或邀請碼未指定教會時必填
  "inviteCode": "SS-TCH-K7M2QX9D", // 可選
  "childUsernames": ["student01"]  // 只用於家長邀請碼
}
```

- `username`：去掉前後空白後轉小寫儲存；3–30 字元，只用英數字與 `. _ -`，不分大小寫不可重複
- `childUsernames`：邀請碼為 `parent` 時必填，由家長**自己填寫**孩子的帳號（不分大小寫、去掉前後空白，
  重複與空白的忽略），最多 10 位，註冊時一併建立綁定；沒有填寫或超過 10 位回 `400 VALIDATION_ERROR`。
  **每一位**都須是邀請碼教會中啟用的學員，否則整個註冊不成立，回 `400 CHILD_NOT_FOUND`：
  不存在、別的教會、不是學員都回同一個錯誤、不指出是哪一位，並計入邀請碼的[嘗試次數限制](#嘗試次數限制)，
  避免被用來猜其他孩子的帳號。其他角色忽略
- `email`：選填；去掉前後空白後轉小寫儲存，不分大小寫不可與其他帳號重複
- `password`：須符合[密碼規則](#密碼規則)

**Response**：
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "u_002",
      "username": "new_user",
      "role": "teacher",
      "church": "愛與話語"
    }
  }
}
```

**錯誤**：
- `400 INVALID_INVITE_CODE`：邀請碼無效、過期或已作廢
- `400 CHILD_NOT_FOUND`：家長填寫的孩子帳號有任何一位不是邀請碼教會的學員
- `429 TOO_MANY_REQUESTS`：邀請碼或孩子帳號錯誤太多次，或同一個 IP 沒有邀請碼的註冊太多次（見[嘗試次數限制](#嘗試次數限制)），暫時鎖住（見[嘗試次數限制](#嘗試次數限制)）
- `400 VALIDATION_ERROR`：帳號或信箱格式不符（訊息指出哪個欄位）
- `400 WEAK_PASSWORD`：密碼不符合[密碼規則](#密碼規則)
- `409 USERNAME_TAKEN`：帳號已被使用（不分大小寫）
- `409 EMAIL_TAKEN`：信箱已被其他帳號使用

### `POST /auth/invite-codes/preview`
**說明**：註冊前查看邀請碼會給的角色與教會。不使用邀請碼，可重複查詢。
不列出教會的學員：拿到家長邀請碼的人不應因此看到其他孩子的帳號，家長註冊時自己填寫孩子的帳號（`childUsernames`）。

**權限**：公開；錯誤次數與註冊共用邀請碼的[嘗試次數限制](#嘗試次數限制)

**Request Body**：
```json
{ "code": "SS-PAR-K7M2QX9D" }
```

**Response**：
```json
{
  "success": true,
  "data": {
    "role": "parent",
    "church": "愛與話語",
    "expiresAt": "2026-12-07T00:00:00Z"
  }
}
```

**錯誤**：`400 INVALID_INVITE_CODE`（無效、過期、已使用或作廢）、`429 TOO_MANY_REQUESTS`

#### 密碼規則

使用者自己設定的密碼（註冊、修改密碼）須為 6–64 個字元，並符合以下四項中的任兩項：

- 8 個字元以上
- 同時有大寫和小寫英文字母
- 包含數字
- 包含符號（英文字母與數字以外的任何字元）

前端在 `src/composables/usePasswordStrength.ts`（`passwordChecks()`、`isStrongEnough()`）檢查同一套規則，
畫面上的提示與規則清單也由此產生；後端須再檢查一次，不符合時回 `400 WEAK_PASSWORD`。
管理員建立帳號或重設密碼時不受此限，因為使用者下次登入須先換掉（`mustChangePassword`）。

上限 64 個字元：bcrypt 只取前 72 個位元組，超過的部分會被忽略。超過 64 字元回 `400 WEAK_PASSWORD`；
登入時的密碼欄位前端允許到 128 字元，讓既有的較長密碼仍能輸入。

---

### `POST /auth/reset-password`
**說明**：修改密碼。

**權限**：需登入（修改自己的密碼）或 Admin（重設他人密碼）

**Request Body**：
```json
{
  "username": "student01", // 可選，Admin 重設他人密碼時必填
  "oldPassword": "old_password", // 可選，若是修改自己密碼則必填
  "newPassword": "new_password"
}
```

**Response**：
```json
{ "success": true }
```

- Admin 重設他人密碼時，該帳號設為 `mustChangePassword = true`；使用者自己改密碼成功後清除
- 以 Google／LINE 登入、沒有密碼的帳號不可重設（`400 VALIDATION_ERROR`）：給它一組管理員知道的密碼，
  等於讓知道這組密碼的人能用帳號密碼登入並占用該帳號（前端 `authStore.adminResetPassword()` 也會拒絕）
- 修改自己的密碼時，`newPassword` 須符合[密碼規則](#密碼規則)（否則 `400 WEAK_PASSWORD`），且不可與目前密碼相同

---

### `POST /auth/refresh`
**說明**：使用 Refresh Token 換發新的 Access Token

**Request Body**：
```json
{
  "refreshToken": "eyJhbGci..."
}
```

**Response**：
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGci...",
    "expiresIn": 3600
  }
}
```

---

### `POST /auth/logout`
**說明**：登出（伺服器端將 Refresh Token 列入黑名單）

**權限**：需登入

前端先清除這台裝置的 Token，再以 `keepalive` 送出（關閉分頁也會送完）；Access Token 已過期（`401`）時，
以 Refresh Token 換發一次只為了登出，新的 Token 不保存（`src/stores/parts/authBackend.ts` 的 `backendLogout()`）。
後端撤銷後，同時進行的換發不會讓這個工作階段恢復（換發以條件式更新順延期限）。

**Response**：
```json
{ "success": true }
```

---

### `GET /auth/me`
**說明**：取得當前登入使用者的完整資料

**權限**：需登入

**Response**：
```json
{
  "success": true,
  "data": {
    "id": "u_001",
    "username": "student01",
    "role": "student",
    "church": "愛與話語",
    "displayName": "王小明",
    "realName": "王小明",
    "email": "ming@example.com",
    "gender": "male",
    "avatarUrl": "https://...",
    "loginMethod": "credentials",
    "mustChangePassword": false,
    "childUsernames": null,
    "restrictedPages": ["/shining"],
    "lastLoginAt": "2026-11-10T01:30:00Z",
    "createdAt": "2025-01-01T00:00:00Z"
  }
}
```

- `restrictedPages`：管理員對這個帳號關閉的頁面（見〈`GET /page-restrictions`〉），沒有時為 `[]`
- `mustChangePassword` 為 `true` 時前端只顯示「請先設定新密碼」頁（其他 API 也會回 `403 PASSWORD_CHANGE_REQUIRED`）
- `childUsernames` 只用於 `parent`，其他角色為 `null`；`loginMethod` 為 `google` / `line` 時沒有密碼，前端不顯示「修改密碼」

---

### `PATCH /auth/me`
**說明**：修改自己的個人資料（前端個人資料視窗，`authStore.updateProfile()`）

**權限**：需登入

**Request Body**（欄位均選填，只傳要改的）：
```json
{
  "displayName": "小明",
  "realName": "王小明",
  "avatarUrl": "https://api.dicebear.com/7.x/fun-emoji/svg?seed=ming",
  "email": "ming@example.com"
}
```

**規則**（全部檢查通過才寫入，不會只存一部分）：
- `displayName`、`realName`：去掉前後空白；空字串表示清除
- `avatarUrl`：只接受 `https://`、最長 2048 字元；空字串表示改回預設頭像。頭像會在每位看到的人的瀏覽器載入，
  其他網址可被用來追蹤誰在何時看了名冊（前端 `isAllowedAvatarUrl()`）
- `email`：同 `POST /auth/register` 的信箱規則（選填、小寫、不可與其他帳號重複）；空字串表示清除
- 角色、教會、性別、帳號名稱不能在這裡改（由管理員或牧者處理）

**Response**：更新後的使用者，格式同 `GET /auth/me`

**錯誤**：
- `400 VALIDATION_ERROR`：頭像網址不是 `https://` 或太長、信箱格式不符（訊息指出哪個欄位）
- `409 EMAIL_TAKEN`：信箱已被其他帳號使用

---

### OAuth2 社群登入端點（Spring Boot 自動提供）

> 完整設計請見 [`docs/oauth2_social_login_spec.md`](./oauth2_social_login_spec.md)

| 端點 | 說明 | 呼叫方 |
|------|------|--------|
| `GET /oauth2/authorization/google` | 啟動 Google 授權流程（Redirect）| 前端 `window.location.href` |
| `GET /oauth2/authorization/line` | 啟動 LINE 授權流程（Redirect）| 前端 `window.location.href` |
| `GET /login/oauth2/code/google` | Google 授權碼回調（Spring 自動處理）| Google 伺服器 |
| `GET /login/oauth2/code/line` | LINE 授權碼回調（Spring 自動處理）| LINE 伺服器 |

### `POST /auth/exchange`
**說明**：OAuth2 成功後，前端用短效一次性 code（60 秒）換取 JWT

**權限**：公開

**Request Body**：
```json
{ "code": "550e8400-e29b-41d4-a716-446655440000" }
```

**Response**：
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGci...",
    "refreshToken": "eyJhbGci...",
    "expiresIn": 3600,
    "needsOnboarding": false,
    "user": {
      "id": "uuid-001",
      "displayName": "王小明",
      "role": "student",
      "churchId": null,
      "avatarUrl": "https://..."
    }
  }
}
```

**錯誤**：
- `400 INVALID_CODE`：code 不存在或已過期
- `400 CODE_ALREADY_USED`：code 已被使用

---

### `PUT /auth/complete-profile`
**說明**：首次社群登入後補充所屬教會、username、邀請碼

**權限**：需 JWT（onboarding 狀態下呼叫）

**Request Body**：
```json
{
  "churchId": "uuid-church-001",
  "username": "wangxiaoming",
  "inviteCode": "SS-PAR-W4HN8RTC",
  "childUsernames": ["student01"]
}
```

- `childUsernames`：只在邀請碼為 `parent` 時使用，家長填寫的孩子帳號；規則與錯誤同 `POST /auth/register`
  （每一位都須是所選教會的學員，否則 `400 CHILD_NOT_FOUND`）。前端以 `ChildPicker.vue` 填寫
```
```

**Response**：
```json
{
  "success": true,
  "data": {
    "user": { "id": "...", "username": "wangxiaoming", "role": "teacher", "church": "愛與話語" }
  }
}
```

**錯誤**：
- `400 CHURCH_REQUIRED`：教會為必填
- `400 INVALID_INVITE_CODE`：邀請碼無效
- `409 USERNAME_TAKEN`：username 已存在

**說明**：完成後這位使用者就和一般帳號一樣出現在名冊與 `GET /admin/users`（`loginMethod` 為 `google` / `line`、
沒有密碼），牧者可設定性別、指派教師、綁定家長，使用者也能編輯個人資料。前端 mock 以
`authStore.completeProfile()` 寫入 `usersDb` 模擬此行為。

---

### `GET /auth/social-accounts`
**說明**：取得目前使用者已綁定的社群帳號列表

**權限**：需 JWT

**Response**：
```json
{
  "success": true,
  "data": [
    { "provider": "google", "linkedAt": "2026-08-12T10:00:00Z" },
    { "provider": "line",   "linkedAt": "2026-08-12T11:00:00Z" }
  ]
}
```

---

### `DELETE /auth/social-accounts/{provider}`
**說明**：解除社群帳號綁定（至少須保留一種登入方式）

**權限**：需 JWT

**錯誤**：
- `400 CANNOT_UNLINK_ONLY_LOGIN`：此為唯一登入方式，無法解除

---

## 3. 課程 Courses

> 課程清單由後端維護（資料庫 7.1 的種子資料），前端只讀取。接上後端時，學員、教師、牧者、家長頁面載入時以
> `GET /courses` 取得（`coursesStore.loadCourses()`），依伺服器的順序；在資料庫新增或停用課程不必重新建置前端。
> 課程沒有 `coverColor` 時（種子資料都沒有），前端沿用內建的卡片顏色；沒有 `description` 時不顯示說明。
> 載入前與載入失敗時用內建的清單，課程與 ID 都和種子資料相同，所以學員仍可登記聽課，
> 教師頁的講師與預約表單也對得上伺服器的課程。
> 示範模式只用內建的清單，專題講座的 ID 是 `lecture-16`～`lecture-30`（見資料庫文件第 9 節）。

### `GET /courses`
**說明**：取得所有課程清單

**權限**：需登入

**Query Params**：
| 參數 | 型別 | 說明 |
|------|------|------|
| `category` | `bible` \| `lecture` \| 不傳 | 篩選分類 |
| `church` | string | 篩選教會（若有教會專屬課程） |

**Response**：
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "bible-01",
        "title": "聖經時觀",
        "category": "bible",
        "description": "精選聖經專題...",
        "coverColor": "linear-gradient(135deg, #3B82F6 0%, #60A5FA 100%)",
        "duration": 180
      }
    ],
    "total": 30
  }
}
```

---

### `GET /courses/:courseId`
**說明**：取得單一課程詳情（含授課講師清單）

**權限**：需登入

**Response**：
```json
{
  "success": true,
  "data": {
    "id": "bible-01",
    "title": "聖經時觀",
    "category": "bible",
    "description": "...",
    "coverColor": "...",
    "duration": 180,
    "lecturers": [
      { "id": "7d1e2c4a-90b3-4f6e-8a15-2c9b0e4d6f73", "name": "張牧師", "title": "pastor" }
    ]
  }
}
```

---

## 4. 聽課紀錄 Listen Sessions

> **核心設計理念**：  
> 學員每次聆聽同一課程，都會**新增一筆** Session 紀錄，不覆蓋舊紀錄。  
> 只要有任何一筆 Session 存在，該課程即標記為「已完成（completed = true）」。  
> Session 建立後，允許學員修改聽課時間、講師與心得，記錯時也可以刪除。

### `GET /progress/:username`
**說明**：取得某學員所有課程的進度總覽（只列有聽課紀錄的課程）

**Query Params**：`includeSessions`（選填，`true` 時每門課附上 `sessions`，新的在前；格式同下方的 Session）

**權限**：
- `student`：只能查詢自己
- `teacher` / `pastor` / `parent`：只能查詢看得到的學員（見[可見範圍規則](#可見範圍規則誰看得到誰)）
- `admin`：可查詢任何人

**Response**：
```json
{
  "success": true,
  "data": {
    "username": "student01",
    "completedCount": 15,
    "totalCourses": 30,
    "records": [
      {
        "courseId": "bible-01",
        "completed": true,
        "sessionCount": 2,
        "lastUpdated": "2026-06-15T10:00:00Z",
        "latestLecturer": "張牧師 牧師"
      }
    ]
  }
}
```

---

### `GET /progress`
**說明**：檢視者看得到的所有學員的進度，一次查出（教師、牧者、家長頁面的名冊；牧者總覽的講師統計與教師查看心得
需要每一次聽課，所以前端帶 `includeSessions=true`）

**權限**：已登入，依[可見範圍規則](#可見範圍規則誰看得到誰)（學員只有自己）

**Query Params**：`church`（選填，同 `GET /users`）、`includeSessions`（選填，同上）

**Response**：`GET /progress/:username` 的 `data` 組成的陣列，每位看得到的學員一筆（沒有紀錄的學員 `records` 為空）

---

### `GET /progress/:username/:courseId/sessions`
**說明**：取得某學員某課程的所有聽課 Session 紀錄（依時間降冪排列）

**權限**：同進度總覽

**Response**：
```json
{
  "success": true,
  "data": {
    "courseId": "bible-01",
    "completed": true,
    "sessions": [
      {
        "id": "5e3a9c71-2f4b-4d8e-a6c0-9b1d7e2f4a58",
        "lecturer": "張牧師 牧師",
        "listenedAt": "2026-06-15T09:00",
        "notes": "這次收穫很多，了解了聖經時觀的含義。",
        "createdAt": "2026-06-15T02:30:00.000Z",
        "updatedAt": null
      }
    ]
  }
}
```

---

### `POST /progress/:username/:courseId/sessions`
**說明**：新增一筆聽課紀錄（初次或複習皆使用此端點）

**權限**：
- `student`：只能對自己操作

**Request Body**：
```json
{
  "lecturer": "張牧師 牧師",
  "listenedAt": "2026-06-15T09:00",
  "notes": "這次收穫很多..."
}
```

**Validation 規則**：
- `lecturer`：必填，長度 1~50 字元
- `listenedAt`：必填，格式 `YYYY-MM-DDTHH:mm`，不可晚於目前時間 + 1 小時
- `notes`：選填，最大 2000 字元

**Response**：
```json
{
  "success": true,
  "data": {
    "id": "5e3a9c71-2f4b-4d8e-a6c0-9b1d7e2f4a58",
    "lecturer": "張牧師 牧師",
    "listenedAt": "2026-06-15T09:00",
    "notes": "這次收穫很多...",
    "createdAt": "2026-06-15T10:30:00Z",
    "courseCompleted": true
  }
}
```

---

### `PATCH /progress/:username/:courseId/sessions/:sessionId`
**說明**：修改一筆既有聽課 Session（聽課時間、講師、心得均可修改）

**權限**：
- `student`：只能修改自己的紀錄
- `teacher`（看得到這位學員）/ `admin`：可協助修改；其他人 `403 FORBIDDEN`

**Request Body**（所有欄位均選填，只傳要修改的欄位）：
```json
{
  "lecturer": "陳傳道 傳道",
  "listenedAt": "2026-06-14T14:00",
  "notes": "修改後的心得..."
}
```

**Response**：
```json
{
  "success": true,
  "data": {
    "id": "5e3a9c71-2f4b-4d8e-a6c0-9b1d7e2f4a58",
    "lecturer": "陳傳道 傳道",
    "listenedAt": "2026-06-14T14:00",
    "notes": "修改後的心得...",
    "createdAt": "2026-06-15T10:30:00Z",
    "updatedAt": "2026-06-15T13:00:00Z"
  }
}
```

**Validation 規則**：修改後的紀錄須符合與新增時相同的規則（講師必填、`listenedAt` 必填且不可晚於目前時間 + 1 小時、
`notes` 最大 2000 字元），不符合時回 `400 VALIDATION_ERROR`，紀錄維持原樣

**錯誤**：
- `400 VALIDATION_ERROR`：修改後不符合上述規則
- `404 SESSION_NOT_FOUND`：找不到此 Session
- `403 FORBIDDEN`：無權限修改他人紀錄

---

### `DELETE /progress/:username/:courseId/sessions/:sessionId`
**說明**：刪除一筆聽課 Session（例如記錯課程）

**權限**：
- `student`：只能刪除自己的紀錄
- `admin`：可刪除任何人的；其他人（包括可協助修改的 `teacher`）`403 FORBIDDEN`

> ⚠️ **注意**：若刪除後該課程的 sessions 清單為空，`completed` 欄位自動改回 `false`。
> 已有的心得回覆會保留；連結到這筆紀錄的預約出席只解除連結。

**Response**：
```json
{ "success": true }
```

**錯誤**：
- `404 SESSION_NOT_FOUND`：找不到此 Session（例如已經刪除）
- `403 FORBIDDEN`：無權限刪除他人紀錄

---

### `GET /progress/:username/:courseId/feedback`
**說明**：取得對學員某課程心得的回覆（依時間由舊到新）

**權限**：學員本人；看得到這位學員的教師、牧者、家長（見[可見範圍規則](#可見範圍規則誰看得到誰)）；`admin`

**Response**：
```json
{
  "success": true,
  "data": [
    { "id": "e4b7d2a9-6c1f-4a3e-9d85-0f2c7b6e1a34", "author": "teacher01", "authorName": "王老師", "message": "寫得很好，繼續加油", "createdAt": "2026-01-02T01:00:00.000Z" }
  ]
}
```

---

### `POST /progress/:username/:courseId/feedback`
**說明**：回覆學員某課程的心得（只新增、不修改）

**權限**：看得到這位學員的 `teacher`、負責這間教會的 `pastor`（沒有所屬教會的牧者不限）、`admin`；家長與學員不能回覆（`403 FORBIDDEN`）

**Request Body**：
```json
{ "message": "寫得很好，繼續加油" }
```
- `message`：去掉前後空白後不可為空、最多 1000 字（`400 VALIDATION_ERROR`）
- `authorName`：回覆者的真實姓名、暱稱或帳號（學員的頁面沒有教師的帳號資料，以此顯示）

**Response**：新增的那一則（格式同上）

對應前端 `coursesStore.getFeedback()` / `addFeedback()`；資料表見 `docs/database_schema.md` 2.20。

### `GET /progress/:username/feedback/unread`
**說明**：學員有新回覆的課程與則數（前端在課程卡片與「課程」分頁上顯示提醒）

**權限**：學員本人

```json
{ "success": true, "data": { "bible-01": 2, "lecture-03": 1 } }
```

### `POST /progress/:username/:courseId/feedback/seen`
**說明**：學員打開課程即視為已讀該課程的回覆；記錄的時間為已讀到的最新一則回覆的 `createdAt`

**權限**：學員本人（家長、教師查看不會改變學員的已讀狀態；其他人 `403 FORBIDDEN`）

**Response**：`{ "courseId": "bible-01", "seenUpTo": "2026-01-02T01:00:00.000Z" }`（這門課沒有回覆時 `seenUpTo` 不列出）

### `GET /progress/:username/feedback`
**說明**：一位學員所有課程的回覆（由舊到新）與已讀到的時間，一次取得（學員的頁面）；有新回覆的課程由前端比較兩者算出

**權限**：同 `GET /progress/:username/:courseId/feedback`

```json
{
  "success": true,
  "data": {
    "username": "student01",
    "courses": { "bible-01": [ { "id": "…", "author": "teacher01", "authorName": "王老師", "message": "…", "createdAt": "…" } ] },
    "seenUpTo": { "bible-01": "2026-01-02T01:00:00.000Z" }
  }
}
```

### `GET /feedback`
**說明**：檢視者看得到的所有學員的回覆，一次取得（教師、牧者、家長頁面的「學員筆記」）

**權限**：已登入，依[可見範圍規則](#可見範圍規則誰看得到誰)

**Query Params**：`church`（選填，同 `GET /users`）

**Response**：`{ "success": true, "data": { "student01": { "bible-01": [ … ] } } }`（沒有回覆的學員不列出）

對應前端 `coursesStore.unreadFeedback()` / `coursesStore.coursesWithUnreadFeedback()` / `coursesStore.markFeedbackSeen()`。

---

## 5. 講師管理 Lecturers

### `GET /lecturers`
**說明**：取得可用講師清單

**權限**：需登入

**Query Params**：
| 參數 | 型別 | 說明 |
|------|------|------|
| `church` | string | 篩選教會 |
| `courseId` | string | 篩選有授課某課程的講師 |

**Response**：
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "7d1e2c4a-90b3-4f6e-8a15-2c9b0e4d6f73",
        "name": "張牧師",
        "title": "pastor",
        "church": "愛與話語",
        "courseIds": ["bible-01", "bible-02"],
        "linkedUsername": "teacher01"
      }
    ]
  }
}
```

---

### `POST /lecturers`
**說明**：新增講師

**權限**：該教會的 `teacher`、`pastor`；`admin` 與沒有所屬教會的 `pastor` 可管理任何教會（前端「設定」分頁）；
其他人 `403 FORBIDDEN`

**Request Body**：
```json
{
  "name": "林長老",
  "title": "elder",
  "church": "愛與話語",
  "courseIds": ["lecture-01", "lecture-02"],
  "linkedUsername": "teacher02"
}
```

**欄位說明**：
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `name` | string | 是 | 講師顯示名稱 |
| `title` | string | 是 | 稱謂代碼：`lecturer`（講師）、`pastor`（牧師）、`preacher`（傳道人）、`elder`（長老）、`pastor_wife`（師母）、`counselor`（輔導）、`guest`（特約講師）；畫面由前端依語言翻譯 |
| `church` | string | 是 | 所屬教會 |
| `courseIds` | string[] | 是 | 可講授課程 ID 清單 |
| `linkedUsername` | string? | 否 | 連結已登入教師帳號（空則為自訂講師） |

> [!NOTE]
> `linkedUsername` 為空表示「自訂／外來講員」，不連結系統帳號；只能連結啟用中的 `teacher` / `pastor` 帳號
> （否則 `400 VALIDATION_ERROR`）。`PUT` 時未傳此欄位（或 `null`）則維持現有的連結，空字串取消連結。
> 早期資料的 `title` 可能是中文（如「牧師」），讀取或搬移時請依上表換成代碼（前端 `src/utils/lecturerTitle.ts`）；
> 認不得的稱謂原樣保留。

**Validation 規則**（`POST` 與 `PUT` 相同；前端 `addLecturer()` / `updateLecturer()` 檢查同一套規則）：
- `name` 去掉前後空白後必填、最多 50 字元（`400 VALIDATION_ERROR`），存入的是去掉空白後的名稱
- 同一教會不可有兩筆**同名、同稱謂**的講師（`409 LECTURER_EXISTS`）：學員登記聽課、教師建預約時的選單分不出是哪一位；
  同名但稱謂不同視為不同的人
- 一個帳號只能連結一筆講師資料（`409 LECTURER_ACCOUNT_LINKED`）：該帳號的「我的授課」就是這筆講師的課

---

### `PUT /lecturers/:lecturerId`
**說明**：完整更新講師資料

**權限**：同 `POST /lecturers`

**Request Body**：同 POST

---

### `DELETE /lecturers/:lecturerId`
**說明**：刪除講師（停用：學員的聽課紀錄只存講師名稱，不受影響；名稱可再用於新的講師）

**權限**：同 `POST /lecturers`

---

## 6. 學員關懷配對 Assignments

> 每位學員可配對兩種關懷角色：
> - `teacher`：輔導教師（須與學員同性別）
> - `pastor`：分區牧者
>
> 家長與孩子的綁定另見[家長綁定](#家長綁定-parent-bindings)；性別設定見[性別](#性別-gender)。
> 本節的權限都依[可見範圍規則](#可見範圍規則誰看得到誰)，後端集中在 `care/Visibility.java`。

### `GET /users`
**說明**：目前登入者看得到的帳號（含自己），供教師、牧者、家長頁面顯示學員名冊與配對選項

**權限**：已登入
- `pastor`：同教會的所有帳號（各角色）；沒有所屬教會的牧者看得到全部
- `teacher`：自己，以及看得到的學員
- `parent`：自己，以及綁定的孩子
- `student`：只有自己
- `admin`：所有帳號

**Query Params**：`church`（選填）：只列這間教會的帳號（自己一定在內）。看得到所有教會的管理員與沒有所屬教會的牧者，
可用它只讀出一間教會；教會不存在時 `400 VALIDATION_ERROR`

**Response**：與 `GET /admin/users` 的帳號相同欄位，但**不含 `email`**、不分頁；停用的帳號不列出
```json
{
  "success": true,
  "data": [
    {
      "username": "student01",
      "role": "student",
      "church": "愛與話語",
      "displayName": "小明",
      "realName": "王小明",
      "gender": "male",
      "avatarUrl": null,
      "loginMethod": "credentials",
      "childUsernames": null,
      "createdAt": "2026-09-01T02:00:00Z",
      "lastAttendedAt": "2026-12-20T06:00:00Z",
      "lastLoginAt": null,
      "lastActiveAt": null
    }
  ]
}
```

- `createdAt`：註冊時間。還沒開始聽課的學員，前端從這時起算多久沒有動靜
- `lastAttendedAt`：學員最近一次出席（`attended`）的預約課程的時間，取消的不算；沒有時不回傳。教師只看得到自己安排的預約，
  所以由這裡提供，名冊才不會把常來上課、只是沒有登記的學員標示為久未更新
- `lastActiveAt`：最近一次使用網站的時間（換發 Access Token 時更新，沒有時同 `lastLoginAt`；從未登入為 `null`）。勾選「記住我」
  的人可以很久不必重新登入，所以牧者頁面以它、而不是 `lastLoginAt`，顯示教師多久沒有使用

---

### `GET /assignments`
**說明**：目前登入者看得到的學員的配對（沒有配對的學員不列出），格式同下

**權限**：已登入，依[可見範圍規則](#可見範圍規則誰看得到誰)

**Query Params**：`church`（選填），同 `GET /users`

**Response**：`{ "success": true, "data": [{ "studentUsername": "student01", "teacher": "teacher01", "teacherName": "王老師", "pastor": null, "pastorName": null }] }`

---

### `GET /assignments/:studentUsername`
**說明**：取得某學員的關懷人員配對資料

**權限**：
- `student`：只能查詢自己
- `teacher` / `pastor` / `parent`：只能查詢看得到的學員（見[可見範圍規則](#可見範圍規則誰看得到誰)）
- `admin`：可查詢任何人

**Response**：
```json
{
  "success": true,
  "data": {
    "studentUsername": "student01",
    "teacher": "teacher01",
    "teacherName": "王老師",
    "pastor": "pastor01",
    "pastorName": "陳牧師"
  }
}
```

`teacherName`、`pastorName` 是給人看的名字：真實姓名，沒有時為暱稱，再沒有時為帳號。學員看不到其他人的帳號資料
（`GET /users`），所以名字隨配對一起回傳。

---

### `PUT /assignments/:studentUsername`
**說明**：設定或更新學員的關懷人員配對

**權限**：
- `teacher`：只能設定 `teacher` 欄位（且只能指定自己）
- `pastor`：同教會的學員；`teacher` 可指定任何看得到這位學員的教師（牧者總覽的指派），`pastor` 只能指定自己
- `admin`：可設定任意欄位、指定任意人
- 看不到這位學員：`403 STUDENT_NOT_VISIBLE`；角色不符：`403 FORBIDDEN`

**Request Body**（欄位均選填）：
```json
{
  "teacher": "teacher01",
  "pastor": "pastor01"
}
```

**檢查**：`teacher` 只能是看得到這位學員的教師（同教會、同性別、雙方皆已設定性別；前端 `canMentor()`），
否則回傳 `403 STUDENT_NOT_VISIBLE`。家長綁定不在這裡，見[家長綁定](#家長綁定-parent-bindings)。

---

### `DELETE /assignments/:studentUsername/:role`
**說明**：移除某角色的配對

**權限**：同 PUT（教師、牧者可移除自己的配對；同教會的牧者可移除這位學員的任何配對）

**Path Params**：`role` = `teacher` | `pastor`

---

### `GET /assignments/teacher/:teacherUsername/students`
**說明**：取得某輔導教師管理的所有學員列表（含完成的課程數）

**權限**：
- `teacher`：只能查詢自己
- `admin`：可查詢任何人

**Response**：
```json
{
  "success": true,
  "data": {
    "teacherUsername": "teacher01",
    "students": [
      {
        "username": "student01",
        "displayName": "王小明",
        "church": "愛與話語",
        "completedCount": 15,
        "totalCourses": 30
      }
    ]
  }
}
```

---

### 家長綁定 Parent Bindings

> 一位家長可綁定多位孩子，一位孩子可有多位家長。家長只看得到綁定的孩子。
> 對應前端 `authStore.parentsOf()` / `childrenOf()` / `bindChild()` / `unbindChild()`。

#### `GET /parents/:parentUsername/children`
**說明**：取得家長綁定的孩子（依綁定順序）

**權限**：家長本人、同教會的 `pastor`、`admin`

**Response**：
```json
{ "success": true, "data": { "parentUsername": "parent01", "children": ["student01", "student02"] } }
```

#### `GET /students/:studentUsername/parents`
**說明**：取得綁定某學員的家長

**權限**：同教會的 `pastor`、`admin`

#### `PUT /parents/:parentUsername/children/:studentUsername`
**說明**：綁定（已綁定則不變）

**權限**：同教會的 `pastor`、`admin`；家長以邀請碼註冊時也會建立綁定（見 `POST /auth/register`）

**檢查**：`parentUsername` 須為 `parent`、`studentUsername` 須為 `student`，且同教會，否則 `400 VALIDATION_ERROR`

#### `DELETE /parents/:parentUsername/children/:studentUsername`
**說明**：解除綁定

**權限**：同 PUT

#### `GET /parent-bindings/recent`
**說明**：最近 14 天新綁定的家長。家長以邀請碼註冊時自己填寫孩子的帳號、綁定立即生效，
所以讓學員的輔導教師與牧者確認是不是本人的家長；不是的話由牧者以上方的 `DELETE` 解除

**權限**：`teacher` 看自己輔導的學員（`student_assignments.teacher_id`）；`pastor` 看負責的教會（沒有所屬教會的牧者看全部）；
`admin` 看全部；其他角色回空陣列。只列啟用中的帳號，新的在前

**Response**：
```json
{
  "success": true,
  "data": [
    { "parentUsername": "mom.lin", "parentName": "林媽媽", "studentUsername": "kid.lin", "boundAt": "2026-12-08T02:30:00.000Z" }
  ]
}
```
- `parentName`：家長的顯示名稱，沒有時為帳號
- 前端：教師頁面的「關懷」分頁上方顯示（`RecentParentBindings.vue`），沒有新的綁定時不顯示

---

### 性別 Gender

#### `PUT /users/:username/gender`
**說明**：設定或清除教師、學員的性別。教師只看得到同性別的學員，未設定性別的教師看不到任何學員。

**權限**：同教會的 `pastor`、`admin`（使用者不能自己設定）

**Request Body**：
```json
{ "gender": "female" }
```
- `gender`：`male` | `female` | `null`（`null` = 清除）
- 只接受 `role` 為 `student` 或 `teacher` 的帳號，否則 `400 VALIDATION_ERROR`
- 講師資料本身不分性別

**Response**：
```json
{ "success": true, "data": { "username": "student01", "gender": "female", "mentorMismatch": true } }
```
- `mentorMismatch`：改變性別後，原本的輔導教師看不到這位學員（或改的是教師，有配對的學員他已看不到）時為 `true`。
  配對不會自動移除，讓牧者重新指派（前端以「有 N 位學員的輔導教師看不到他們」提示）

---

### 帳號與信箱（規劃）

前端已完成：帳號規則、選填信箱、帳號或信箱登入、管理員設定的密碼須更換。以下需要後端寄信，尚未實作：

#### `POST /auth/email/verify-request`
寄出信箱驗證信（含一次性連結，建議 24 小時有效）。**權限**：登入者本人

#### `POST /auth/email/verify`
`{ "token": "..." }`：驗證成功後 `emailVerified = true`。更換信箱時重設為 `false`。

#### `POST /auth/password/forgot`
`{ "identifier": "帳號或信箱" }`：帳號有**已驗證**信箱時寄出重設連結（建議 30 分鐘有效、只能用一次）。
不論帳號是否存在都回傳相同的成功訊息，避免被用來試探帳號。

#### `POST /auth/password/reset`
`{ "token": "...", "newPassword": "..." }`：重設成功後清除 `mustChangePassword`，並撤銷該帳號所有 refresh token。

**社群登入合併規則（安全性）**：只有在本地帳號的信箱**已驗證**、且 Google / LINE 回報的信箱也已驗證時，
才自動把社群帳號綁定到同信箱的本地帳號；否則請使用者先以密碼登入後，再於個人資料手動綁定。
否則有人可先用他人的信箱註冊密碼帳號，等信箱主人以 Google 登入時被自動綁進該帳號（帳號預先劫持）。

---

## 7. 閃耀計畫 Shining Project

> `characterLectures` 與 `comingOfAgeTopics`（「品格力」「成年禮」專題課）自 2026-12 起不再顯示，前端也不再傳送；
> 後端照舊接受與回傳，已登記的內容保留。

### `GET /shining`
**說明**：登入者看得到的所有學員的閃耀計畫，一次查出（教師、牧者、家長頁面；前端 `loadShiningOverview()`）

**權限**：登入即可，依〈可見範圍規則〉只列看得到的學員；還沒有資料的學員不列出

**Response**：`data` 為以帳號為鍵的物件，每一筆與下方 `GET /shining/:username` 的 `data` 相同：
```json
{ "success": true, "data": { "student01": { "username": "student01", "name": "王小明", "...": "..." } } }
```

---

### `GET /shining/:username`
**說明**：取得某學員的閃耀計畫完整資料（學員頁面；前端 `loadShining()`）

**權限**：看得到這位學員的人（本人、綁定的家長、教師、牧者、`admin`），否則 `403 STUDENT_NOT_VISIBLE`。
還沒有資料時回傳空白的欄位（勾選項皆為 `false`、`updatedAt` 為 `null`）

**Response**：
```json
{
  "success": true,
  "data": {
    "username": "student01",
    "name": "王小明",
    "birthday": "2010-05-20",
    "church": "愛與話語",
    "schoolGrade": "師大附中 高一",
    "faithPhase1": { "worship": true, "prayer": false, "readMatthew": true, "personDavid": false },
    "faithPhase2": { "courses30": false, "morningWorship": true, "readOldTestament": false },
    "advancedChallenges": { "bookPath": false, "witness": true },
    "customChallenge": "",
    "characterLectures": {
      "品格力 - 自律": { "speaker": "張牧師", "date": "2026-03-10" }
    },
    "comingOfAgeTopics": {
      "基督教歷史": { "speaker": "陳傳道", "date": "2026-04-01" }
    },
    "updatedAt": "2026-06-15T10:00:00Z"
  }
}
```

各類的項目全部回傳（上例只列幾項），清單見[資料模型](#shiningproject閃耀計畫)。

---

### `PATCH /shining/:username`
**說明**：更新閃耀計畫（部分更新，只傳要修改的欄位）

**權限**：
- `student`：只能更新自己的資料
- `teacher`：可協助更新看得到的學員的資料
- `pastor`：可更新負責教會的學員（沒有所屬教會的牧者不限）
- `admin`：可更新任何人

**Request Body**（所有欄位均選填）：
```json
{
  "name": "王小明",
  "birthday": "2010-05-20",
  "church": "愛與話語",
  "schoolGrade": "師大附中 高一",
  "faithPhase1": { "worship": true },
  "faithPhase2": { "courses30": true },
  "advancedChallenges": { "witness": true },
  "characterLectures": {
    "品格力 - 自律": { "speaker": "張牧師", "date": "2026-03-10" }
  },
  "comingOfAgeTopics": {
    "基督教歷史": { "speaker": "陳傳道", "date": "2026-04-01" }
  }
}
```

**Validation 規則**（不符合時回 `400 VALIDATION_ERROR`，不做任何修改）：
- `birthday`：選填，格式 `YYYY-MM-DD`，介於 `1900-01-01` 與今天之間
- `characterLectures` / `comingOfAgeTopics` 的 `date`：選填，格式 `YYYY-MM-DD`，不可晚於今天（登記的是已上過的課）；
  `speaker` 最多 50 字元
- 「今天」以台北時間（`Asia/Taipei`）判斷，與其他牆上時間相同（見〈時間格式〉）

前端在 `src/utils/recordRules.ts` 檢查同一套規則（聽課紀錄也是），日期欄位也不讓選未來的日期。

- 勾選項（`faithPhase1` 等）只更新傳入的項目，不在清單上的項目回 `400`；`characterLectures` / `comingOfAgeTopics` 只更新傳入的主題，
  某主題的值為 `null` 時刪除該筆登記
- 回應為更新後的完整資料（同 `GET /shining/:username`）

> ⚠️ **注意**：學員完成**目前課程目錄中的所有課程**時，`faithPhase2.courses30` 視為已勾選（前端 `isShiningChecked()`、
> `hasCompletedAllCourses()`），不受傳入值影響；此時前端的勾選框也會鎖定。未全部完成前，學員可以自己勾選
> （例如在其他地方聽完的）。

---

### 專題主題 Themes

> **網站 2026-12 起不再使用**：新版「SS閃耀計畫」表單沒有「品格力」與「成年禮」專題課，學員頁、列印版、
> 教師的登記欄位與設定頁的主題管理都已移除。後端保留這些端點與已登記的資料，
> 前端不再呼叫（`addTheme()` 等函式已移除，以下提到的前端函式僅供對照）。

各教會的「品格力」與「成年禮」專題講座主題（資料庫 `themes`，前端 `addTheme()` / `updateTheme()` / `deleteTheme()`），
閃耀計畫的講座登記表依此列出。

**權限**：讀取需登入；新增、修改、刪除為該教會的 `teacher`、`pastor`，`admin` 可管理任何教會

| 方法 | 端點 | 說明 |
|------|------|------|
| `GET` | `/themes?church=愛與話語&type=character` | 依順序列出；`type` 為 `character` 或 `comingOfAge`；兩者都可省略（全部教會、全部類型） |
| `POST` | `/themes` | `{ "church": "愛與話語", "type": "character", "name": "品格力 - 謙卑" }`，加在最後；同名的已刪除主題重新啟用（沿用原本的 `id`） |
| `PUT` | `/themes/:themeId` | `{ "name": "新名稱" }` 改名 |
| `DELETE` | `/themes/:themeId` | 刪除（軟刪除 `is_active = FALSE`），回應 `{ "id": "…", "studentsWithRecords": 3 }` |

每一筆主題為 `{ "id": "…", "church": "愛與話語", "type": "character", "name": "品格力 - 謙卑", "sortOrder": 3 }`；
沒有所屬教會的牧者可管理任何教會的主題。

- 名稱去掉前後空白後必填、最多 50 字元（`400 VALIDATION_ERROR`）；同一教會、同一類型的名稱不可重複（`409 THEME_EXISTS`）
- 學員已登記的講座以主題**名稱**存放（`shining_lectures.theme_name`，見資料庫文件 5.3）：
  - **改名**時，在同一個交易中把該教會學員登記在舊名稱下的講座改到新名稱，否則這些紀錄在各畫面都不會再顯示
    （前端 `updateTheme()`）
  - **刪除**主題不改動已登記的講座（保留為歷史），但畫面只依現有主題列出，所以不會再顯示；
    前端在確認刪除時告知有幾位學員登記過（`studentsWithThemeRecords()`；接上後端時以回應的 `studentsWithRecords` 告知）
  - 改名成某個已刪除主題的名稱時，該已刪除主題讓出名稱；學員在新名稱下已有登記的，保留原有的那筆

---

## 8. 管理員 Admin

### `GET /admin/users`
**說明**：取得所有使用者列表

**權限**：`admin`

**Query Params**：
| 參數 | 型別 | 說明 |
|------|------|------|
| `role` | string | 篩選角色 |
| `church` | string | 篩選教會 |
| `page` | number | 頁碼（預設 1）|
| `pageSize` | number | 每頁筆數（預設 20，最多 500）|

**Response**：[分頁格式](#分頁格式列表類-api)，`items` 為啟用中的帳號（[User](#user使用者)，不含 `passwordHash`、`updatedAt`）；
停用（刪除）的帳號只保留名稱，不列出。家長附 `childUsernames`。

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "6f1c2c43-…",
        "username": "student01",
        "role": "student",
        "church": "愛與話語",
        "displayName": "小明",
        "realName": "王小明",
        "email": null,
        "gender": "male",
        "avatarUrl": null,
        "loginMethod": "credentials",
        "mustChangePassword": false,
        "isActive": true,
        "childUsernames": null,
        "lastLoginAt": "2026-11-20T01:30:00Z",
        "createdAt": "2026-10-01T00:00:00Z"
      }
    ],
    "total": 42,
    "page": 1,
    "pageSize": 20
  }
}
```

---

### `POST /admin/users`
**說明**：建立新使用者帳號

**權限**：`admin`

**Request Body**：
```json
{
  "username": "student02",
  "email": "student02@example.com",
  "password": "初始密碼",
  "role": "student",
  "church": "愛與話語",
  "displayName": "李小華"
}
```

- 帳號與信箱規則同 `POST /auth/register`；建立的帳號 `mustChangePassword = true`，
  使用者第一次登入須先換掉管理員設定的密碼（前端 `authStore.createAccount()`）
- `admin` 以外的角色須指定教會（`400 CHURCH_REQUIRED`）

**Response**：建立的帳號（同 `GET /admin/users` 的一筆）

---

### `PUT /admin/users/:username`
**說明**：更新使用者資料（包含重設密碼、更改角色、性別）

**權限**：`admin`

**Request Body**（欄位均選填）：
```json
{
  "displayName": "新名稱",
  "role": "teacher",
  "church": "愛與話語",
  "gender": "male",
  "password": "新密碼（選填）"
}
```

**Response**：`{ "user": { …同 GET /admin/users 的一筆… }, "cleanup": { "mentorAssignments": 0, "lecturerLinks": 0, "cancelledBookings": 0 } }`；
`cleanup` 為改角色時清理的筆數（沒有改角色時都是 0）。

- `gender` 只能設定在 `student`、`teacher`（其他角色回 `400 VALIDATION_ERROR`）；送空字串表示清除

**更改角色時**：先依「原本的角色」做與刪除帳號相同的清理（見下方），再更新角色；角色不變則不清理。
預約的取消原因為「輔導教師已不再擔任此身分」。

更改角色或重設密碼後，該帳號已登入的工作階段須失效，見[帳號變更時結束既有的登入](#帳號變更時結束既有的登入)。

**設定密碼（`password`）時**：
- 社群帳號（`loginMethod` 為 `google` / `line`、沒有密碼）不可設定：回 `400 VALIDATION_ERROR`。給它一組管理員知道的密碼，
  等於讓知道的人能以帳號密碼登入並占用該帳號（同 `POST /auth/reset-password`）
- 設定後 `mustChangePassword = true`，使用者下次登入須先換掉；不受[密碼規則](#密碼規則)限制，因為馬上就要換
- **不可使用固定的預設密碼**：知道它的人能在本人之前登入、改成自己的密碼而占用帳號。前端的「重設密碼」每次以
  `randomPassword()`（`src/utils/id.ts`，10 字元、含大小寫與數字、去掉易混淆字元）產生隨機臨時密碼，透過 `password` 送出，
  並只在對話框中顯示這一次供管理員轉告本人；後端只存雜湊，不在任何回應或紀錄中保留明碼

---

### `DELETE /admin/users/:username`
**說明**：停用使用者帳號（軟刪除，`isActive = false`），並在同一個交易中清理仍指向該帳號的資料
（對應前端 `useAccountCleanup().releaseRole()`）

**權限**：`admin`

| 原本的角色 | 清理 |
|------------|------|
| `student` | 解除所有家長綁定；刪除其教師與牧者指派 |
| `teacher` | 從所有學員的輔導教師指派中移除；`pending`、`confirmed` 的預約改為 `cancelled`，`cancelReason` 為「輔導教師帳號已刪除」 |
| `pastor` | 從所有學員的牧者指派中移除 |
| `teacher`、`pastor` | 連結到該帳號的講師資料解除連結（講師保留）；教師與牧者互換角色時保留連結 |
| `parent` | 解除其所有綁定 |

已完成、已取消的預約、教學統計與聽課紀錄保留為歷史。

**帳號名稱不可再被使用**：停用的帳號列仍在，`username` 的唯一限制照常生效，之後以同名註冊或建立帳號都回
`409 USERNAME_TAKEN`。上述歷史資料都掛在這個帳號名稱下，若讓新帳號取得同名，新使用者會看到前一位的心得、
閃耀計畫與回覆。前端以 `authStore.retiredUsernames` 做同樣的事（見 `authStore.deleteAccount()`）。

停用後，該帳號已登入的工作階段須立即失效，見[帳號變更時結束既有的登入](#帳號變更時結束既有的登入)。
管理員不能刪除自己的帳號（`400 VALIDATION_ERROR`）；已停用或不存在的帳號回 `404 USER_NOT_FOUND`。

**Response**：回傳清理的筆數，前端據此提示管理員
```json
{
  "success": true,
  "data": {
    "username": "teacher01",
    "cleanup": { "mentorAssignments": 3, "lecturerLinks": 1, "cancelledBookings": 2 }
  }
}
```

---

### `GET /admin/church-summary`
**說明**：取得各教會的統計數據

**權限**：`admin` / `pastor`（牧者只能看自己負責的教會，沒有所屬教會的牧者看全部），其他角色 `403 FORBIDDEN`

**Response**：
```json
{
  "success": true,
  "data": [
    {
      "church": "愛與話語",
      "teacherCount": 5,
      "studentCount": 30,
      "completionRate": 0.62
    }
  ]
}
```

- 只列啟用中的教會與帳號；`completionRate` 為該教會學員平均聽過的課程比例（0–1，取到小數第三位），
  沒有學員時為 `0`
- 前端的牧者總覽目前以已載入的名冊與進度自行計算（資料相同），尚未呼叫此端點

---

### `GET /page-restrictions`
**說明**：頁面存取限制，以帳號為鍵（前端 `loadRestrictions()`，管理員的帳號列表）

**權限**：登入即可；`admin` 取得每個有限制的帳號，其他人只取得自己的（沒有時為 `{}`）

**Response**：
```json
{ "success": true, "data": { "student01": ["/shining"] } }
```

登入者自己的限制也隨 `GET /auth/me` 的 `restrictedPages` 帶回，前端以此決定能開哪些頁面
（`isPageRestricted()`）。重新開啟網站時以 `GET /auth/me` 更新；已登入期間被關閉的頁面，取得後立即離開。
頁面限制只決定前端顯示哪些頁面，資料的存取權限仍由各 API 檢查。

---

### `GET /admin/page-restrictions/:username`
**說明**：取得某使用者的頁面存取限制清單

**權限**：`admin`

**Response**：
```json
{
  "success": true,
  "data": {
    "username": "student01",
    "restrictedPages": ["/shining"]
  }
}
```

---

### `POST /admin/page-restrictions/:username/toggle`
**說明**：切換頁面存取限制（有則移除，無則新增）

**權限**：`admin`

**Request Body**：
```json
{ "page": "/shining" }
```

`page` 須為以 `/` 開頭的頁面路徑（否則 `400 VALIDATION_ERROR`）。不能限制自己的頁面（`400 VALIDATION_ERROR`：
關閉 `/admin` 會把自己鎖在管理頁面外）。回應同 `GET /admin/page-restrictions/:username`
（切換後的清單；前端 `toggleRestrictionOnServer()`）。

---

### `GET /admin/invite-codes`
**說明**：取得系統中所有的邀請碼清單

**權限**：`admin`

**Response**：
```json
{
  "success": true,
  "data": [
    {
      "code": "SS-TCH-K7M2QX9D",
      "role": "teacher",
      "church": "愛與話語",
      "createdBy": "admin01",
      "createdAt": "2026-07-30T10:00:00Z",
      "expiresAt": "2026-08-06T10:00:00Z",
      "usedBy": null,
      "usedAt": null,
      "revoked": false
    }
  ]
}
```

---

### `POST /admin/invite-codes`
**說明**：產生一組新邀請碼

**權限**：`admin`

**Request Body**：
```json
{
  "role": "teacher",
  "church": "愛與話語", // admin 角色時可為 null
  "expiryDays": 7 // 1–30，預設 7
}
```

**Response**：
```json
{
  "success": true,
  "data": {
    "code": "SS-TCH-K7M2QX9D",
    "expiresAt": "2026-08-06T10:00:00Z"
  }
}
```

**邀請碼格式**：`SS-{角色前綴}-{8 個隨機字元}`，前綴為 `STU`／`TCH`／`PST`／`PAR`／`ADM`。
- 隨機字元取自 32 個字元 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`（去掉容易看錯的 0/O、1/I），用密碼學安全的亂數產生，
  每種角色約 1.1 兆（32⁸）種組合（前端 `randomCode()`、`INVITE_CODE_LENGTH`）
- 邀請碼就是註冊成該角色（含管理員）的唯一憑證，所以必須猜不到；並配合[嘗試次數限制](#嘗試次數限制)
- 比對不分大小寫、去掉前後空白；先前發出的 4 碼舊邀請碼在到期前仍有效

---

### `DELETE /admin/invite-codes/:code`
**說明**：作廢一組尚未被使用的邀請碼

**權限**：`admin`

**Response**：
```json
{ "success": true }
```

**錯誤**：
- `400 INVITE_CODE_ALREADY_USED`：邀請碼已被使用，無法作廢
- `404 INVITE_CODE_NOT_FOUND`：邀請碼不存在

---

### `GET /admin/audit-log`
**說明**：管理操作紀錄（資料庫 2.23 `audit_log`）：誰在什麼時候對誰做了什麼，新的在前（前端 `AdminAuditLog.vue`）

**權限**：`admin`

**Query Params**：
| 參數 | 型別 | 說明 |
|------|------|------|
| `action` | string | 只看某一種操作（下表）；不認得的值回 `400 VALIDATION_ERROR` |
| `username` | string | 只看某個帳號，執行者或受影響的帳號都算 |
| `page`、`pageSize` | number | 分頁（見〈分頁格式〉），`pageSize` 預設 50、最多 100 |

**記錄的操作**（與操作在同一個交易中寫入，操作失敗時不留紀錄；沒有實際改變時不記）：

| `action` | 什麼時候 | `target` | `detail` |
|----------|----------|----------|----------|
| `user_create` | `POST /admin/users` | 新帳號 | `role`、`church` |
| `user_update` | `PUT /admin/users/:username`；管理員以 `POST /auth/reset-password` 重設他人的密碼 | 該帳號 | 改了的欄位：`role`、`church`、`gender`、`displayName` 為 `[原本, 之後]`，`password` 為 `true`（不記密碼內容） |
| `user_delete` | `DELETE /admin/users/:username` | 該帳號 | `role` |
| `invite_create` | `POST /admin/invite-codes` | — | `code`（只留角色前綴與最後 4 碼，如 `SS-TCH-…AB12`）、`role`、`church` |
| `invite_revoke` | `DELETE /admin/invite-codes/:code` | — | `code`（同上） |
| `page_restriction` | `POST /admin/page-restrictions/:username/toggle` | 該帳號 | `page`、`restricted`（之後是否關閉） |
| `parent_bind` / `parent_unbind` | 牧者或管理員以 `PUT` / `DELETE /parents/:p/children/:s` 綁定或解除 | 家長 | `student` |

家長以邀請碼註冊時建立的綁定不在這裡，見〈`GET /parent-bindings/recent`〉。

**Response**：
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": 42,
        "actor": "admin",
        "action": "user_update",
        "target": "teacher01",
        "detail": { "role": ["teacher", "pastor"], "password": true },
        "createdAt": "2026-12-10T02:30:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 50
  }
}
```

---

## 9. 年度教學統計 Teaching Stats

> 教師每年度填報自身的教學人次；SS 中央（admin）可查詢所有教師的統計。

### `GET /teaching-stats`
**說明**：取得教學統計列表（可依年度篩選）

**權限**：
- `teacher`、`pastor`：只能查詢自己的統計（前端 `loadTeachingStats()`）
- `admin`：可查詢所有人
- 其他角色：`403 FORBIDDEN`

**Query Params**：
| 參數 | 型別 | 說明 |
|------|------|------|
| `year` | number | 年度篩選（如 `2025`）；不傳則回傳全部 |
| `teacherUsername` | string | 篩選特定教師（`admin` 限定） |

**Response**：
```json
{
  "success": true,
  "data": [
    {
      "teacherUsername": "teacher01",
      "year": 2025,
      "church": "愛與話語",
      "oneOnOne30": 12,
      "oneToMany30": 6,
      "oneOnOneShining": 8,
      "oneToManyShining": 3,
      "submittedAt": "2025-12-31T23:00:00Z"
    }
  ]
}
```

---

### `PUT /teaching-stats/:teacherUsername/:year`
**說明**：教師填報或更新某年度的教學統計（冪等操作，有則更新，無則新增）

**權限**：
- `teacher`、`pastor`：只能填報自己（`:teacherUsername` 必須等於自己；前端 `saveTeachingStatsOnServer()`。
  接上後端時前端的填報表單只給教師，管理員在管理員頁面看全部）
- `admin`：可代為填報任何教師或牧者
- `church` 取自該帳號目前所屬的教會；`submittedAt` 為最後一次填報的時間

**Request Body**：
```json
{
  "oneOnOne30": 12,
  "oneToMany30": 6,
  "oneOnOneShining": 8,
  "oneToManyShining": 3
}
```

**Validation 規則**：
- 所有欄位必填，型別為非負整數（`>= 0`）
- `year` 需合理範圍（2020 ～ 當前年份 + 1）

**Response**：
```json
{
  "success": true,
  "data": {
    "teacherUsername": "teacher01",
    "year": 2025,
    "church": "愛與話語",
    "oneOnOne30": 12,
    "oneToMany30": 6,
    "oneOnOneShining": 8,
    "oneToManyShining": 3,
    "submittedAt": "2025-12-31T23:00:00Z"
  }
}
```

**錯誤**：
- `400 VALIDATION_ERROR`：欄位缺漏、非整數或為負數，或年度超出範圍
- `403 FORBIDDEN`：教師嘗試填報他人數據
- `404 USER_NOT_FOUND`：`:teacherUsername` 不是啟用中的教師或牧者帳號

---

### `GET /teaching-stats/summary?year=2025`
**說明**：SS 中央用 — 取得某年度所有教師統計的彙總（含全體合計）

**權限**：`admin`

**Response**：
```json
{
  "success": true,
  "data": {
    "year": 2025,
    "rows": [
      {
        "teacherUsername": "teacher01",
        "realName": "王大明",
        "church": "愛與話語",
        "oneOnOne30": 12,
        "oneToMany30": 6,
        "oneOnOneShining": 8,
        "oneToManyShining": 3,
        "total": 29,
        "submittedAt": "2025-12-31T23:00:00Z"
      }
    ],
    "totals": {
      "oneOnOne30": 120,
      "oneToMany30": 60,
      "oneOnOneShining": 80,
      "oneToManyShining": 30,
      "total": 290
    }
  }
}
```

---

## 10. 聽課預約 Booking System

> **新增於 v1.3.0**  
> 管理「教師為學員安排聽課場次（BookingSession）」及「個別學員出席與回饋（BookingAttendee）」的完整預約流程。

---

### 10.1 預約場次 Booking Sessions

> **誰能看、誰能改**
> - 預約由學員的輔導教師安排與管理（建立、確認時間、取消、完成、備註、新增學員）；
>   能邀請的學員只限該教師看得到的學員（同教會、同性別）
> - 學員只看得到自己被邀請的預約
> - 講師（連結到教師或牧者帳號）看得到自己授課的預約與其中**全部**學員，可記錄出席，但不能改預約本身
> - 同教會的牧者看得到教會的所有預約與學員出席（唯讀，`church` 查詢）；`admin` 看得到全部教會，
>   可不帶 `church` 查全部、或帶 `church` 只看一間（前端 `ChurchBookings.vue`，兩者共用）
> - 男、女教師可各自為自己的學員預約同一堂課（同講師、課程、時段），資料上是兩筆場次；
>   「我的授課」畫面把它們合併成一堂課顯示

> **時間規則**（前端 `src/utils/bookingRules.ts`；預約是安排**還沒上**的課，課上完之後才記錄發生了什麼）
> - 建立預約的 `proposedAt`：必填，須**晚於現在**，否則 `400 VALIDATION_ERROR`；上過的課不能事後才建立預約
> - 確認時間的 `confirmedAt`：必填，**可以是過去的時間**（課已經上過、忘了先確認時補填，才能記錄出席），
>   但不可早於建立預約的時間（`createdAt`，以分鐘比較），否則 `400 VALIDATION_ERROR`
> - 只有 `pending` 的場次能確認時間，否則 `409 BOOKING_NOT_PENDING`
> - 完成場次、記錄出席（`attendanceStatus`）：時間須已確認（否則 `409 BOOKING_NOT_CONFIRMED`），
>   且已到開始時間（`confirmedAt`，否則 `409 BOOKING_NOT_STARTED`）；已完成的場次仍可更正出席
> - 時間為牆上時間（台灣時間，見〈時間格式〉），範例中的 `createdAt` 等系統時間戳記為 UTC

#### 取得教師的所有預約場次
```
GET /bookings/sessions?teacherUsername={username}&status={status}
```

| 查詢參數 | 型別 | 必填 | 說明 |
|----------|------|------|------|
| `teacherUsername` | string | 否 | 篩選特定教師建立的場次 |
| `lecturerUsername` | string | 否 | 篩選此帳號擔任講師的場次（透過 `Lecturer.linkedUsername`，即「我的授課」） |
| `church` | string | 否 | 依教會篩選；`pastor` 只能查自己的教會（「教會預約總覽」，唯讀） |
| `studentUsername` | string | 否 | 只列這位學員被邀請的場次 |
| `status` | string | 否 | `pending \| confirmed \| completed \| cancelled` |
| `includeAttendees` | boolean | 否 | `true` 時每筆附上 `attendees`（只列檢視者看得到的學員）與 `hiddenAttendeeCount`（看不到的人數，不含姓名） |

所有參數都可省略：回傳檢視者看得到的全部場次（新的在前）。前端接上後端時以 `GET /bookings/sessions?includeAttendees=true`
一次載入（`bookingsStore.loadBookings()`），預約資料只放在記憶體。

**回應範例**
```json
{
  "success": true,
  "data": [
    {
      "id": "2b9c3f0e-5d1a-4c7e-9a52-6f1d3e8b7a40",
      "courseId": "bible-01",
      "courseTitle": "聖經時觀",
      "lecturerId": "7d1e2c4a-90b3-4f6e-8a15-2c9b0e4d6f73",
      "lecturerName": "王大明",
      "lecturerTitle": "pastor",
      "teacherUsername": "teacher_wang",
      "proposedAt": "2026-07-15T14:00",
      "confirmedAt": "2026-07-15T14:00",
      "durationMinutes": 90,
      "status": "confirmed",
      "prep": {
        "scriptures": ["約翰福音 1:1-18", "創世紀 1:1"],
        "readingNotes": "請先思考：信仰對你的意義是什麼",
        "materials": "請攜帶聖經"
      },
      "teacherSessionNotes": "",
      "church": "愛與話語",
      "isGroupSession": true,
      "createdAt": "2026-07-01T02:00:00.000Z",
      "updatedAt": "2026-07-02T01:00:00.000Z"
    }
  ]
}
```

#### 取得我擔任講師的預約場次
```
GET /bookings/sessions?lecturerUsername={username}&includeAttendees=true
```

**權限**：只能查詢自己（`lecturerUsername` = 登入者），`admin` 可查任何人

回傳 `lecturerId` 屬於該帳號連結之講師資料、且 `status != cancelled` 的場次，依時間排序；
`includeAttendees=true` 時每筆場次附上**全部**學員（不套用性別規則）與顯示名稱。
對應前端 `bookingsStore.getSessionsByLecturers()`、`useMyLectures()` 與 `TeacherLectureSchedule.vue`。

**待記錄提醒**：時間已過、時間已確認、且仍有學員停在 `invited` 的課（同課程同時段合併計算）算作「待記錄」，
前端在「我的授課」分頁顯示數字並標示這些課。後端可在回應附上 `awaitingAttendanceCount`，或由前端自行計算。

#### 取得學員的預約場次（含出席資料）
```
GET /bookings/sessions?studentUsername={username}
```
回傳該學員所有 BookingAttendee 對應的 Session，並 join attendee 出席資料。

**權限**：學員本人；綁定的家長；看得到這位學員的教師、同教會牧者、`admin`（唯讀）。
家長在孩子的資料抽屜「預約」分頁看到即將到來與過去的預約、出席與取消原因（前端 `StudentBookingsSummary.vue`）。
學員寫的 `studentFeedback` 在前端只顯示給學員本人、教師、牧者與 `admin`，不顯示給家長。
學員與家長的首頁會提示下一堂預約課，以及時間還沒到就取消的預約（前端 `LectureNotice.vue`）。

---

#### 建立預約場次
```
POST /bookings/sessions
```

**權限**：`teacher`、`admin`

**Request Body**
```json
{
  "courseId": "bible-01",
  "courseTitle": "聖經時觀",
  "lecturerId": "7d1e2c4a-90b3-4f6e-8a15-2c9b0e4d6f73",
  "lecturerName": "王大明",
  "lecturerTitle": "pastor",
  "proposedAt": "2026-07-15T14:00",
  "durationMinutes": 90,
  "prep": {
    "scriptures": ["約翰福音 1:1-18"],
    "readingNotes": "請先思考...",
    "materials": ""
  },
  "studentUsernames": ["student_a", "student_b"],
  "church": "愛與話語"
}
```

**Validation 規則**：`proposedAt` 必填、須晚於現在（見上方〈時間規則〉）

`church`：教師只能是自己所屬的教會（指定別的教會回 `403 FORBIDDEN`：那間教會的牧者會因此看到這些學員）；
管理員可指定任何啟用中的教會。不傳時為建立者所屬的教會

**回應**：同取得單一場次的結構，並自動建立對應的 `booking_attendees` 記錄。

---

#### 更新場次狀態
```
PATCH /bookings/sessions/:sessionId/status
```

**Request Body**
```json
{
  "status": "confirmed",
  "confirmedAt": "2026-07-15T14:00",
  "cancelReason": ""
}
```

| status 值 | 說明 |
|-----------|------|
| `pending` | 初始狀態，等待確認 |
| `confirmed` | 時間已確認 |
| `completed` | 課程已完成，回饋已填寫 |
| `cancelled` | 已取消（可附原因） |

改為 `confirmed` 時：場次須為 `pending`（否則 `409 BOOKING_NOT_PENDING`），`confirmedAt` 必填，
可以是過去的時間，但不可早於建立預約的時間（否則 `400 VALIDATION_ERROR`，見上方〈時間規則〉）。

---

#### 更新預習內容
```
PATCH /bookings/sessions/:sessionId/prep
```

**Request Body**
```json
{
  "scriptures": ["約翰福音 1:1-18"],
  "readingNotes": "更新說明...",
  "materials": "請攜帶聖經"
}
```

---

#### 完成場次（標記完成並儲存整體備注）
```
POST /bookings/sessions/:sessionId/complete
```

**Request Body**
```json
{
  "teacherSessionNotes": "整體場次順利，學員反應良好"
}
```

場次須為 `confirmed`（否則 `409 BOOKING_NOT_CONFIRMED`）且已到開始時間（否則 `409 BOOKING_NOT_STARTED`）。
此端點可一併接收每位學員的出席與回饋，與場次在同一個交易中寫入（任何一筆不符規則時整個不寫入）：
```json
{
  "teacherSessionNotes": "整體場次順利",
  "attendees": {
    "student_a": { "attendanceStatus": "attended", "teacherFeedback": "表現積極" },
    "student_b": { "attendanceStatus": "absent" }
  }
}
```
接上後端時前端以此一次送出（`bookingsStore.finishSessionOnServer()`）；示範模式仍是先逐一記錄每位學員再完成
（`finishSession()`）。回應為完成後的場次（含 `attendees`）。

---

#### 刪除場次（及所有關聯學員記錄）
```
DELETE /bookings/sessions/:sessionId
```

**權限**：`teacher`（本人）、`admin`

---

### 10.2 場次學員 Booking Attendees

#### 取得場次的所有學員記錄
```
GET /bookings/sessions/:sessionId/attendees
```

**權限與過濾**：
- 安排的教師：只回傳看得到的學員，另附 `hiddenAttendeeCount`（看不到的人數，不含姓名）
- 該場次的講師（連結帳號）、同教會 `pastor`、`admin`：回傳全部學員
- 學員：只回傳自己的那一筆

**回應範例**（`hiddenAttendeeCount` 對看得到全部學員的人為 `0`）
```json
{
  "success": true,
  "data": {
    "attendees": [
    {
      "sessionId": "2b9c3f0e-5d1a-4c7e-9a52-6f1d3e8b7a40",
      "studentUsername": "student_a",
      "attendanceStatus": "attended",
      "studentFeedback": "這次課程讓我對信仰有更深的認識",
      "teacherFeedback": "學員專注，表現積極",
      "feedbackAt": "2026-07-15T08:00:00.000Z",
      "linkedListenSessionId": null,
      "createdAt": "2026-07-01T02:00:00.000Z",
      "updatedAt": "2026-07-15T08:00:00.000Z"
    }
  ],
    "hiddenAttendeeCount": 0
  }
}
```

---

#### 新增學員至場次
```
POST /bookings/sessions/:sessionId/attendees
```

**Request Body**
```json
{
  "studentUsername": "student_c"
}
```

只有 `pending` 或 `confirmed` 的場次可以加人；已取消或已完成的回 `400 INVALID_STATUS_TRANSITION`

---

#### 更新學員出席狀態與回饋
```
PATCH /bookings/sessions/:sessionId/attendees/:studentUsername
```

**權限**：
- 安排的教師：可更新看得到的學員的所有欄位
- 該場次的講師（連結帳號）：只能更新 `attendanceStatus`；可更新任何學員（不分性別）
- 更新 `attendanceStatus` 時（教師或講師）：場次須已確認時間（`status` 為 `confirmed` 或 `completed`，
  否則 `409 BOOKING_NOT_CONFIRMED`），且已到開始時間（否則 `409 BOOKING_NOT_STARTED`）
- 學員：只能更新自己的 `studentFeedback`

**Request Body**
```json
{
  "attendanceStatus": "attended",
  "teacherFeedback": "表現良好，繼續加油",
  "studentFeedback": "收穫很多，感謝老師",
  "linkedListenSessionId": "c0a8e2f4-1b6d-4e9a-b3c7-5f2d8a1e9b06"
}
```

| attendanceStatus 值 | 說明 |
|---------------------|------|
| `invited` | 已邀請，尚未確認出席 |
| `attended` | 已出席 |
| `absent` | 缺席 |

---

### 10.3 API 端點一覽

| 功能 | 方法 | 路徑 |
|------|------|------|
| 取得場次列表 | `GET` | `/bookings/sessions` |
| 我的授課（講師） | `GET` | `/bookings/sessions?lecturerUsername=` |
| 建立新場次 | `POST` | `/bookings/sessions` |
| 更新場次狀態 | `PATCH` | `/bookings/sessions/:id/status` |
| 更新預習內容 | `PATCH` | `/bookings/sessions/:id/prep` |
| 完成場次 | `POST` | `/bookings/sessions/:id/complete` |
| 刪除場次 | `DELETE` | `/bookings/sessions/:id` |
| 取得場次學員 | `GET` | `/bookings/sessions/:id/attendees` |
| 新增學員 | `POST` | `/bookings/sessions/:id/attendees` |
| 更新學員回饋 | `PATCH` | `/bookings/sessions/:id/attendees/:username` |

---

## 11. 資料模型定義

### User（使用者）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 系統唯一 ID（UUID） |
| `username` | string | 登入帳號（唯一，英數字） |
| `passwordHash` | string | 密碼雜湊值（bcrypt，後端儲存，不回傳） |
| `role` | `student` \| `teacher` \| `pastor` \| `parent` \| `admin` | 角色 |
| `church` | string | 所屬教會名稱 |
| `displayName` | string? | 暱稱（公開顯示） |
| `realName` | string? | 真實姓名（管理端顯示，不對其他學員公開） |
| `loginMethod` | `credentials` \| `google` \| `line` | 首次登入方式；社群帳號沒有密碼 |
| `email` | string? | 選填，可用來登入；小寫儲存，不可重複 |
| `emailVerified` | boolean | 信箱是否已驗證（規劃中，見[帳號與信箱](#帳號與信箱規劃)） |
| `mustChangePassword` | boolean | 管理員設定的密碼，須在下次登入時更換 |
| `gender` | `male` \| `female` \| null | 性別，只用於 `student`、`teacher`；null = 未設定 |
| `childUsernames` | string[]? | 只用於 `parent`：綁定的孩子（後端對應 `parent_children` 表） |
| `avatarUrl` | string? | 頭像 URL |
| `isActive` | boolean | 是否啟用（false = 軟刪除） |
| `lastLoginAt` | ISO8601? | 最後登入時間 |
| `createdAt` | ISO8601 | 建立時間 |
| `updatedAt` | ISO8601 | 最後更新時間 |

### ListenSession（聽課紀錄）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 唯一 ID（UUID 或時間戳） |
| `username` | string | 學員帳號（FK → User） |
| `courseId` | string | 課程 ID（FK → Course） |
| `lecturer` | string | 授課講師名稱（自由文字，來自講師名稱+職稱） |
| `listenedAt` | `YYYY-MM-DDTHH:mm` | 學員填報的聆聽時間 |
| `notes` | string | 學員心得（可為空） |
| `createdAt` | ISO8601 | 系統建立時間 |
| `updatedAt` | ISO8601? | 最後修改時間（null 表示從未修改） |

### Course（課程）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 唯一 ID（格式：`bible-01`, `lecture-01`） |
| `title` | string | 課程名稱 |
| `category` | `bible` \| `lecture` | 分類 |
| `description` | string | 課程說明 |
| `coverColor` | string | 卡片封面 CSS 顏色/漸層 |
| `duration` | number | 課程時長（秒） |

### Lecturer（講師）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 唯一 ID |
| `name` | string | 講師顯示名稱 |
| `title` | string | 稱謂代碼（`pastor`、`preacher`、`elder`…，見 `POST /lecturers`） |
| `church` | string | 所屬教會 |
| `courseIds` | string[] | 可授課的課程 ID 清單（用於篩選建議講師） |
| `linkedUsername` | string? | 連結的教師或牧者帳號（FK → users.username）；空則為外來/自訂講師。連結後該帳號有「我的授課」 |

### StudentAssignment（關懷配對）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `studentUsername` | string | 學員帳號（FK） |
| `teacher` | string? | 輔導教師帳號（FK） |
| `pastor` | string? | 分區牧者帳號（FK） |
| `updatedAt` | ISO8601 | 最後更新時間 |

### BookingSession（預約場次）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 唯一 ID |
| `courseId` / `courseTitle` | string | 課程（名稱冗餘保存，課程改名或刪除後仍可顯示） |
| `lecturerId` / `lecturerName` / `lecturerTitle` | string | 講師（同上冗餘保存；`lecturerTitle` 為稱謂代碼） |
| `teacherUsername` | string | 安排預約的教師 |
| `proposedAt` | 牆上時間 | 提議時間，如 `2026-06-25T14:00`（以 `Asia/Taipei` 解讀，見資料庫文件 5.14） |
| `confirmedAt` | 牆上時間? | 確認後的時間 |
| `durationMinutes` | number | 預計時長（分鐘） |
| `status` | `pending` \| `confirmed` \| `completed` \| `cancelled` | 狀態 |
| `cancelReason` | string? | 取消原因（學員看得到） |
| `prep` | `{ scriptures: string[], readingNotes: string, materials: string }` | 預習內容 |
| `teacherSessionNotes` | string | 完成後的整體備註 |
| `church` | string | 教會 |
| `isGroupSession` | boolean | 是否多人場次 |
| `createdAt` / `updatedAt` | ISO8601 | 系統時間 |

### BookingAttendee（場次學員）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `sessionId` | string | 所屬場次 |
| `studentUsername` | string | 學員 |
| `attendanceStatus` | `invited` \| `attended` \| `absent` | 出席狀態 |
| `studentFeedback` | string | 學員心得（學員或教師代填） |
| `teacherFeedback` | string | 教師對此學員的回饋 |
| `feedbackAt` | ISO8601? | 回饋時間 |
| `linkedListenSessionId` | string? | 連結的聽課紀錄（選填） |

### InviteCode（邀請碼）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `code` | string | 如 `SS-TCH-K7M2QX9D`（格式見 `POST /admin/invite-codes`） |
| `role` | 角色 | 以此碼註冊的角色 |
| `church` | string? | 指定教會（`admin` 為空） |
| `createdBy` | string | 產生的管理員 |
| `createdAt` / `expiresAt` | ISO8601 | 產生與到期時間 |
| `usedBy` / `usedAt` | string? / ISO8601? | 使用者與使用時間 |
| `revoked` | boolean | 是否已作廢 |

### CourseFeedback（心得回覆）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 唯一 ID |
| `author` | string | 回覆的教師、牧者或管理員帳號 |
| `message` | string | 內容 |
| `createdAt` | ISO8601 | 時間；學員的「新回覆」依此與已讀時間比較 |

### ShiningProject（閃耀計畫）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `name` / `birthday` / `church` / `schoolGrade` | string | 基本資料（學員自填） |
| `faithPhase1` | `{ [項目]: boolean }` | 第一階段 25 項：信仰指標 `worship`、`prayer`、`independent`、`reply`、`share`；讀經目標 `readMatthew` 等 6 項；聖經人物 `personAbraham` 等 10 項；基本信仰 `eduWorship`、`eduOffering`、`eduPrayer`、`eduAffection` |
| `faithPhase2` | `{ [項目]: boolean }` | 第二階段 11 項：信仰指標 `courses30`（見 `PATCH /shining/:username`）、`morningWorship`、`churchService`、`wednesday`、`copySermon`；讀經目標 `readOldTestament`、`readNewTestament`；傳道目標 `bringFriend`；信仰教育 `eduDeacon`、`eduRelationships`；進階教育 `eduWolmyeongdong` |
| `advancedChallenges` | `{ [項目]: boolean }` | 進階挑戰 4 項：`bookVietnamWar`、`bookPath`、`bookSaved`、`witness` |
| `customChallenge` | string | 舊版表單的自訂挑戰；新版沒有這一欄，填過的內容保留，前端不再顯示 |
| `characterLectures` / `comingOfAgeTopics` | `{ [主題名稱]: { speaker, date } }` | 專題講座登記（依主題名稱，見「專題主題」） |

### Theme（專題主題）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | string | 唯一 ID |
| `church` | string | 教會 |
| `type` | `character` \| `comingOfAge` | 品格力或成年禮 |
| `name` | string | 主題名稱 |
| `sortOrder` | number | 顯示順序 |

---

## 12. 錯誤碼一覽

> 前端依 `error.code` 顯示使用者目前語系的訊息（`src/i18n/locales/*.json` 的 `api.codes.*`），
> 所以後端的 `error.message` 主要給開發者看；`VALIDATION_ERROR` 例外，前端直接顯示後端訊息，
> 請在訊息中指出哪個欄位有問題。新增錯誤碼時請一併補上中英文訊息，
> `src/i18n/__tests__/apiCodes.spec.ts` 會檢查這張表的每個錯誤碼都有翻譯。

| HTTP 狀態碼 | 錯誤碼 | 中文說明 |
|-------------|--------|---------|
| 400 | `VALIDATION_ERROR` | 請求參數格式錯誤或驗證失敗 |
| 429 | `TOO_MANY_REQUESTS` | 嘗試次數過多，暫時鎖住；`Retry-After` 標頭為需等待的秒數（見[嘗試次數限制](#嘗試次數限制)） |
| 400 | `INVALID_DATE_FORMAT` | 日期時間格式不正確 |
| 400 | `INVALID_STATUS_TRANSITION` | 場次狀態流轉不合法（如已完成場次不可再確認） |
| 401 | `UNAUTHORIZED` | 未提供 Token 或 Token 無效 |
| 401 | `INVALID_CREDENTIALS` | 帳號或密碼錯誤 |
| 401 | `USE_SOCIAL_LOGIN` | 帳號沒有密碼，請用 Google / LINE 登入 |
| 401 | `TOKEN_EXPIRED` | Access Token 已過期，請呼叫 /auth/refresh |
| 401 | `REFRESH_TOKEN_EXPIRED` | Refresh Token 已過期，需重新登入 |
| 403 | `FORBIDDEN` | 有登入但無權限執行此操作 |
| 403 | `STUDENT_NOT_VISIBLE` | 依可見範圍規則看不到此學員（如指派異性學員給教師） |
| 409 | `BOOKING_NOT_CONFIRMED` | 場次時間尚未確認，還不能記錄出席或完成 |
| 409 | `BOOKING_NOT_STARTED` | 課程還沒開始，還不能記錄出席或完成 |
| 409 | `LECTURER_EXISTS` | 這間教會已有同名、同稱謂的講師 |
| 409 | `LECTURER_ACCOUNT_LINKED` | 這個帳號已連結到另一筆講師資料 |
| 409 | `BOOKING_NOT_PENDING` | 場次已確認或已結束，不能再確認時間 |
| 403 | `ACCOUNT_DISABLED` | 帳號已被停用（isActive = false） |
| 404 | `USER_NOT_FOUND` | 找不到此使用者 |
| 404 | `COURSE_NOT_FOUND` | 找不到此課程 |
| 404 | `SESSION_NOT_FOUND` | 找不到此聽課紀錄 |
| 404 | `BOOKING_SESSION_NOT_FOUND` | 找不到此預約場次 |
| 404 | `BOOKING_ATTENDEE_NOT_FOUND` | 找不到此場次的學員記錄 |
| 404 | `LECTURER_NOT_FOUND` | 找不到此講師 |
| 404 | `STATS_NOT_FOUND` | 找不到此年度教學統計 |
| 409 | `USERNAME_TAKEN` | 帳號名稱已被使用（不分大小寫） |
| 409 | `EMAIL_TAKEN` | 信箱已被其他帳號使用 |
| 409 | `THEME_EXISTS` | 同一教會已有同名的專題主題 |
| 400 | `WEAK_PASSWORD` | 密碼不符合密碼規則（見 `POST /auth/register`） |
| 400 | `CHURCH_REQUIRED` | 沒有選擇所屬教會（註冊、首次社群登入） |
| 400 | `INVALID_INVITE_CODE` | 邀請碼無效、過期或已作廢 |
| 400 | `CHILD_NOT_FOUND` | 家長填寫的孩子帳號不是這間教會的學員（不指出是哪一位） |
| 400 | `INVITE_CODE_ALREADY_USED` | 邀請碼已被使用，無法作廢 |
| 404 | `INVITE_CODE_NOT_FOUND` | 找不到此邀請碼 |
| 403 | `PASSWORD_CHANGE_REQUIRED` | 須先修改管理員設定的密碼 |
| 409 | `ATTENDEE_ALREADY_EXISTS` | 該學員已加入此場次 |
| 500 | `INTERNAL_ERROR` | 伺服器內部錯誤 |

---

## 13. 前端串接遷移指南

> 目前前端使用 `localStorage` 作為臨時資料庫，後端串接後需逐步替換。

### localStorage → API 對照表

| 前端 localStorage Key | 對應 API 端點 |
|----------------------|--------------|
| `superstart_user` | `GET /auth/me` |
| `superstart_users_db` | `GET /admin/users` |
| `superstart_progress_db` | `GET /progress/:username` |
| `superstart_lecturers_db` | `GET /lecturers` |
| `superstart_student_teacher_db` | `GET /assignments/:studentUsername` |
| `superstart_shining_project_db` | `GET /shining/:username`、`GET /shining` |
| `superstart_restrictions_db` | `GET /page-restrictions`（自己的隨 `GET /auth/me` 的 `restrictedPages`） |
| `superstart_character_themes_db` | `GET /themes`（`type=character`） |
| `superstart_coming_of_age_themes_db` | `GET /themes`（`type=comingOfAge`） |
| `superstart_teaching_stats_db` | `GET /teaching-stats` / `PUT /teaching-stats/:username/:year` |
| `superstart_booking_sessions_db` | `GET /bookings/sessions?includeAttendees=true` / `POST /bookings/sessions` |
| `superstart_booking_attendees_db` | 隨上一列的 `attendees` 載入；`PATCH /bookings/sessions/:id/attendees/:username` |
| `superstart_invite_codes` | `GET` / `POST /admin/invite-codes`、`DELETE /admin/invite-codes/:code` |
| `superstart_feedback_db` | `GET` / `POST /progress/:username/:courseId/feedback` |
| `superstart_feedback_seen_db` | `GET /progress/:username/feedback/unread`、`POST .../feedback/seen` |
| `superstart_retired_usernames` | 不需要 API：已停用的帳號列仍在，名稱的唯一限制照常生效 |

接上後端時，上表**所有**資料都由伺服器取得（第二階段起，預約、閃耀計畫、教學統計、頁面限制也是），
**只放在記憶體、不寫入 localStorage**（教會的共用電腦上不留下其他人的資料），登出或換人登入時清除；
以前留在瀏覽器的這些在開啟網站時刪除（`src/utils/persist.ts` 的 `persistUnlessBackend()`）。
管理員的「資料備份」因此只說明資料由後端的資料庫備份，不再提供匯出與還原，也不再提醒備份
（`src/utils/backup.ts` 的 `SERVER_KEYS` 涵蓋全部）。

以下只屬於這台裝置，接上後端後仍留在瀏覽器（不對應 API）：`superstart_session`（登入期限計時）、
`superstart_lang`（語言）、`superstart_last_backup_at`（上次備份時間）；`superstart_user` 改由 `GET /auth/me` 取得。

學員還沒送出的聽課心得，以及教師、牧者、管理員還沒送出的回覆，暫存在 `sessionStorage` 的 `superstart_note_drafts`（`src/utils/noteDrafts.ts`），不送到伺服器：
只在同一個瀏覽器分頁內有效，送出、按下登出、換人登入或關閉分頁後就不在了；閒置而自動登出時保留，讓本人登入後接著寫。

### Store 函式 → API 對照表

| 前端 Store 函式 | 對應 API 呼叫 |
|----------------|--------------|
| `addListenSession()` | `POST /progress/:username/:courseId/sessions` |
| `updateListenSession()` | `PATCH /progress/:username/:courseId/sessions/:sessionId` |
| `getStudentProgress()` | `GET /progress/:username/:courseId/sessions` |
| `addFeedback()` / `markFeedbackSeen()` | 接上後端時改用 `addFeedbackOnServer()` / `markFeedbackSeenOnServer()`；載入：`loadFeedback()`（`GET /progress/:username/feedback`）、`loadFeedbackOverview()`（`GET /feedback`）（已完成） |
| `addListenSession()` / `updateListenSession()` | 接上後端時改用 `addListenSessionOnServer()` / `updateListenSessionOnServer()`（已完成） |
| `loadProgress()` / `loadProgressOverview()` | `GET /progress/:username?includeSessions=true`、`GET /progress?includeSessions=true`（學員頁面；教師、牧者、家長頁面；已完成） |
| `addLecturer()` / `updateLecturer()` / `deleteLecturer()` | 接上後端時改用 `loadLecturers()`、`addLecturerOnServer()` 等：`/lecturers`（已完成） |
| `assignStudentCaretaker()` / `removeStudentCaretaker()` | 接上後端時改用 `setCaretakerOnServer()`：`PUT /assignments/:studentUsername`、`DELETE /assignments/:studentUsername/:role`（已完成） |
| `loadAssignments()` / `loadVisibleAccounts()` | `GET /assignments`、`GET /users`（教師、牧者、家長頁面載入時；已完成） |
| `bindChild()` / `unbindChild()` | 接上後端時改用 `setChildBinding()`：`PUT` / `DELETE /parents/:parentUsername/children/:studentUsername`（已完成） |
| `setGender()` | 接上後端時改用 `setGenderOnServer()`：`PUT /users/:username/gender`（已完成） |
| `getShiningProject()` | 接上後端時先 `loadShining()`（`GET /shining/:username`）或 `loadShiningOverview()`（`GET /shining`）（已完成） |
| `updateShiningBasicInfo()` 等 | 接上後端時改用 `updateShiningBasicInfoOnServer()`、`updateShiningChecklistOnServer()` 等：`PATCH /shining/:username`（已完成） |
| `addLecturer()` | `POST /lecturers` |
| `updateLecturer()` | `PUT /lecturers/:lecturerId` |
| `deleteLecturer()` | `DELETE /lecturers/:lecturerId` |
| `toggleRestriction()` | 接上後端時改用 `toggleRestrictionOnServer()`：`POST /admin/page-restrictions/:username/toggle`；載入：`loadRestrictions()`（`GET /page-restrictions`）（已完成） |
| `saveTeachingStats()` | 接上後端時改用 `saveTeachingStatsOnServer()`：`PUT /teaching-stats/:username/:year`（已完成） |
| `getTeachingStats()` | 接上後端時先 `loadTeachingStats()`：`GET /teaching-stats`（已完成） |
| `getAllTeachingStats()` | `GET /teaching-stats/summary?year=...` |
| `bookingsStore.loadBookings()` | `GET /bookings/sessions?includeAttendees=true`（各頁面載入時；已完成） |
| 接上後端時：`proposeSessionOnServer()`、`confirmSessionOnServer()`、`cancelSessionOnServer()`、`finishSessionOnServer()`、`recordAttendanceOnServer()`、`saveStudentFeedbackOnServer()` | 下列對應的端點（已完成；`finishSessionOnServer()` 以 `complete` 一併送出出席） |
| `bookingsStore.proposeSession()`（先檢查時間，再呼叫 `createSession()`） | `POST /bookings/sessions` |
| `bookingsStore.confirmSession()`（確認時間）、`updateSessionStatus()`（取消） | `PATCH /bookings/sessions/:id/status` |
| `bookingsStore.updatePrep()` | `PATCH /bookings/sessions/:id/prep` |
| `bookingsStore.finishSession()`（先檢查已開始，再記錄每位學員並呼叫 `completeSession()`） | `PATCH .../attendees/:username` 後 `POST /bookings/sessions/:id/complete` |
| `bookingsStore.recordAttendance()`（講師記錄出席）、`updateAttendee()`（學員填寫心得） | `PATCH /bookings/sessions/:id/attendees/:username` |
| `bookingsStore.addAttendeeToSession()` | `POST /bookings/sessions/:id/attendees` |
| `bookingsStore.deleteSession()` | `DELETE /bookings/sessions/:id` |
| `bookingsStore.getSessionsByTeacher()` | `GET /bookings/sessions?teacherUsername=...` |
| `bookingsStore.getSessionsByLecturers()` | `GET /bookings/sessions?lecturerUsername=...` |
| `coursesStore.getFeedback()` / `addFeedback()` | `GET` / `POST /progress/:username/:courseId/feedback` |
| `coursesStore.coursesWithUnreadFeedback()` / `markFeedbackSeen()` | `GET /progress/:username/feedback/unread` / `POST .../feedback/seen` |
| `bookingsStore.cancelOpenSessionsOf()` | 由 `DELETE /admin/users/:username` 在後端處理 |
| `authStore.setGender()` | `PUT /users/:username/gender` |
| `authStore.bindChild()` / `unbindChild()` | `PUT` / `DELETE /parents/:parentUsername/children/:studentUsername` |
| `authStore.parentsOf()` / `childrenOf()` | `GET /students/:studentUsername/parents` / `GET /parents/:parentUsername/children` |
| `useAccountCleanup().releaseRole()` | `DELETE /admin/users/:username`、`PUT /admin/users/:username`（改角色）在後端處理 |
| `utils/scope.ts`（`canViewStudent` / `canViewAttendee` 等） | 後端每個學員相關 API 的授權過濾 |
| `bookingsStore.getUpcomingSessions()` | `GET /bookings/sessions?studentUsername=...&upcoming=true` |
| `bookingsStore.getPastSessions()` | `GET /bookings/sessions?studentUsername=...&past=true` |
| `authStore.login()` / `logout()` | `POST /auth/login`（含 `rememberMe`）/ `POST /auth/logout` |
| `authStore.register()` | `POST /auth/register` |
| `authStore.exchangeOAuthCode()` / `completeProfile()` | `POST /auth/exchange` / `PUT /auth/complete-profile` |
| `authStore.updateProfile()` | `PATCH /auth/me` |
| `authStore.updatePassword()` | `POST /auth/reset-password`（改自己的密碼） |
| `authStore.adminResetPassword()` | `PUT /admin/users/:username`（`password`） |
| `authStore.createAccount()` | `POST /admin/users` |
| `authStore.deleteAccount()` | `DELETE /admin/users/:username` |
| `authStore.generateInviteCode()` / `revokeInviteCode()` | `POST /admin/invite-codes` / `DELETE /admin/invite-codes/:code` |
| `authStore.consumeInviteCode()` | 由 `POST /auth/register`、`PUT /auth/complete-profile` 在後端處理 |
| `authStore.unbindChildEverywhere()`、`coursesStore.releaseStudent()` / `releaseCaretaker()` / `unlinkLecturerAccount()` | 由 `DELETE` / `PUT /admin/users/:username` 在後端處理（同 `releaseRole()`） |
| `coursesStore.updateShiningBasicInfo()` / `updateShiningChecklist()` | `PATCH /shining/:username`（只傳變更的欄位） |
| `bookingsStore.updateSessionProp()` | 依欄位對應 `PATCH /bookings/sessions/:id/status` 或 `/prep` |

### 搬移既有資料

後端上線時，請管理員在前端「資料備份」匯出一份備份檔（JSON），依資料庫文件
[第 9 節「從前端備份搬移資料」](./database_schema.md#9-從前端備份搬移資料) 搬進資料庫。重點：
密碼在前端是明碼，搬移時須雜湊並要求大家換密碼；前端的 ID 須換成 UUID 並保留對照；牆上時間以 `Asia/Taipei` 解讀。

### Token 管理策略

```
Access Token 有效期：1 小時（建議）
Refresh Token 有效期：未勾「記住我」閒置 2 小時、勾選 30 天（見下方〈記住我與閒置登出〉）

自動刷新流程：
1. 登入 → 取得 accessToken + refreshToken，存入 localStorage
2. 每次 API 請求，由前端 `src/utils/api.ts` 自動帶入 Authorization header
3. 若收到 401 TOKEN_EXPIRED，自動呼叫 POST /auth/refresh 換發新 Token
4. 若後端不再換發（401 REFRESH_TOKEN_EXPIRED、403 ACCOUNT_DISABLED），清除 Token，導向登入頁
5. 若暫時無法換發（連不上、5xx、429），保留 Token 與登入，下一個請求再試
```

#### 記住我與閒置登出

教會常用共用的電腦或平板，所以登入狀態有期限（前端 `src/utils/session.ts`）：

| | 未勾「記住我」（預設） | 勾選「記住我」 |
|---|---|---|
| 閒置多久登出 | 2 小時 | 30 天 |
| 關閉瀏覽器後 | 需重新登入 | 仍保持登入 |

- `POST /auth/login` 帶 `"rememberMe": true/false`；社群登入一律視為未勾選
- 後端對應：未勾選時 Refresh Token 有效期 2 小時、每次換發時重新計算（閒置期限）；勾選時 30 天。
  前端另會在閒置到期與瀏覽器重新開啟時自行登出，但**期限必須由後端執行**，前端的計時只是讓畫面即時反映
- 前端以 `localStorage` 保存登入（各分頁共用），以 `sessionStorage` 與 `BroadcastChannel` 判斷瀏覽器是否關閉過

#### 帳號變更時結束既有的登入

管理員**停用（刪除）帳號、更改角色、重設密碼**，或使用者**自己改密碼**時，該帳號既有的登入不能沿用到 Token 到期：
否則被降級或停用的人在 Access Token 的 1 小時、Refresh Token 的 30 天內仍以原本的身分操作。後端須：

1. **撤銷該帳號所有的 Refresh Token**（使用者自己改密碼時，保留目前這個工作階段的即可）。
2. **每次請求都以資料庫為準**檢查帳號是否仍啟用、角色為何，不能只信 Access Token 裡記載的角色：
   - 帳號已停用 → `403 ACCOUNT_DISABLED`
   - Token 簽發後角色已變更或密碼已重設 → `401 TOKEN_EXPIRED`，前端換發失敗後導向登入頁
   - 建議在 `users` 加上 `token_version`（或 `credentials_changed_at`），上述操作時遞增，Token 帶著簽發時的版本，
     版本不符即視為失效；這也讓 `POST /auth/refresh` 不會換發出帶舊角色的 Token。
3. `POST /auth/refresh` 換發時同樣重新讀取帳號狀態與角色。

### 前端串接步驟

前端已有呼叫 API 的共用工具 `src/utils/api.ts`（以 `fetch` 實作，不需另裝 axios）：
`apiGet` / `apiPost` / `apiPut` / `apiPatch` / `apiDelete` 會自動帶上 Access Token、遇到 `401` 時換發一次再重試、
15 秒逾時、可取消，並把第 12 節的錯誤碼依目前語系翻譯成 `ApiError`（`429` 會依 `Retry-After` 顯示等待時間）。

1. **設定 API 網址**：在 `.env.production` 設定 `VITE_API_BASE_URL` 並**重新建置**（網站的 CSP 只允許連線到這個網址），
   並把 `VITE_DEMO_MODE` 設為 `false`：前端以這兩個設定判斷是否接上後端（`src/utils/backendMode.ts`）
2. **Token 換發**（已完成）：`src/utils/api.ts` 遇到 `401` 時以 `POST /auth/refresh` 換發一次再重試；後端回 `401` 或
   `403 ACCOUNT_DISABLED` 時 App 登出並回到登入頁，登入頁說明「登入已過期，或帳號已有變更」；
   連不上、`5xx`、`429` 時保留登入，下一個請求再試（後端重啟或更新時，不會把使用中的人登出）。登入、註冊等不帶 Token 的請求不換發
3. **登入、註冊、登出、修改密碼、個人資料**（已完成）：`src/stores/parts/authBackend.ts`，由 auth store 的
   `signIn()` / `signUp()` / `signOut()` / `changeOwnPassword()` / `saveProfile()` / `refreshCurrentUser()` 提供，
   接上後端時畫面改用這幾個（示範模式仍用 `login()` 等）。帶邀請碼註冊時由後端決定角色與教會；
   家長以邀請碼註冊時，先以 `previewInviteCode()` 列出可選的孩子，註冊時一併綁定。
   社群登入（`exchangeOAuthCode()`、`completeProfile()`）尚未改接
4. **逐步替換各 Store**：依上方兩張對照表，把讀寫 `localStorage` 的地方改為呼叫 `apiGet` / `apiPost` 等。
   部分函式放在 `src/stores/parts/`（講師、心得回覆、閃耀計畫、教學統計、邀請碼、性別與家長綁定），
   由 `courses` / `auth` store 組合後對外提供，名稱不變。預約的 `createSession()`、`completeSession()` 等只是直接寫入
   （載入資料與測試用），畫面一律使用會先檢查規則的 `proposeSession()` / `confirmSession()` / `finishSession()` /
   `recordAttendance()`，改接 API 時替換這幾個即可；
   `bookings.ts` 與其他 store 無相依，可先串接 `/bookings/*`
5. **權限以後端為準**：前端的可見範圍（`src/utils/scope.ts`）、登入期限（`src/utils/session.ts`）只是讓畫面即時反映，
   後端回 `401` / `403` 時以後端為準
6. **搬移既有資料**：依上方〈搬移既有資料〉與資料庫文件第 9 節

---

## 版本紀錄

### v1.25.0（2026-12-31）註冊、出席與前一次登入的時間

- `POST /auth/login` 的 `user` 新增 `previousLoginAt`（前一次登入的時間），畫面上的「上次登入」改用它：之前顯示的是
  這一次登入的時間
- `GET /users` 的帳號新增 `createdAt`（註冊時間）與 `lastAttendedAt`（最近一次出席預約課程的時間）
- 說明前端的行為：「久未更新」改為從最近一次登記聽課或出席預約課程起算，還沒開始的學員從註冊起算；學員可以把出席過的
  預約課程登記到聽道記錄（使用既有的 `POST /progress/sessions`，不需要新的 API）

### v1.24.0（2026-12-31）最近使用的時間

- `GET /users` 的帳號新增 `lastActiveAt`（最近一次使用網站的時間），牧者頁面用來顯示教師多久沒有使用
- 說明前端的行為：學員超過 14 天沒有登記聽課時，教師、牧者的名冊會標示並可篩選，學員自己的頁面也會問候
  （依聽課紀錄的 `lastUpdated` 計算，不需要新的 API）

### v1.23.3（2026-12-28）還沒送出的回覆暫存在瀏覽器分頁

- 說明前端的行為（API 不變）：教師、牧者、管理員寫到一半的心得回覆，和學員的心得一樣暫存在 `sessionStorage`，
  重新整理或閒置登出後可以接著寫；送出、按下登出、換人登入或關閉分頁後就不在了

### v1.23.2（2026-12-28）暫時無法換發時保留登入

- 說明前端的行為（API 不變）：`POST /auth/refresh` 只有回 `401` 或 `403 ACCOUNT_DISABLED` 時才結束登入；
  連不上、`5xx`、`429` 時保留登入，下一個請求再試。之前除了連不上與逾時以外，一律登出

### v1.23.1（2026-12-28）沒有說明的課程

- 說明前端的行為（API 不變）：課程沒有 `description` 時不再顯示內建的說明文字（每門課都是同一句）；填了才顯示

### v1.23.0（2026-12-27）可以補確認已經上過的課

- `PATCH /bookings/sessions/:id/status` 改為 `confirmed` 時，`confirmedAt` 可以是過去的時間（之前須晚於現在），
  但不可早於建立預約的時間。教師忘了先確認時間時，補填實際上課的時間後就能完成場次、記錄出席；
  建立預約的 `proposedAt` 仍須晚於現在。前端須等後端更新後才能更新，否則補確認會收到 `400`

### v1.22.6（2026-12-25）開著的頁面自動更新資料

- 說明前端的行為（API 不變）：學員、教師、牧者、家長與管理員頁開著超過 2 分鐘後，使用者回到該分頁或視窗時，
  在背景重新呼叫該頁的 `GET`；頁面一直在畫面上時每 5 分鐘一次（使用者 30 秒內有操作則延後）。失敗時保留畫面上的資料；期間有寫入時再呼叫一次（最多 3 次），以免較早的回應蓋掉剛儲存的內容

### v1.22.5（2026-12-24）教師頁與管理員頁分開載入

- 說明前端的行為（API 不變）：教師、牧者、家長頁與管理員頁也改為各項資料分開載入。帳號、關懷配對或聽課紀錄沒有載入時
  不顯示名冊，頁面限制沒有載入時不顯示成員清單，以免依不完整的資料操作；其他資料失敗時列出名稱，只重新載入失敗的項目

### v1.22.4（2026-12-24）心得草稿與重複送出

- 第 13 節：說明學員還沒送出的心得暫存在瀏覽器分頁（API 不變）
- 前端在伺服器回應前不會重複送出同一個表單；`POST` 端點本身不檢查重複，其他用戶端要自行避免

### v1.22.3（2026-12-24）各分頁分開載入

- 說明前端的行為（API 不變）：學員頁的各項資料分開載入，一項失敗不影響其他分頁；聽課紀錄、閃耀計畫、預約與
  教師的年度教學人次申報，在伺服器回應前不顯示空白的內容或表單，以免儲存時蓋掉原有的資料

### v1.22.2（2026-12-24）內建課程清單的 ID

- 第 3 節：接上後端時，載入前與載入失敗時用的內建清單改用資料庫的課程 ID。之前 15 堂專題講座用的是示範模式的 ID，
  清單載入失敗時，教師頁的講師卡片顯示課程代碼，講師與預約表單也對不上伺服器的課程；API 不變

### v1.22.1（2026-12-24）網站不再使用專題課

- 新版表單沒有「品格力」與「成年禮」專題課，網站移除相關畫面。`/themes`、`characterLectures`、`comingOfAgeTopics`
  在後端不變、資料保留，只是前端不再使用（見[專題主題](#專題主題-themes)與第 7 節）

### v1.22.0（2026-12-23）配對附上姓名

- 第 6 節：`/assignments` 的回應多了 `teacherName`、`pastorName`，學員頁與閃耀計畫列印版才能顯示姓名而不是帳號

### v1.21.0（2026-12-23）閃耀計畫改版

- 第 7 節：勾選項目改為新版「SS閃耀計畫」兩個階段的內容（`faithPhase1` 25 項、`faithPhase2` 11 項、`advancedChallenges` 4 項），
  完整清單見資料庫設計 2.9 與前端 `src/utils/shiningForm.ts`。API 的格式不變，但舊項目（`prayerLong`、`readBible`、
  `shareFaith`、`morningProverb`、`custom`，以及 `advancedChallenges` 裡的 `wednesday`、`copySermon`）會回 `400`

### v1.20.2（2026-12-11）程式審查後的修正

- 第 10 節：建立預約時教師只能指定自己所屬的教會；已取消或已完成的場次不能再加入學員
- 第 8 節：管理員不能限制自己的頁面

### v1.20.1（2026-12-11）課程清單由後端提供

- 第 3 節：接上後端時前端以 `GET /courses` 取得課程清單；沒有說明或卡片顏色的課程沿用前端內建的

### v1.20.0（2026-12-10）管理操作紀錄

- 第 8 節新增 `GET /admin/audit-log`：改角色、重設密碼、停用帳號、邀請碼、頁面限制、家長綁定的紀錄（資料庫 2.23）

### v1.19.2（2026-12-09）註冊的次數限制、最近新綁定的家長

- 〈嘗試次數限制〉：沒有邀請碼的 `POST /auth/register`，同一個 IP 每小時 20 次（成功失敗都算），超過回 `429`
- 第 6 節新增 `GET /parent-bindings/recent`：最近 14 天新綁定的家長，給輔導教師、牧者確認

### v1.19.1（2026-12-03）家長自己填寫孩子的帳號

- `POST /auth/invite-codes/preview` 不再列出教會的學員（拿到邀請碼的人不應看到其他孩子的帳號）
- `POST /auth/register`、`PUT /auth/complete-profile`：家長填寫孩子的帳號，每一位都須是邀請碼教會的學員，
  否則 `400 CHILD_NOT_FOUND`（不指出是哪一位，計入嘗試次數限制）；最多 10 位
- 第 12 節新增 `CHILD_NOT_FOUND`

### v1.19.0（2026-12-01）預約、閃耀計畫、教學統計與頁面限制（第二階段）

- 第 7 節新增 `GET /shining`（看得到的所有學員，一次查出）；`PATCH` 某主題的講座值為 `null` 時刪除；牧者可更新負責教會的學員；
  專題主題的回應格式、同名已刪除主題重新啟用、`DELETE` 回應 `studentsWithRecords`
- 第 8 節新增 `GET /page-restrictions`；`GET /auth/me` 帶回 `restrictedPages`；`GET /admin/church-summary` 的計算方式
- 第 9 節：牧者也可填報自己的統計；`404 USER_NOT_FOUND`
- 第 10 節：`GET /bookings/sessions` 新增 `studentUsername`、`includeAttendees`（附 `hiddenAttendeeCount`），參數都可省略；
  `complete` 可一併接收 `attendees`；`GET .../attendees` 的回應改為 `{ attendees, hiddenAttendeeCount }`
- 第 13 節：所有資料接上後端時都只放在記憶體；管理員的資料備份只顯示說明

### v1.18.0（2026-12-01）心得回覆（後端步驟 5）

- 第 4 節新增 `GET /progress/:username/feedback`（一位學員所有課程的回覆與已讀時間）、`GET /feedback`（看得到的所有學員的回覆）
- 回覆：最多 1000 字；負責這間教會的牧者（沒有所屬教會的牧者不限）可回覆；回應附 `authorName`；`feedback/seen` 的回應
- 第 13 節：心得回覆與已讀狀態已改接，接上後端時只放在記憶體

### v1.17.0（2026-12-01）課程、講師與聽課紀錄（後端步驟 4）

- 第 4 節新增 `GET /progress`（看得到的所有學員的進度，一次查出）；`GET /progress/:username` 與它都接受 `includeSessions=true`
- `PATCH` 聽課紀錄：協助修改的教師須看得到這位學員
- 第 5 節：沒有所屬教會的牧者可管理任何教會的講師；只能連結教師或牧者帳號；`PUT` 的 `linkedUsername` 空字串取消連結；
  `DELETE` 是停用
- 第 3 節：前端仍用內建的課程清單（與種子資料相同）
- 第 13 節：聽課紀錄與講師已改接，接上後端時只放在記憶體

### v1.16.2（2026-11-30）名冊的教會篩選與瀏覽器儲存

- `GET /users`、`GET /assignments` 新增選填的 `church`
- 第 13 節：接上後端時，帳號、配對、邀請碼只放在記憶體，不寫入 localStorage

### v1.16.1（2026-11-30）登出與同時修改

- `POST /auth/logout`：說明前端的送出方式（`keepalive`、Access Token 過期時先換發），以及換發不會讓已撤銷的登入恢復
- 後端處理同時修改：帳號只寫回改過的欄位（登入不會蓋回同時完成的停用）、同時設定同一位學員的配對或綁定同一對家長與孩子時都成功

### v1.16.0（2026-11-30）性別、關懷配對與家長綁定（後端步驟 3）

- 第 6 節新增 `GET /users`（看得到的帳號，不含信箱）與 `GET /assignments`（看得到的學員的配對）
- `PUT /assignments/:studentUsername`：同教會的牧者可指派看得到學員的教師；`DELETE` 寫明誰可以移除
- `PUT /users/:username/gender` 補上回應 `{ username, gender, mentorMismatch }`
- 新增 `POST /auth/invite-codes/preview`：註冊前查看邀請碼的角色、教會，家長邀請碼附該教會的學員；
  `POST /auth/register` 加入 `childUsernames`，家長註冊時一併綁定孩子
- `GET /assignments/teacher/:teacherUsername/students` 含聽課進度，延到步驟 4

### v1.15.0（2026-11-26）管理員 API 的回應

- `GET /admin/users` 補上回應（分頁、只列啟用中的帳號、`pageSize` 最多 500）；`POST` 回傳建立的帳號；
  `PUT` 回傳 `{ user, cleanup }`，說明性別只限學員與教師；`DELETE` 補上不能刪除自己、找不到的帳號
- 作廢邀請碼的錯誤碼改為 `INVITE_CODE_ALREADY_USED`、`INVITE_CODE_NOT_FOUND`（原本的 `ALREADY_USED`、`NOT_FOUND`
  不在第 12 節，前端沒有翻譯），並加入第 12 節；`expiryDays` 為 1–30 天

### v1.14.3（2026-11-26）前端已改接登入

- 第 13 節〈前端串接步驟〉：Token 換發與登入、註冊、登出、修改密碼、個人資料已改接後端，列出對應的 store 函式

### v1.14.2（2026-11-26）錯誤碼一覽補齊

- 第 12 節補上端點說明裡已有、後端也已使用的 `CHURCH_REQUIRED`、`INVALID_INVITE_CODE`
- 開頭的後端改為實際的 `SSLecture_backend`

### v1.14.1（2026-11-20）對照表更新

- 第 13 節對照表改列畫面實際使用、會先檢查規則的預約動作（`proposeSession()`、`confirmSession()`、`finishSession()`、
  `recordAttendance()`），並說明部分函式已移到 `src/stores/parts/`
- 「心得回覆」的上限（1000 字）前端已在資料層檢查
- 〈Token 管理〉改正：前端以 `src/utils/api.ts`（不是 axios）帶入 Token；Refresh Token 的有效期依是否「記住我」

### v1.14.0（2026-11-19）講師不重複

- `POST` / `PUT /lecturers` 新增 Validation 規則：名稱去掉前後空白後必填；同教會不可有同名同稱謂的講師（`409 LECTURER_EXISTS`）；
  一個帳號只能連結一筆講師資料（`409 LECTURER_ACCOUNT_LINKED`）

### v1.13.0（2026-11-19）專題主題改名

- `PUT /themes/:themeId` 改名時，須一併把該教會學員已登記的講座改到新名稱（原本寫「不會改動已登記的內容」，
  結果改名後學員的紀錄在各畫面都消失）；名稱必填、最多 50 字元
- `DELETE /themes/:themeId` 說明已登記的講座保留但不再顯示

### v1.12.0（2026-11-18）預約的時間規則

- 第 10 節新增〈時間規則〉：預約與確認的時間須晚於現在（不支援事後補登）；完成場次與記錄出席須在已確認、已開始之後
- 新增錯誤碼 `409 BOOKING_NOT_STARTED`、`409 BOOKING_NOT_PENDING`
- 修正第 10 節的範例：預約時間改為不帶時區的牆上時間（原本寫 `+08:00`，與〈時間格式〉矛盾）、系統時間戳記改為 UTC、
  講師稱謂改為代碼（`pastor`）、課程與講師的識別碼改為實際格式
- 其他章節的範例同樣修正：聽課紀錄、心得回覆、講師的 `id` 改為 UUID（原本是前端 mock 的 `session_…`、`fb_01`、`l1`），
  一筆舊格式的 `createdAt`（`2026/6/15 10:30:00`）改為 UTC

### v1.11.0（2026-11-18）已發生事件的日期

- `PATCH /progress/:username/:courseId/sessions/:sessionId` 寫明修改後須符合與新增相同的規則
- `PATCH /shining/:username` 新增規則：生日介於 1900-01-01 與今天之間、專題課日期不可晚於今天
- 前端在 `src/utils/recordRules.ts` 以同一套規則檢查（原本完全沒有檢查：沒有講師、沒有時間或未來的時間都能存）

### v1.10.0（2026-11-18）欄位長度上限

- 新增[欄位長度上限](#欄位長度上限)：所有文字欄位的上限一覽，前端、API 與資料庫一致；超過時回 `400 VALIDATION_ERROR`
- 密碼規則加上 64 字元上限（bcrypt 只取前 72 個位元組）
- 統一講師名稱為 50 字（原本各處寫 50、80、100 不一）

### v1.9.0（2026-11-17）管理員重設密碼

- `PUT /admin/users/:username` 設定密碼時不可使用固定的預設密碼；說明前端改為每次產生隨機臨時密碼（原本一律重設為 `123456`）

### v1.8.1（2026-11-14）整理文件

- 各版本的異動摘要從文件開頭移到這裡；移除標示新增項目的 ⭐ / NEW 記號（各版本新增了什麼以這裡為準）
- 第 13 節〈前端串接步驟〉改寫為目前的實作：前端已有 `src/utils/api.ts`（`fetch`），不需另裝 axios
- 文件開頭加上相關文件連結；新增 [`docs/README.md`](./README.md) 文件導覽

### v1.8.0（2026-11-11）帳號安全、登入期限、補齊端點

- 新增 `PATCH /auth/me`：使用者修改自己的暱稱、姓名、頭像（只接受 `https://`）、信箱
- 新增專題主題 `GET` / `POST` / `PUT` / `DELETE /themes`（前端早已可管理，原本只有「建議新增」）
- `GET /auth/me` 補齊 `email`、`mustChangePassword`、`loginMethod`、`realName`、`childUsernames`、`lastLoginAt`
- 新增[密碼規則](#密碼規則)與 `400 WEAK_PASSWORD`；登入時帳號不存在與密碼錯誤一律回 `INVALID_CREDENTIALS`
- 新增[嘗試次數限制](#嘗試次數限制)與 `429 TOO_MANY_REQUESTS`（含 `Retry-After`）
- 新增[記住我與閒置登出](#記住我與閒置登出)（`rememberMe`）與[帳號變更時結束既有的登入](#帳號變更時結束既有的登入)
- 新增[跨網域（CORS）](#跨網域cors)：前端與 API 不同網域時的設定
- 社群帳號不可設定或重設密碼（`POST /auth/reset-password`、`PUT /admin/users/:username`）
- 刪除（停用）帳號後名稱不可重新使用；邀請碼隨機部分改為 8 碼（[格式](#post-admininvite-codes)）
- 講師稱謂改為代碼（`pastor`、`preacher`…），由前端依語言翻譯
- 第 11 節補上預約、出席、邀請碼、心得回覆、閃耀計畫、主題的資料模型；第 13 節對照表補齊，
  並說明如何以前端匯出的備份檔搬移既有資料

### v1.7.0（2026-11-02）帳號與信箱

- 帳號規則：小寫、3–30 字元、只用英數字與 `. _ -`，比對不分大小寫（前端 `src/utils/account.ts`）
- 信箱選填、不可重複，可用來登入：`POST /auth/login` 的 `identifier` 可填帳號或信箱
- 管理員建立帳號或重設密碼後 `mustChangePassword = true`，使用者須先改密碼才能使用其他 API
- 新增心得回覆：`GET` / `POST /progress/:username/:courseId/feedback`
- 規劃中（需後端）：信箱驗證、寄信重設密碼、社群帳號只在雙方信箱都已驗證時自動合併，見[帳號與信箱](#帳號與信箱規劃)

### v1.6.0（2026-10-30）

- 新增[可見範圍規則](#可見範圍規則誰看得到誰)：教師與學員依性別分開管理，牧者以上看整體，以教會為單位；講師在自己授課的預約中看得到全部學員
- `User` 新增 `gender`；新增 `PUT /users/:username/gender`
- 家長綁定改為獨立的 `/parents/:parentUsername/children`，`/assignments` 不再有 `parent`
- `DELETE /admin/users/:username` 與更改角色時，會清理仍指向該帳號的指派、講師連結與預約
- 預約新增 `GET /bookings/sessions?lecturerUsername=`（我的授課）；講師可更新出席狀態

---

*本文件由前端團隊依前端實作整理維護。前端或後端調整欄位、規則時，請同步更新本文件（版本號、〈版本紀錄〉），並通知前後端雙方確認後再上線。*
