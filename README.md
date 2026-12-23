# 🎨 ColorMatch Studio — 色票調色挑戰（GitHub Pages 版）

這是一個純靜態網頁（HTML / CSS / JS）的調色挑戰遊戲與色號出題後台，直接上傳至 **GitHub Pages** 即可免費上線，並產生 QR Code 分享給任何玩家掃碼挑戰！

## ✨ 主要功能
- **後台密碼鎖 (`admin.html`)**：進入後台需輸入密碼（預設 `0308`）。
- **色號出題與 QR Code**：輸入 6 碼 HEX 色號設定目標色票、選擇顏料盤（支援自訂 9 色色號）、一鍵產生並下載 **QR Code 挑戰圖卡 PNG**、支援匯出／匯入色票備份檔。
- **玩家調色挑戰 (`index.html`)**：
  - 手機單頁免捲動設計、大尺寸目標色票、隱藏後台入口。
  - 滿版橫條調色紙（左右延伸至畫面邊緣）、3D 光澤顏料與畫刀抹勻、Kubelka-Munk 減色混色、CIEDE2000 準確度評分。
  - **倒掉一半規則**：每次添加顏料並攪拌均勻後僅限使用 1 次，再次添加並攪拌後才會解鎖下一次。
  - **交卷鎖定**：點擊「完成調色！」後鎖定結果視窗，不可返回修改，並支援下載成績單圖卡 PNG 與複製成績。

## 🚀 上傳到 GitHub Pages 步驟（免敲指令）
1. 在 GitHub 建立新的 **Public** Repository（例如 `color-match`）。
2. 點選 **uploading an existing file**，把這個資料夾內的全部檔案與 `css/`、`js/` 資料夾一起拖曳上傳並 **Commit changes**。
3. 到 **Settings → Pages** → Branch 選 `main`、`/ (root)` → 按 **Save**。
4. 等 1–2 分鐘即可使用：
   - 玩家畫面：`https://你的帳號.github.io/color-match/`
   - **出題後台**：`https://你的帳號.github.io/color-match/admin.html`（密碼：`0308`）
