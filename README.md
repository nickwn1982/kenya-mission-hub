# 2027 巴拿巴肯亞短宣：整合管理介面（PWA）

隊員不必安裝 App Store／APK，用手機瀏覽器開網址後「加入主畫面」就能使用。所有 Google 資料都用**登入者自己的 Token** 存取，權限跟 Google Drive 完全一致。

| 分頁 | 功能 |
|---|---|
| 首頁戰情 | 行前／現地模式（依日期自動切換，也可以手動）、出發倒數、彩排提醒、週一 Meet 快捷、1/16–1/23 行程、自然語言搜尋 |
| 劇本敬拜 | 1-1 教案、1-4 劇本（Google 文件／Word .docx／PDF）轉成行動版閱讀器（角色高亮含動作描述、A-/A+、不熄屏、強光／純黑主題）；07 詩歌：PDF／圖片譜面在 App 內顯示可縮放、文字和弦譜可調字級；《約拿與大魚》中／英／Kiswahili 三語旁白播放器（下載到裝置離線播放、切語言接續進度、0.75x／0.9x／1x） |
| 資料工具 | APP 使用教學（8 章）、一鍵同步離線包（同時下載約拿三語音檔）、緊急聯絡、Sema 三語卡、資料夾權限、主題設定 |
| 快拍單據 | 開後鏡頭拍照 → 壓縮到約 800KB → Gemini 辨識 → 自動命名上傳 5-2／5-3 → 寫入收支表；離線時進待同步佇列 |
| 分帳結算 | 公積金總覽、隊員繳費追蹤、新增收支、複製結算摘要到 LINE |

## 約拿三語音檔（2026-12-21 新增）
- 音檔本體不進 repo，放在 Drive「1-4_戲劇素材／約拿與大魚Jonah_and_the_Fish」：`約拿與大魚_中文.mp3`（7:00）、`約拿與大魚_English.mp3`（6:47）、`約拿與大魚_Kiswahili.mp3`（6:47），APP 版為 128kbps、三語音量一致化（約 -14 LUFS），每檔約 6.5MB。
- APP 在「劇本敬拜 → 劇本」最上方（及約拿劇本閱讀頁）提供播放器；隊員登入後下載到裝置 IndexedDB（`audio` store），離線可播；「資料工具 → 一鍵同步離線包」也會一併下載三語。
- 換新版音檔：用同名檔案取代 Drive 舊檔即可，APP 會提示有新版可重新下載。檔名分類邏輯在 `src/lib/jonahAudioMeta.js`，測試 `node scripts/jonah-audio.test.mjs`。
- APP 內教學在「資料工具 → APP 使用教學」（`src/components/AppGuide.jsx`），圖文 PDF 版另行提供給隊員。

## 本機開發

```bash
npm install
cp .env.example .env.local     # 填入設定；VITE_USE_MOCK=true 不需登入即可展示
npm run dev                    # http://localhost:5173
npm test                       # Worker + 劇本解析單元測試
npm run test:e2e               # build + Playwright（手機 390×844／桌面、離線佇列、離線重整）
npm run icons                  # 換 LOGO 時重新產生圖示：python3 scripts/make_icons.py <原圖>
```

## 架構與資安

- 前端：Vite + React + Tailwind + vite-plugin-pwa（Workbox 預先快取 App 殼層）+ idb（離線包／佇列）
- 權限：Google Identity Services Token Client，範圍是 `drive` + `spreadsheets`。Token 存在 localStorage，最長 1 小時（Google Token 效期）後自動失效；登出即清除。
- AI：`worker/` 的 Cloudflare Worker 託管 `GEMINI_API_KEY`。Worker 有 CORS 白名單，並用 `ALLOWED_EMAILS` 驗證 Google Token，只有隊員能呼叫。
- `.env*`、`worker/.dev.vars`、LOGO 原圖都在 `.gitignore` 裡。**`VITE_` 開頭的值會編進公開的 JS**，所以只放 Client ID、資料夾 ID 這類「沒有權限就打不開」的值，絕對不放金鑰。
- 外部文件內容一律轉成純文字區塊再渲染，不用 innerHTML，避免 XSS。

## 收支表欄位對應

- 《2027肯亞短宣隊_收支登記表》→ `收支明細` 第一個空白列（以 B 欄日期判斷），A 編號與 J 台幣金額為表內 ARRAYFORMULA 不寫入；寫入 日期、階段（行前籌備／肯亞現地）、預算項目、品項、支出、幣別、原幣金額、匯率、經手人、付款方式、收據類型、照片連結、☐☐、備註「App 快拍上傳」
- 《2027 肯亞公積金收支表》→ `收支明細` 第 7 列起第一個空白列：日期、支出、分類、摘要（外幣會附原幣與匯率）、支出 TWD、累計結餘公式、經手人、照片連結、「待核對」

## 正式部署（照順序做）

### 1. Google Cloud OAuth
1. 到 <https://console.cloud.google.com/projectcreate> 建立專案 `kenya-mission-hub`
2. 啟用 API：[Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)、[Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com)
3. [OAuth 同意畫面](https://console.cloud.google.com/auth/overview)：選「外部」，發布狀態維持「測試中」，在「目標對象 → 測試使用者」加入 6 位隊員的 Gmail（測試模式最多 100 人，不需要送審）
4. [憑證](https://console.cloud.google.com/apis/credentials) → 建立 OAuth 用戶端 ID → 網頁應用程式 → 已授權的 JavaScript 來源填：`https://nickwn1982.github.io`、`http://localhost:5173`、`http://localhost:4173`
5. 把 Client ID 填進 `.env.local` 的 `VITE_GOOGLE_CLIENT_ID`，再把 `VITE_USE_MOCK` 改成 `false`

> 測試模式下 Token 每小時會過期，重新點「登入」即可。Refresh Token 7 天到期的限制只影響伺服器端，這個 App 不受影響。

### 2. AI Proxy（Cloudflare Worker）
```bash
cd worker && npm install
npx wrangler login
npx wrangler secret put GEMINI_API_KEY      # https://aistudio.google.com/apikey
npx wrangler secret put ALLOWED_EMAILS      # 6 位隊員 Gmail，用逗號分隔
# 編輯 wrangler.toml：GOOGLE_CLIENT_ID 填同一個 Client ID；ALLOWED_ORIGINS 確認有前端網址
npx wrangler deploy                         # 取得 https://kenya-mission-ai-proxy.<帳號>.workers.dev
```
把 Worker 網址填進 `VITE_AI_PROXY_URL`。不設定也能用：搜尋會改用本機規則解析，單據改成手動填寫。

### 3. GitHub Pages（已停用，2026-12 起改用 Netlify）
> 正式網址為 https://kenya-vbs-2027.pages.dev（Cloudflare Pages 主站，2026-12-21 起）；https://kenya-vbs-2027.netlify.app 為備援站，已關閉自動部署。`.github/workflows/deploy.yml` 已刪除，以下僅留作紀錄。

```bash
gh auth login
gh repo create nickwn1982/kenya-mission-hub --public --source=. --push
bash scripts/set-gh-vars.sh nickwn1982/kenya-mission-hub
# GitHub → Settings → Pages → Source 選「GitHub Actions」
```
推送到 main 後會自動部署到 `https://nickwn1982.github.io/kenya-mission-hub/`

> 隱私考量：GitHub Pages 免費版的 repo 必須公開，而且 Meet 連結會出現在公開的 JS 裡。如果想更保密，可以改部署到 Cloudflare Pages 並開啟 Cloudflare Access（50 人以內免費，用 Email OTP 白名單），那時 `VITE_BASE` 改成 `/`。

## Netlify + Supabase 記帳（2026-12 新增）

收據原檔一樣存在 Google Drive 的 5-2／5-3，Supabase 只存帳務資料：帳目、分攤、預繳和匯率。

| 檔案 | 用途 |
|---|---|
| `supabase/migrations/001_kenya_vbs_finance.sql` | 5 張表、`v_member_settlement`／`v_pool_summary`、`create_expense_with_splits` RPC、RLS（整份貼進 SQL Editor） |
| `src/lib/supabase.ts`、`src/types/finance.ts` | 前端連線、登入、RPC 呼叫與型別 |
| `src/lib/offlineSyncQueue.ts` | 離線記帳佇列：`queued → uploading_drive → syncing_supabase → synced`（`failed`／`auth_required`） |
| `src/pages/Settlement.jsx`、`src/lib/settlement.js` | 「分帳結算」分頁：公費池總覽、每人應退／需補、複製結算文字到 LINE；finance／treasurer 可核准／駁回待核銷（駁回需填原因） |
| `netlify.toml`、`netlify/functions/*.mts` | 部署設定；Gemini Proxy（`gemini-search`、`ocr-receipt`），金鑰只在 Netlify 環境變數 |

設定了 `VITE_SUPABASE_URL` 之後，「快拍單據」送出會改走 Drive → Supabase，再補寫試算表。沒設定的話維持原本 Drive → 試算表的流程。

### Supabase Dashboard
1. 新增專案（Region 選 Singapore 或 Tokyo）→ SQL Editor 貼上 `001_kenya_vbs_finance.sql` 執行
2. 把檔案末尾的 6 人白名單範本填好 Gmail（**小寫**）後執行；財務 `finance`、出納 `treasurer`
3. Authentication → Sign In / Providers → Google：啟用，填入 Google OAuth **Client ID 與 Client Secret**
4. Authentication → URL Configuration：
   - Site URL：`https://<你的站>.netlify.app`
   - Redirect URLs：`https://<你的站>.netlify.app/**`、`http://localhost:8888/**`、`http://localhost:5173/**`（要測 Deploy Preview 再加 `https://deploy-preview-*--<你的站>.netlify.app/**`）
5. Project Settings → API：複製 Project URL 與 anon public key（**不要**用 service_role）

### Google Cloud Console（同一個 OAuth Client）
- 已授權的 JavaScript 來源：新增 `https://<你的站>.netlify.app`、`http://localhost:8888`（Drive 用的 GIS Token Client 看的是這裡）
- 已授權的重新導向 URI：新增 `https://<project-ref>.supabase.co/auth/v1/callback`（Supabase Google 登入用）
- OAuth 同意畫面的測試使用者維持 6 位隊員

### Netlify Dashboard
1. Add new site → Import from GitHub → `nickwn1982/kenya-mission-hub`（建置設定會讀 `netlify.toml`）
2. Site configuration → Environment variables：
   - 前端（Scope：Builds）：`VITE_USE_MOCK=false`、`VITE_GOOGLE_CLIENT_ID`、`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`、所有 `VITE_FOLDER_*`、`VITE_SHEET_*`、`VITE_TEAM_MEMBERS`、`VITE_MEET_*`、`VITE_RATE_*`；`VITE_AI_PROXY_URL` **不要設**
   - 後端（Scope：Functions，標記 Secret）：`GEMINI_API_KEY`、`ALLOWED_EMAILS`、`GOOGLE_CLIENT_ID`
3. 部署完成後，到 Tools 分頁的「顯示與設定」確認 AI Proxy 顯示「Netlify Functions」

> GitHub Pages 自動部署已移除（刪除 `.github/workflows/deploy.yml`）。舊的 github.io 網址要完全下架，請到 GitHub → Settings → Pages 按「Unpublish site」。

### 本機驗證
```bash
npm test                          # 既有測試 + Supabase SQL（PGlite）+ Netlify Functions
npm run typecheck
node scripts/offline-sync.e2e.mjs # 離線佇列 10 種斷線情境（Playwright）
npx netlify dev                   # http://localhost:8888，同時跑 Vite 與 Functions
curl -s -X POST http://localhost:8888/.netlify/functions/gemini-search \
  -H 'Content-Type: application/json' \
  -d '{"action":"parse","query":"昨天開會資料","today":"2026-12-10"}'
```
本機若設定了 `ALLOWED_EMAILS`，curl 會回 401（需要隊員 Token），屬於正常。

手機斷網測試：登入 Google 與記帳系統 → 開飛航模式拍 2 張單據（記帳同步卡顯示 2 筆）→ 關飛航模式，約 1–2 秒自動同步 → Supabase Table Editor 看到 `expenses`／`expense_splits`，Drive 5-3 出現照片。要測中途斷線：上傳第一張時立刻開飛航模式，恢復後同一張只會在 Drive 出現一次，帳也只入一次。

## PWA v2：12/7 會議定案內容（2026-12-10）
- 內容集中在 `src/lib/v2content.js`（敬拜歌單、排練、9 日行程、馬賽 3 天輪站、行前檢核清單、《穿越邊界》），改文字只動這個檔。
- 首頁分三頁：總覽／營會行程／行前清單；營會與清單是靜態資料，隨 precache 離線可用；勾選存在 `localStorage`（`kmh.checklist.v2`）。
- 內部連結（Meet、木柵聚會地址與導航、物資表）只在隊員驗證後渲染（`src/lib/member.js`）：已登入且對得到 `VITE_TEAM_MEMBERS`；離線時沿用最後一次驗證紀錄，登出即清除。注意：這是畫面層隱藏，連結仍在公開 JS bundle 中。
- 物資表網址可用 `VITE_SUPPLY_SHEET_URL` 覆蓋（Drive 權限仍是真正的門）。
- Supabase `002_team_member_alt_emails.sql`：`team_members.alt_emails` 讓同一人兩個 Google 帳號（李玉雯 yahoo＋gmail）都能登入，但只算一位隊員。
- 驗證：`npm run build && node scripts/v2.e2e.mjs`；未登入閘門：用 `VITE_USE_MOCK=false` 建置後加 `E2E_LOCKED=1`。

## 驗收清單（正式上線後在手機上測）
- [ ] Safari／Chrome 加入主畫面後，顯示短宣 LOGO 並全螢幕啟動
- [ ] 用不同隊員帳號登入，「資料工具 → 我的資料夾權限」跟 Drive 一致（00 顯示唯讀）
- [ ] 搜尋「昨天肯亞短宣開會資料」能回傳 4-1 當天的會議記錄
- [ ] 劇本角色高亮、字體縮放、強光／純黑模式都正常
- [ ] 5-2 拍照上傳後，Drive 出現 `YYYYMMDD_品項_幣別金額_姓名.jpg`，收支表多一列
- [ ] 開飛航模式拍照會進佇列（出現橘色徽章），連網後批次同步成功
- [ ] 開飛航模式重新整理，仍可開啟並閱讀離線包
