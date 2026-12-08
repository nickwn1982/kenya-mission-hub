# 2027 巴拿巴肯亞短宣：整合管理介面（PWA）

隊員不必安裝 App Store／APK，用手機瀏覽器開網址後「加入主畫面」就能使用。所有 Google 資料都用**登入者自己的 Token** 存取，權限跟 Google Drive 完全一致。

| 分頁 | 功能 |
|---|---|
| 首頁戰情 | 行前／現地模式（依日期自動切換，也可以手動）、出發倒數、彩排提醒、週一 Meet 快捷、1/16–1/23 行程、自然語言搜尋 |
| 劇本敬拜 | 1-1 教案、1-4 劇本（Google 文件／Word .docx／PDF）轉成行動版閱讀器（角色高亮含動作描述、A-/A+、不熄屏、強光／純黑主題）；07 詩歌：PDF／圖片譜面在 App 內顯示可縮放、文字和弦譜可調字級 |
| 快拍單據 | 開後鏡頭拍照 → 壓縮到約 800KB → Gemini 辨識 → 自動命名上傳 5-2／5-3 → 寫入收支表；離線時進待同步佇列 |
| 資料工具 | 一鍵同步離線包（50MB 上限）、緊急聯絡、Sema 三語卡、資料夾權限總覽、主題設定 |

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

### 3. GitHub Pages
```bash
gh auth login
gh repo create nickwn1982/kenya-mission-hub --public --source=. --push
bash scripts/set-gh-vars.sh nickwn1982/kenya-mission-hub
# GitHub → Settings → Pages → Source 選「GitHub Actions」
```
推送到 main 後會自動部署到 `https://nickwn1982.github.io/kenya-mission-hub/`

> 隱私考量：GitHub Pages 免費版的 repo 必須公開，而且 Meet 連結會出現在公開的 JS 裡。如果想更保密，可以改部署到 Cloudflare Pages 並開啟 Cloudflare Access（50 人以內免費，用 Email OTP 白名單），那時 `VITE_BASE` 改成 `/`。

## 驗收清單（正式上線後在手機上測）
- [ ] Safari／Chrome 加入主畫面後，顯示短宣 LOGO 並全螢幕啟動
- [ ] 用不同隊員帳號登入，「資料工具 → 我的資料夾權限」跟 Drive 一致（00 顯示唯讀）
- [ ] 搜尋「昨天肯亞短宣開會資料」能回傳 4-1 當天的會議記錄
- [ ] 劇本角色高亮、字體縮放、強光／純黑模式都正常
- [ ] 5-2 拍照上傳後，Drive 出現 `YYYYMMDD_品項_幣別金額_姓名.jpg`，收支表多一列
- [ ] 開飛航模式拍照會進佇列（出現橘色徽章），連網後批次同步成功
- [ ] 開飛航模式重新整理，仍可開啟並閱讀離線包
