# 🐍 婚禮／尾牙 500人貪食蛇大賽（多人連線框架）

網頁端作為 **大螢幕開房大廳 + 即時前三名實況轉播**，手機端掃描 QR Code 即可直接加入遊玩。

## 架構亮點（支援 500 人同時在線）

1. **On-Demand Top-3 Live Streaming（前三名隨選串流）**
   - 500 位玩家皆在各自手機端本地運行遊戲，平時僅上傳極輕量的分數事件（`player:score`）。
   - 伺服器每 500ms 計算一次排行榜，**僅通知目前前三名**的手機開啟畫面串流（`stream:toggle`），以 ~12 FPS 傳送精簡座標幀（`player:frame`）給大螢幕。
   - 一旦名次掉出前三名即刻關閉串流，大幅節省現場 Wi-Fi 頻寬與伺服器 CPU。
2. **節流廣播（Throttled Broadcast）**
   - 避免 500 人同時得分觸發 O(N²) 廣播風暴，大廳與排行榜以固定 500ms 節拍更新。
3. **自動偵測區網 IP**
   - 啟動後大螢幕會自動抓本機 LAN IP 產生 QR Code，同 Wi-Fi 的手機掃碼就能直接連線；也可於畫面手動輸入 ngrok / 正式網域。

## 快速啟動

```bash
# 開發模式（同時啟動後端 :3001 與前端 :5173）
npm run dev
```

啟動後：
- **大螢幕開房端**：打開 `http://localhost:5173`
- **手機測試端**：用手機掃描大螢幕上的 QR Code，或點大螢幕的「在本機開新視窗模擬手機玩家」

## 500 人併發壓力測試

先啟動伺服器並打開大螢幕取得 4 碼房號（例如 `ABCD`），再執行：

```bash
npm run loadtest -- ABCD 500
```

即可模擬 500 位賓客同時加入房間，點擊「開始遊戲」後觀察大螢幕即時排行榜與 Top-3 實況畫面切換。

## 正式編譯與啟動

```bash
npm run build
NODE_ENV=production npm start
```

## 免費部署到 Render.com

專案已內建 [render.yaml](render.yaml)（新加坡機房、Node.js 免費方案、自動 HTTPS 與 WebSocket 支援）：

1. 將此專案推送到你的 GitHub Repo。
2. 登入 [Render](https://render.com/) → **New +** → **Blueprint** → 選擇你的 GitHub Repo。
3. 點擊 **Apply**，等待 2～3 分鐘編譯完成後即可取得公開 HTTPS 網址（`https://xxxx.onrender.com`）。
4. 活動開始前 5 分鐘先打開大螢幕網址喚醒免費實例，QR Code 會自動帶入公開 HTTPS 網址。

