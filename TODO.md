# TODO：後端串接待辦清單

> **建立時間**：2026-08-12
> **最後更新**：2026-12-07（對照後端程式與測試逐項更新；後端已有容器映像，見〈部署（試辦）〉）
> **目的**：追蹤前端 Mock 實作中，待後端 Spring Boot 就緒後需實作或替換的所有項目
> **參考文件**（從哪裡讀起見 [`docs/README.md`](./docs/README.md) 文件導覽）：
> - [`docs/backend_api_spec.md`](./docs/backend_api_spec.md)（v1.24.0：API、可見範圍規則、嘗試次數限制、登入期限、CORS、錯誤碼、第 13 節 Store → API 對照）
> - [`docs/backend_phase1_plan.md`](./docs/backend_phase1_plan.md)（v1.5.0：後端第一階段的工作順序與目前進度、第二階段的項目）
> - [`docs/database_schema.md`](./docs/database_schema.md)（v1.18.3：MySQL 8.4 建表 SQL、種子資料、5.10–5.17 設計決策、第 9 節資料搬移）
> - [`docs/oauth2_social_login_spec.md`](./docs/oauth2_social_login_spec.md)（v1.1.3：社群登入流程、8.5 社群帳號規則）

---

## 狀態說明

| 符號 | 意義 |
|------|------|
| `[ ]` | 待辦 |
| `[/]` | 進行中 |
| `[x]` | 已完成 |

---

## 部署（試辦）

- [x] 後端的容器映像（`SSLecture_backend` 的 `Dockerfile`）與一台主機連同 MySQL 執行的範例（`compose.prod.yaml`）；
  每個環境變數的說明在 `.env.example`。CI 每次推送都建置映像、以正式環境的設定啟動，確認健康檢查通過、沒有示範帳號
- [x] 正式環境不需要 Redis 與 Google / LINE 的設定也能啟動（那些只給之後的社群登入）
- [x] 接上後端的前端不帶入示範帳號與它們的密碼（`src/mocks/demoAccounts.ts`；CI 以 `scripts/check-backend-build.mjs` 檢查）
- [ ] 決定部署位置與網域；設定 `JWT_SECRET`、資料庫、`FRONTEND_URL`、`CORS_ALLOWED_ORIGINS`
- [ ] 前端以 `VITE_API_BASE_URL`（後端的網址）、`VITE_DEMO_MODE=false` 重新建置並部署
- [ ] 建立第一個管理員（`docs/database_schema.md` 7.2），或匯入示範站的備份（下方〈既有資料搬遷〉）
- [x] 每日備份的工具：`compose.prod.yaml` 的 `backup` 服務每天備份到 `./backups`、保留 14 天，附還原程式；
  CI 每次實際備份、刪掉資料再還原（後端 README〈備份與還原〉）
- [ ] 部署後：把 `./backups` 定期複製到主機以外的地方；每隔幾個月演練一次還原（使用雲端的資料庫服務時改用它內建的備份）

## 社群登入的設定（之後再做，後端工程師負責）

- [ ] 在 Google Cloud Console 建立 OAuth 2.0 Client ID
  - 加入 Redirect URI：`https://api.sslecture.example.com/login/oauth2/code/google`
  - 加入 Redirect URI（dev）：`http://localhost:8080/login/oauth2/code/google`
- [ ] 在 LINE Developers Console 建立 LINE Login Channel
  - 加入 Callback URL：`https://api.sslecture.example.com/login/oauth2/code/line`
  - 加入 Callback URL（dev）：`http://localhost:8080/login/oauth2/code/line`
  - 申請 Email Address Permission
- [ ] 設定後端環境變數：`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`LINE_CHANNEL_ID`、`LINE_CHANNEL_SECRET`、
  `REDIS_HOST`（儲存短效 code；同時設 `REDIS_HEALTH_ENABLED=true`）
- [ ] 前端換掉 `exchangeOAuthCode`、`completeProfile` 的模擬後，以 `VITE_SOCIAL_LOGIN=true` 重新建置
  （目前預設關閉：不顯示 Google / LINE 按鈕，`/login/callback` 回到登入頁）
- [x] 登入後回到前端的網址：後端 `application.yml` 的 `app.frontend.url`（`FRONTEND_URL`）加上 `callback-path: /login/callback`
  （HTML5 History 模式）

---

## ⚠️ 上線前必須由後端處理（安全性）

示範站的資料與權限檢查都只在瀏覽器裡，任何人都能改 localStorage 繞過；接上後端時一律以後端為準。
2026-12-07 對照 `SSLecture_backend` 的程式與測試逐項確認（括號內為負責的程式或測試）：

- [x] **密碼**：後端以 bcrypt 雜湊（正式成本 12）；接上後端時前端不再保存任何密碼
- [x] **可見範圍規則**在後端每個學員相關 API 套用（集中在 `care/Visibility.java`；`CareApiTests`、`BookingApiTests`，
  以及前端 `e2e-backend/care.backend.ts`）：
  - [x] 教師只看同教會、同性別學員；任一方未設定性別時看不到
  - [x] 牧者看同教會全部；admin / SS 中央看全部；家長只看綁定的孩子；學員只看自己
  - [x] 講師例外：連結帳號的講師在**自己授課的預約**中看得到全部學員
  - [x] 教師管理的預約中看不到的學員只回傳 `hiddenAttendeeCount`，不回姓名
- [x] **寫入檢查**：指派輔導教師須通過 `canMentor`（否則 `403 STUDENT_NOT_VISIBLE`）；講師只能記錄出席，
  且需時間已確認（`409 BOOKING_NOT_CONFIRMED`）；只有同教會牧者或 admin 能設定性別、綁定家長（`CareService`、`BookingService`）
- [x] **邀請碼**在後端驗證與作廢（後端 `/admin/invite-codes`、註冊時驗證；前端接上後端時不再用 `validateInviteCode` / `consumeInviteCode`）；
  以密碼學安全的亂數產生 8 碼（格式見 API 規格 `POST /admin/invite-codes`，前端 `randomCode()`）
- [x] **示範帳號**：接上後端的前端建置時就不帶入示範帳號（密碼 123456）與快速測試帳號（`src/mocks/demoAccounts.ts`，
  CI 的 `scripts/check-backend-build.mjs`）；後端的示範帳號只在 dev、test 的 Liquibase context，正式環境沒有
- [x] **嘗試次數限制**：登入、邀請碼（含家長填寫的孩子帳號）、修改密碼、沒有邀請碼的註冊（同一 IP 每小時 20 次），
  依帳號與來源 IP 各算一份，超過回 `429` 並帶
  `Retry-After`（`auth/attempt/AttemptLimiter`，資料庫 2.22 `auth_attempts`；`AuthApiTests`）。放在反向代理後面時
  以 `X-Forwarded-For` 取得使用者的 IP（後端 `FORWARD_HEADERS_STRATEGY`）
  - [ ] 忘記密碼、重設密碼、`POST /auth/exchange`：這些 API 隨寄信與社群登入一起實作時加上
- [x] **不洩漏帳號是否存在**：登入時帳號不存在與密碼錯誤一律 `401 INVALID_CREDENTIALS`，且同樣計數
  （`wrongPasswordAndUnknownAccountLookTheSame`）；家長填錯孩子帳號一律 `400 CHILD_NOT_FOUND`
  - [ ] 忘記密碼一律回相同訊息：隨寄信重設密碼實作
- [x] **帳號變更時結束既有的登入**：停用、改角色、重設或修改密碼時遞增 `users.token_version`，每次請求以資料庫為準
  檢查狀態與角色（`roleChangeInvalidatesExistingTokens`、`disabledAccountIsRejectedImmediately`、`adminResetForcesPasswordChangeAndEndsSessions`）
- [x] **登入期限**：未勾「記住我」閒置 2 小時、勾選 30 天，換發時順延（`idleSessionExpires`、`rememberMeKeepsSessionForThirtyDays`）；
  社群登入一律不記住：隨社群登入實作
- [x] **密碼規則**：至少 6 字元並符合「8 字元以上、大小寫、數字、符號」任兩項，否則 `400 WEAK_PASSWORD`（`rejectsWeakPassword`）
- [x] **社群帳號不可設定或重設密碼**（`POST /auth/reset-password`、`PUT /admin/users/:username`；`aGoogleOrLineAccountGetsNoPassword`）
- [x] **已停用帳號的名稱不可重新使用**（`409 USERNAME_TAKEN`；`deletingKeepsTheNameAndEndsTheSignIns`）：歷史資料掛在該名稱下
- [x] **已發生事件的日期**：聽課時間不可晚於現在 1 小時以上、生日與專題課日期不可晚於今天（`ProgressService`、`ShiningService`；
  前端的對應在 `src/utils/recordRules.ts`）
- [x] **講師不重複**：同教會不可有同名同稱謂的講師、一個帳號只連結一筆講師資料（`409 LECTURER_EXISTS` /
  `LECTURER_ACCOUNT_LINKED`，資料庫 `uq_lecturers_*` 唯一索引）
- [x] **專題主題改名時同步學員的紀錄**：`PUT /themes/:themeId` 在同一個交易中更新該教會學員的
  `shining_lectures.theme_name`（`ShiningService.renameTheme`、`ShiningApiTests`）
- [x] **預約的時間規則**：預約與確認的時間須晚於現在；完成場次與記錄出席須在已確認、已開始之後
  （`BookingApiTests`；前端的對應在 `src/utils/bookingRules.ts`）
- [x] **文字欄位長度上限**：各服務以 `AccountRules.checkLength` 依 API 規格〈欄位長度上限〉檢查，超過回 `400 VALIDATION_ERROR`；
  資料庫欄位大小已與之相同（資料庫文件 5.16）。前端的清單在 `src/utils/limits.ts`
- [x] **頭像網址只接受 `https://`**（`PATCH /auth/me`、資料庫 CHECK；`rejectsInsecureAvatarWithoutSavingAnything`）

---

## 資料庫（後端工程師負責）

還沒有正式的資料庫，所以不需要逐項 `ALTER TABLE`：第一版直接以 `docs/database_schema.md` 第 6 節的 SQL 建立。
工作順序見 [`docs/backend_phase1_plan.md`](./docs/backend_phase1_plan.md)。

- [ ] 決定部署位置後建立正式的 MySQL 8.4 資料庫與帳號（或使用 `compose.prod.yaml` 的 MySQL）（字元集與定序由後端 Liquibase 的第一個 changeset 設定；
  連線時區 UTC 等已在後端的 `application.yml`；保留嚴格模式，見資料庫第 6 節的設定表）
- [x] 後端的 Liquibase changelog 改為 MySQL 8.4：與第 6 節、7.1 相同，7.3 的示範帳號只在 dev、test 執行（`SSLecture_backend`，已合併）
- [ ] 正式環境上線：匯入前端備份（下方〈既有資料搬遷〉），或不匯入時以 7.2 建立第一個管理員
- [x] 後端的整合測試在真正的 MySQL 8.4 上執行（Testcontainers 或 CI 的 MySQL 服務，`SSLecture_backend` 的 `.github/workflows/ci.yml`）
- [x] 後端把資料庫規則被違反的錯誤（`DataIntegrityViolationException`）依限制名稱轉成 API 規格的錯誤碼（如 `409 EMAIL_TAKEN`），
  其餘回 `400 VALIDATION_ERROR`（`common/api/GlobalExceptionHandler`、`DataIntegrityErrorTests`）
- [x] 應用端的檢查（資料庫做不到的）：`lecturers.linked_user_id` 只連結 `teacher` / `pastor`（`LecturerService`）；
  「不晚於今天」的日期（5.17）；`prep_scriptures` 每段最多 100 字（`BookingService`）
- [ ] 決定部署位置後，設定每日備份並演練還原（見上方〈部署（試辦）〉）
- [x] `docs/database_schema.md` 改為 MySQL 8.4（v1.14.0）；第 6、7 節的 SQL 由 CI 以 MySQL 8.4 自動建表並測試各項限制
  （`scripts/check-schema.py`），後端的 Liquibase changelog 由 `scripts/gen-backend-changelog.py` 產生，CI 比對兩邊一致

---

## 前端 Store / Mock 替換（前端工程師負責）

### src/stores/courses.ts & src/mocks/courses.ts

- [x] 接上後端時以 `GET /courses` 取得課程清單（`coursesStore.loadCourses()`）；`src/mocks/courses.ts` 保留給示範模式，
  也是伺服器的課程沒有說明或卡片顏色時沿用的樣式

### src/stores/auth.ts — exchangeOAuthCode 函式

- [ ] 移除「=== 開發期 mock ===」區塊（約 10 行）
- [ ] 取消註解真實 fetch 呼叫區塊（已預先寫好，被 TODO 包圍）
- [ ] 確認 safeSet('superstart_access_token', ...) 正確儲存 JWT
- [ ] 確認 safeSet('superstart_refresh_token', ...) 正確儲存 Refresh Token
- [ ] 確認 currentUser.value 欄位對應正確（id, username, role, churchId, avatarUrl）

### completeProfile 函式

- [ ] 移除「=== 開發期 mock ===」區塊（約 15 行）
- [ ] 取消註解真實 fetch 呼叫（PUT /auth/complete-profile）
- [ ] 測試教會選擇正確寫入後端 DB
- [ ] 測試邀請碼升級角色後，重新取得 JWT（角色已更新）

- [ ] 完成後由後端建立正式帳號（`password_hash` 為 NULL）；前端 mock 目前以 `saveSocialAccount()` 寫入 `usersDb` 模擬，
  串接後移除該函式與啟動時補建紀錄的區塊
- [ ] 同一個 Google / LINE 帳號再次登入要回到同一位使用者（mock 每次都產生新的 `oauth_*` 帳號）

### 本期新增功能的 API 串接（前端工程師負責）

各 store 函式對應的 API 見 `docs/backend_api_spec.md` 第 13 節。

- [x] 使用者與性別：`authStore.setGender()` → `PUT /users/:username/gender`；`/auth/me`、`/admin/users` 回傳 `gender`、`loginMethod`
- [x] 家長綁定：`bindChild()` / `unbindChild()` / `parentsOf()` / `childrenOf()` → `/parents/:parentUsername/children`、`/students/:studentUsername/parents`
- [x] 關懷指派：`/assignments` 已不含 `parent`；處理 `403 STUDENT_NOT_VISIBLE`
- [x] 聽課紀錄與講師（步驟 4）：接上後端時學員頁面以 `GET /progress/:me?includeSessions=true`、教師與牧者頁面以
  `GET /progress?includeSessions=true` 載入，登記與修改聽課、新增修改刪除講師改呼叫 API（`src/stores/parts/progressBackend.ts`）；
  兩者只放在記憶體，不寫入瀏覽器
- [x] 課程清單：接上後端時以 `GET /courses` 取得（學員、教師、牧者、家長頁面載入時），新增課程不必重新建置前端
- [x] 刪除帳號 / 變更角色：接上後端時 `AdminUserTable` 呼叫 `DELETE` / `PUT /admin/users/:username`，以回應的 `cleanup` 筆數顯示提示
- [ ] 全部改接後端後，移除前端的 `useAccountCleanup()`、`cancelOpenSessionsOf()`、`releaseCaretaker()`、`unlinkLecturerAccount()`、
  `releaseStudent()`（示範模式還在用）
- [x] 預約（第二階段）：接上後端時各頁面以 `GET /bookings/sessions?includeAttendees=true` 載入看得到的場次與學員
  （伺服器依角色過濾：我的授課、教會預約總覽、家長看孩子的預約都由此而來），建立、確認、取消、完成、講師記錄出席、
  學員心得改呼叫 API（`src/stores/parts/bookingsBackend.ts`）；只放在記憶體
- [x] 教師的預約面板：加上回應的 `hiddenAttendeeCount`（看不到的學員只顯示人數）
- [x] 心得回覆：`coursesStore.getFeedback()` / `addFeedback()` 改用 `GET` / `POST /progress/:username/:courseId/feedback`
      （新表 `course_feedback`，見 `docs/database_schema.md` 2.20）
- [x] 新回覆提醒：`coursesWithUnreadFeedback()` / `markFeedbackSeen()` 改用 `GET /progress/:username/feedback/unread`、
      `POST /progress/:username/:courseId/feedback/seen`（新表 `course_feedback_reads`，見 2.21）
- [x] 個人資料：接上後端時 `authStore.saveProfile()` 呼叫 `PATCH /auth/me`
- [x] 閃耀計畫與專題主題（第二階段）：接上後端時學員頁面 `GET /shining/:me`、其他頁面 `GET /shining`；填寫與主題的新增、
  改名、刪除改呼叫 `PATCH /shining/:u`、`/themes`（`src/stores/parts/shiningBackend.ts`）；只放在記憶體
- [x] 年度教學統計、頁面存取限制（第二階段）：`loadTeachingStats()` / `saveTeachingStatsOnServer()`、
  `loadRestrictions()` / `toggleRestrictionOnServer()`；登入者的限制隨 `GET /auth/me` 的 `restrictedPages` 帶回
- [ ] 牧者總覽的教會概況：目前由已載入的名冊與進度計算；若之後要減少載入的資料，改用 `GET /admin/church-summary`
- [x] 管理操作紀錄：改角色、重設密碼、停用帳號、邀請碼、頁面限制、家長綁定（`GET /admin/audit-log`、`AdminAuditLog.vue`；資料庫 2.23）
- [x] 管理員：接上後端時帳號列表、建立、重設密碼、性別、刪除與邀請碼都呼叫 `/admin/users`、`/admin/invite-codes`
  （`src/stores/parts/adminBackend.ts`）；全部改接後可移除 `retiredUsernames`
- [x] 登入：接上後端時 `authStore.signIn()` 把「記住我」送成 `rememberMe`；`src/utils/session.ts` 的閒置計時與提醒保留，
  以後端的 `401` 為準，Token 換發失敗就回登入頁並說明原因（`src/stores/parts/authBackend.ts`、`src/utils/api.ts`）
- [x] 登入的帳號資料（`mustChangePassword`、`loginMethod`、`childUsernames` 等）以 `GET /auth/me` 為準，開啟網站時重新讀取
- [x] 註冊、登出、修改密碼改呼叫 `POST /auth/register`、`/auth/logout`、`/auth/reset-password`
- [x] 家長註冊時綁定孩子：家長自己填寫孩子的帳號（不列出教會的學員），註冊時送出 `childUsernames`，
  伺服器確認每一位都是邀請碼教會的學員（`400 CHILD_NOT_FOUND`，計入嘗試次數限制）；綁定立即生效，
  最近 14 天新綁定的家長顯示在輔導教師與牧者的頁面上（`GET /parent-bindings/recent`、`RecentParentBindings.vue`）
- [x] 關懷配對、家長綁定、性別：接上後端時教師、牧者、家長頁面以 `GET /users`、`GET /assignments` 載入看得到的帳號與配對，
  指派與綁定改呼叫 `/assignments`、`/parents/:p/children/:s`、`PUT /users/:u/gender`（`src/stores/parts/careBackend.ts`）
- [x] 錯誤訊息：`src/utils/api.ts` 依 `error.code` 顯示目前語系的訊息（`api.codes.*`，`VALIDATION_ERROR` 沿用後端訊息）；
  `src/i18n/__tests__/apiCodes.spec.ts` 確保 API 規格第 12 節的每個錯誤碼都有中英文訊息

### 帳號與信箱

前端已完成（`src/utils/account.ts`、`authStore.findUsername()` / `createAccount()`、`ChangePasswordView.vue`）：
帳號規則、選填信箱、帳號或信箱登入、管理員設定的密碼須先更換。後端：

- [x] `users` 有 `email`（小寫唯一索引）、`email_verified`、`must_change_password`；`username` 有格式 CHECK
      （`docs/database_schema.md` 2.1 / 第 6 節；示範站的帳號由匯入工具轉成小寫並先列出撞名）
- [x] `POST /auth/login` 接受 `identifier`（帳號或信箱）；`mustChangePassword` 時其他 API 回傳 `403 PASSWORD_CHANGE_REQUIRED`
- [x] 註冊與管理員建立帳號：套用帳號規則，`409 USERNAME_TAKEN` / `409 EMAIL_TAKEN`
- [ ] 信箱驗證：`POST /auth/email/verify-request`、`POST /auth/email/verify`（更換信箱時重設為未驗證）
- [ ] 寄信重設密碼：`POST /auth/password/forgot`、`POST /auth/password/reset`；之後把「忘記密碼」對話框改為輸入帳號或信箱寄送連結，
      （前端的管理員重設密碼已改為每次產生隨機臨時密碼，不再使用固定的 123456）
- [ ] **社群帳號只在雙方信箱都已驗證時自動合併**（`docs/oauth2_social_login_spec.md` 3.3、7.1），防止帳號預先劫持
- [x] 嘗試次數限制：見上方〈上線前必須由後端處理〉；前端依 `Retry-After` 顯示「請 N 分鐘後再試」（`src/utils/api.ts`）

### 既有資料搬遷

- [ ] 決定是否要把示範站的資料搬進後端。若要：請管理員在前端「資料備份」匯出備份檔（JSON），
  以 `scripts/backup-to-sql.py` 轉成 SQL 後匯入（`docs/database_schema.md` 第 9 節）
  - [x] 匯入工具：密碼以 bcrypt 雜湊並要求第一次登入時更換；前端 ID 換成 UUID；牆上時間以台灣時間換成 UTC；
    中文講師稱謂換成代碼；非 https 頭像不匯入；先列出不符合資料庫規則的資料；整個匯入是一個交易（CI 以範例備份測試）
  - [x] 範例備份由單元測試以前端程式產生並比對；前端資料結構改變時測試失敗，提醒更新工具（`npm run fixtures:backup`）
  - [ ] 試辦前以實際的備份檔試轉一次，處理工具列出的問題
  - [ ] 匯入後比對工具列出的各表筆數；刪除備份檔與 SQL 檔（含密碼與學員心得）
- [x] 接上後端時，管理員頁面的「資料備份」只說明資料由後端的資料庫備份，不再匯出、還原（`AdminDataBackup.vue`、`src/utils/backup.ts`）

### loginWithThirdParty（已完成）

- [x] 確認沒有任何地方仍在呼叫 loginWithThirdParty
- [x] 移除整個 loginWithThirdParty 函式（已標記 @deprecated）
- [x] 從 return 物件中移除 loginWithThirdParty export

### 統一 API Fetch Wrapper（已完成）

- [x] 建立 `src/utils/api.ts`：集中 HTTP 請求、JWT header 注入、401 refresh 骨架
  - `apiGet / apiPost / apiPut / apiPatch / apiDelete` 已備妥
  - `refreshToken()`：接上後端時以 `POST /auth/refresh` 換發，失敗時通知 App 登出
  - `ApiError` 型別已定義，供 store 使用

---

## 前端 API 整合驗證

- [ ] POST /auth/exchange：短效 code 換 JWT 正常（60 秒過期測試）
- [ ] PUT /auth/complete-profile：補充教會 + username 正常寫入
- [x] GET /auth/me：取得登入使用者資料正確（含 role, church；`e2e-backend/auth.backend.ts`）
- [x] POST /auth/refresh：Refresh Token 換新 Access Token 正常（`refreshIssuesNewAccessTokenAndKeepsRefreshToken`；前端遇到 401 換發一次再重試：`src/utils/__tests__/api.spec.ts`）
- [ ] GET /auth/social-accounts：已綁定的社群帳號列表顯示正確
- [ ] DELETE /auth/social-accounts/{provider}：解除綁定正常

---

## 整合測試情境

- [ ] 全新使用者 Google 登入：
  點擊登入 → 同意 → 後端建立帳號 needsOnboarding=true → 前端顯示 onboarding → 選教會 → 導向 Dashboard
- [ ] 全新使用者 LINE 登入（含 email 取不到的情境）
- [ ] 重複 Google 登入（第二次）：直接導向 Dashboard，不顯示 onboarding
- [ ] Google + LINE 同一帳號自動合併（相同 email）
- [ ] 社群登入 + 邀請碼升級角色：onboarding 輸入邀請碼 → 角色變為 teacher
- [ ] 密碼帳號登入：確認不受 OAuth 改動影響
- [x] JWT 過期自動 refresh：Access Token 過期後，自動呼叫 /auth/refresh（`src/utils/api.ts`、`src/utils/__tests__/api.spec.ts`）
- [ ] 停用帳號：is_active=false 的帳號，OAuth 登入後後端回傳 403
- [x] 社群帳號以密碼登入：回傳 `401 USE_SOCIAL_LOGIN`（`socialOnlyAccountMustUseSocialLogin`）
- [x] 男女分開：男教師查名冊、預約邀請名單都看不到女學員；未設定性別的教師看不到任何學員；牧者看得到全部
  （`CareApiTests`、`BookingApiTests`、`e2e-backend/care.backend.ts`）
- [x] 指派異性學員給教師：`403 STUDENT_NOT_VISIBLE`（`CareApiTests`）
- [x] 講師（教師或牧者連結）：在自己授課的預約看得到男女學員並可記錄出席；時間未確認時 `409 BOOKING_NOT_CONFIRMED`
  （`BookingApiTests`、`e2e-backend/bookings.backend.ts`）
- [x] 刪除教師：其指派解除、講師連結解除、未進行的預約取消並附原因；已完成的預約與統計保留
  （`admin/AccountCleanup`、`changingTheRoleCleansUpByTheOldRole`、`deletingKeepsTheNameAndEndsTheSignIns`）
- [x] 教師與牧者互換角色：講師連結保留（`admin/AccountCleanup` 只在不再是教師或牧者時解除；尚無專門的測試）
- [x] 家長只看得到綁定的孩子；解除綁定後立即看不到（`CareApiTests`）
- [x] 未勾「記住我」：閒置超過 2 小時後換發失敗、回到登入頁；勾選後隔天仍保持登入（`idleSessionExpires`、`rememberMeKeepsSessionForThirtyDays`）
- [x] 改角色或停用帳號：該使用者已開著的頁面下一次請求即失效（`401` / `403 ACCOUNT_DISABLED`；`roleChangeInvalidatesExistingTokens`、
  `disabledAccountIsRejectedImmediately`，前端 `e2e-backend/auth.backend.ts`）
- [x] 連續輸錯密碼：第 6 次回 `429`，前端顯示「請 N 分鐘後再試」；不存在的帳號同樣計數、同樣回應（`locksAccountAfterFiveFailures`、
  `wrongPasswordAndUnknownAccountLookTheSame`）
- [x] 刪除帳號後以同名註冊：`409 USERNAME_TAKEN`（`deletingKeepsTheNameAndEndsTheSignIns`）
- [x] 管理員替社群帳號設定密碼：`400 VALIDATION_ERROR`（`aGoogleOrLineAccountGetsNoPassword`）
- [x] 個人資料填 `http://` 頭像：`400 VALIDATION_ERROR`（`rejectsInsecureAvatarWithoutSavingAnything`）
- [ ] 從正式的前端網址呼叫 API：CORS 預檢通過、前端讀得到 `Retry-After`（設定與預檢已由 `SecurityConfigTests` 測試；
  部署後以正式網址實際確認一次）

---

## 文件更新

- [x] docs/database_schema.md：v1.8.0（token_version、refresh_tokens 期限、auth_attempts、5.15、第 9 節資料搬移）
- [x] docs/backend_api_spec.md：v1.8.0（PATCH /auth/me、/themes、嘗試次數限制、登入期限、CORS、補齊資料模型與對照表）
- [x] docs/oauth2_social_login_spec.md：v1.1.0（前端現況、家長綁定、社群帳號規則）
- [x] README.md：功能、各角色、登入期限、環境變數、部署（CSP、CORS）、資料備份
- [x] 文件整理（v1.8.1 / v1.8.1 / v1.1.1）：新增 `docs/README.md` 文件導覽；異動摘要移到各文件文末〈版本紀錄〉；
  資料庫文件的存取建議改為 Spring Data JPA 與 Flyway；API 規格的前端串接步驟改寫為現況；
  README 加上線上示範、文件一覽，目錄結構依現況重寫；文件中的連結由 `src/__tests__/docs.spec.ts` 檢查
- [x] 資料庫改用 MySQL 8.4（資料庫 v1.14.0、社群登入 v1.1.2）；新增 `docs/backend_phase1_plan.md` 後端第一階段工作計畫
- [x] 種子資料分成正式資料、第一個管理員、示範帳號；新增備份匯入工具 `scripts/backup-to-sql.py`（資料庫 v1.15.0）

---

## 部署注意事項

後端的部署方式見〈部署（試辦）〉與 `SSLecture_backend` 的 README〈部署〉。前端：

- [ ] HTML5 路由下，伺服器需配置 fallback（所有非 API 路徑返回 index.html）
  - Nginx 範例：try_files $uri $uri/ /index.html;
- [ ] 確認生產環境 CORS 設定（application.yml 的 allowed-origins；需允許的標頭見 API 規格〈跨網域（CORS）〉）
- [ ] API 網址確定後設定 `VITE_API_BASE_URL` 並重新建置前端：前端的 CSP 只允許連線到這個網址
- [ ] 若改由自己的伺服器提供前端：加上 `Content-Security-Policy` 回應標頭（含 `frame-ancestors 'none'`，見 `src/utils/csp.ts`）
- [ ] 確認 HTTPS（LINE OAuth 要求 HTTPS）

---

*此文件由系統自動生成，請在後端串接過程中持續更新狀態。*
