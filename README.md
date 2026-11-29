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
- `multiplayer_match.js` 計算各房間的掉落物、復活、怪物、技能和 3 分 30 秒計時。
- `public/`：登入及 session 驗證成功後顯示 Match Room，並連線接收房間狀態。jQuery 使用 Lab 3 的本地版本。
- `game/multiplayer.html`：使用 HW6e 的 Canvas、圖片和角色模組，透過 Match Room 的連線接收遊戲狀態。

## 遊玩

用方向鍵移動，按 `Space` 施放主動技能。每位玩家起始有五顆心。寶石提供人物經驗，技能站和升級選單的 Auto Attack 都會提高自動攻擊等級。升級時用 `1`、`2`、`3` 選擇，Auto Attack 最多選四次，Max Health 最多選五次。
擊敗小怪會掉落寶石、回復一顆心的補給或復活道具。每人可以攜帶一枚復活道具。持有道具時，靠近倒下的隊友停留 1.5 秒，隊友就會滿血復活。
倒數到 1:05 時，地圖中央會亮起 Boss 降臨提示，五秒後 Boss 會在紅圈出現。倒數結束前擊敗 Boss 才算勝利。兩人都倒下或 Boss 撐到時間結束就會落敗。
結算會顯示雙方分數、被救次數、人物等級和自動攻擊等級。按 Back to Match Room 留房再玩，或按 Return to Rooms 離開房間。
房間會保留各人的角色選擇。每位玩家的鏡頭會跟隨自己選擇的角色，角色身邊的箭頭會指向隊友。

每次登入都有獨立的 session cookie，分頁只記住自己使用哪一個 session。Session 時限為十分鐘，server 重啟後需重新登入。
