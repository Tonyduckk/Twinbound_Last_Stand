# COMP4021 Project Skeleton

以 Lab 5 作為註冊／登入入口，登入後進入 Match Room，再開啟 HW6e 的多人版 Gem Rush。

## 啟動

```powershell
cd D:\UST\2026Fall\COMP4021\project
npm install
npm start
```

瀏覽 http://localhost:8000，先 Register 建立帳號，再 Sign In 進入 Match Room。
登入後可在即時房間列表建立或點擊加入房間，每房最多兩個不同帳號。可在同一瀏覽器開兩個新分頁，各自登入一個帳號。
兩人都按 Ready 後會進入遊戲畫面。等兩邊都載入完成，伺服器便會開始同一局並同步世界狀態。
登入後可開啟 http://localhost:8000/game/ 遊玩原有單人版 Gem Rush。
`data/users.json` 初始為空，與 labs 的帳號資料獨立。
可用環境變數 `PORT` 更改連接埠。

## 結構及修改

- `game_server.js`：沿用 Lab 5 的 Express、Argon2、session 和四個登入相關 API；新增 `/game/` 登入檢查，檔案路徑改為相對於 server 檔案。
- `match_rooms.js`：透過 Socket.IO 管理房間、Ready 狀態和每局遊戲的開始及結束。
- `multiplayer_match.js` 計算各房間的寶石拾取、怪物、技能和 70 秒計時。
- `public/`：登入及 session 驗證成功後顯示 Match Room，並連線接收房間狀態。jQuery 使用 Lab 3 的本地版本。
- `game/multiplayer.html`：使用 HW6e 的 Canvas、圖片和角色模組，透過 Match Room 的連線接收遊戲狀態。

## 遊玩

用方向鍵移動，收集寶石升級。近戰角色會自動造成範圍傷害，法師朝移動方向發射火球，激光角色每選一次 Auto Attack 就會增加一條激光。剩下 60 秒時會出現 Boss，倒數結束前擊敗 Boss 才算勝利。兩人同時倒下或時間到仍未擊敗 Boss 就會落敗。
結算會顯示雙方分數。按 Back to Match Room 留房再玩，或按 Return to Rooms 離開房間。
房間會保留各人的角色選擇。每位玩家的鏡頭會跟隨自己選擇的角色，角色身邊的箭頭會指向隊友。

每次登入都有獨立的 session cookie，分頁只記住自己使用哪一個 session。五分鐘 session 時限及記憶體儲存沿用 Lab 5，所以 server 重啟後需重新登入。
