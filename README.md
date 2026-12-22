# 🎨 ColorMatch Studio — 色票調色挑戰（GitHub Pages 版）

這是一個純靜態網頁（HTML / CSS / JS）的調色挑戰遊戲與色號出題後台，直接上傳至 **GitHub Pages** 即可免費上線，並產生 QR Code 分享給任何玩家掃碼挑戰！

## ✨ 主要功能
- **出題後台 (`admin.html`)**：輸入 6 碼 HEX 色號設定目標色票、選擇顏料盤（支援自訂 9 色色號）、一鍵產生並下載 **QR Code 挑戰圖卡 PNG**、支援匯出／匯入色票備份檔。
- **玩家調色挑戰 (`index.html`)**：掃描 QR Code 直接進入該色票挑戰，支援 3D 光澤顏料擠出、畫刀觸控／滑鼠攪拌均勻、Kubelka-Munk 減色混色、CIEDE2000 準確度評分、倒掉一半微調比例、本地色票本，以及**下載成績單圖卡 PNG**。

## 🚀 上傳到 GitHub Pages 步驟（免敲指令）
1. 在 GitHub 建立一個新的 **Public** Repository（例如命名為 `color-match`）。
2. 點選頁面上的 **uploading an existing file**，把這個資料夾內的全部檔案與資料夾（`index.html`、`admin.html`、`css/`、`js/`、`.nojekyll`）一起拖曳進去，按 **Commit changes**。
3. 進入該 Repository 的 **Settings → Pages**：
   - **Source** 選 `Deploy from a branch`
   - **Branch** 選 `main`、資料夾選 `/ (root)`，點 **Save**。
4. 等待約 1–2 分鐘重新整理，上方就會出現公開網址：
   - 玩家畫面：`https://你的帳號.github.io/color-match/`
   - **出題後台**：`https://你的帳號.github.io/color-match/admin.html`
5. 打開你的 `admin.html`，輸入色號建立色票，QR Code 會自動使用你的 GitHub Pages 公開網址，下載圖卡或複製連結就能馬上分享給大家挑戰！
