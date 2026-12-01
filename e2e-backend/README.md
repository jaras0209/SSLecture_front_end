# 前端接上後端的端對端測試

以瀏覽器測試「接上後端」的前端（`VITE_DEMO_MODE=false`）：登入、註冊、登出、修改密碼、後端結束登入，
管理員的帳號與邀請碼，可見範圍（教師只看到同性別學員、牧者指派輔導教師、家長以邀請碼註冊並選擇孩子），聽課紀錄與講師（學員登記、教師看到）、心得回覆（新回覆提醒直到學員打開課程），聽課預約（教師安排、講師記錄出席、學員填寫心得）、閃耀計畫與專題主題、頁面存取限制與年度教學統計，以及管理員的資料備份只說明資料在伺服器上。檢查都透過 API，不直接查資料庫，所以可對任何版本的 `SSLecture_backend` 執行；
後端還沒有管理員 API 或 `GET /users` 時，對應的測試會略過並說明原因。

CI：`.github/workflows/backend-e2e.yml`（登入、管理員與關懷相關的檔案改動時，以及每週一次）。後端有與前端同名的分支時測那個分支
（前後端一起開發的功能），否則測 main；每週的排程一律測 main，手動執行時可指定後端的分支或 commit。

## 在本機執行

1. 啟動後端（見 [SSLecture_backend](https://github.com/jaras0209/SSLecture_backend) 的 README），
   並允許測試用的網址跨網域：

   ```bash
   CORS_ALLOWED_ORIGINS=http://localhost:4174 ./mvnw spring-boot:run
   ```

2. 執行測試（會以後端模式建置前端到 `dist-backend/`，再以 `vite preview` 提供）：

   ```bash
   npx playwright test -c playwright.backend.config.ts
   ```

後端不在 `http://localhost:8080` 時，以 `E2E_API_URL` 指定。測試會註冊名稱以 `e2e`、`reg.`、`pwd.` 等開頭的帳號，
請使用開發用的資料庫。
