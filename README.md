# COMP4021 Project Skeleton

以 Lab 5 作為註冊／登入入口，登入後進入 Lab 3 完成版 Gem Rush。

## 啟動

```powershell
cd D:\UST\2026Fall\COMP4021\project
npm install
npm start
```

瀏覽 http://localhost:8000，先 Register 建立帳號，再 Sign In 進入遊戲。
`data/users.json` 初始為空，與 labs 的帳號資料獨立。
可用環境變數 `PORT` 更改連接埠。

## 結構及修改

- `game_server.js`：沿用 Lab 5 的 Express、Argon2、session 和四個登入相關 API；新增 `/game/` 登入檢查，檔案路徑改為相對於 server 檔案。
- `public/`：沿用 Lab 5 的介面、CSS、avatar 和登入程式；登入及 session 驗證成功後跳轉 `/game/`。jQuery 使用 Lab 3 的本地版本。
- `game/`：複製 `labs/lab3/gem_rush_completed/` 的完整遊戲、圖片、音效及模組；只在 HTML 加入工具列和 `game_session.js`，遊戲邏輯不變。
- `game/game_session.js`：顯示登入姓名、登出、重新載入以重玩。

## 遊玩

點擊遊戲開始畫面，方向鍵移動，空白鍵加速，20 秒內收集寶石。
按 Play Again 可重新載入遊戲；按 Sign Out 返回登入入口。

保留 Lab 5 的五分鐘 session 時限及開發用記憶體 session store；server 重啟後需重新登入。這是本地開發 skeleton，正式部署前應另行配置 session secret 及持久化 session store。
