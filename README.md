# 🔥 MediaTek 聯發科尾牙 500人狂歡派對大廳（7 款專屬遊戲）

網頁端作為 **大螢幕開房大廳 + 即時實況／賽道舞台**，賓客手機只需掃描一次 QR Code，即可免重連暢玩全館 7 款派對遊戲！

### 內建 7 款 500 人派對遊戲
1. **🐍 AI 資料中心貪食蛇**：純自由滑動控制、吃 AI Token 與 Custom ASIC 開 224G 超頻穿牆與 CPO 光學傳送門，大螢幕 Top-3 即時實況。
2. **🧧 發哥年終分紅雨**：高速狂點掉落紅包 (+10) 與 MTK 金幣 (+50)、避開炸彈 (-30)，大螢幕 Top-10 飆分賽道。
3. **⚡ 躲避 P0 Bug 大作戰**：手指拖曳閃避高速狙擊 P0 Bug、搶天璣算力核心觸發 MiraVision 子彈時間，大螢幕 Top-3 即時實況。
4. **👾 天璣戰機：除蟲特攻隊（Galaxian）**：左右拖曳自動連發，曲線編隊俯衝、NPU 三發散射武器升級、Ray-Tracing 雷射與護盾掉落，大螢幕 Top-3 即時實況。
5. **🌴 竹科下班大逃亡（GTA 6 風格）**：駕駛 Dimensity Auto 超跑衝出光復路、吃薯條無敵與 ADAS 自動閃避，大螢幕 Top-3 即時實況。
6. **🐦 天璣飛鳥：飛躍晶圓塔（Flappy Bird）**：單指點擊拍翅飛越 2nm 晶圓塔，內建 HyperEngine 護盾、MTK 金幣 (+25) 與 Wi-Fi 7 渦輪無敵衝刺，大螢幕 Top-3 即時實況。
7. **🧱 晶圓堆疊：天璣方塊（Tetris）**：經典 10×20 俄羅斯方塊堆疊天璣 SoC 模組（5G/NPU/APU/ASIC），點擊旋轉、左右滑動跟手平移、下滑加速／快甩硬降，一次消 4 排觸發「TAPE-OUT (+900)」超高爆分，大螢幕 Top-3 即時實況。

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

