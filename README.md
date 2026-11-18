# COMP4021 Project Skeleton

以 Lab 5 作為註冊／登入入口，登入後先顯示 Match Room，遊戲頁為 Lab 3 完成版 Gem Rush。

## 啟動

```powershell
cd D:\UST\2026Fall\COMP4021\project
npm install
npm start
```

瀏覽 http://localhost:8000，先 Register 建立帳號，再 Sign In 進入 Match Room。
登入後可在即時房間列表建立或點擊加入房間，每房最多兩個不同帳號。兩人都按 Ready 後會自動進入現有 Gem Rush 畫面。
房間和 Ready 狀態透過 Socket.IO 同步。Gem Rush 仍各自在瀏覽器執行。
登入後仍可開啟 http://localhost:8000/game/ 遊玩原有 Gem Rush。
`data/users.json` 初始為空，與 labs 的帳號資料獨立。
可用環境變數 `PORT` 更改連接埠。

## 結構及修改

- `game_server.js`：沿用 Lab 5 的 Express、Argon2、session 和四個登入相關 API；新增 `/game/` 登入檢查，檔案路徑改為相對於 server 檔案。
- `match_rooms.js`：參考 Lab 6 的 Socket.IO 事件管理房間列表、加入、離開和 Ready 狀態。
- `public/`：登入及 session 驗證成功後顯示 Match Room，並連線接收房間狀態。jQuery 使用 Lab 3 的本地版本。
- `game/`：複製 `labs/lab3/gem_rush_completed/` 的完整遊戲、圖片、音效及模組；只在 HTML 加入工具列和 `game_session.js`，遊戲邏輯不變。
- `game/game_session.js`：顯示登入姓名、登出、重新載入以重玩。

## 遊玩

點擊遊戲開始畫面，方向鍵移動，空白鍵加速，20 秒內收集寶石。
按 Play Again 可重新載入遊戲。從房間進入遊戲時，按 Return to Rooms 可離房並返回列表。按 Sign Out 返回登入入口。

保留 Lab 5 的五分鐘 session 時限及開發用記憶體 session store；server 重啟後需重新登入。這是本地開發 skeleton，正式部署前應另行配置 session secret 及持久化 session store。
