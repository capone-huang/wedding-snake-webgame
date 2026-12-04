export type GameType =
  | 'snake'
  | 'redpacket'
  | 'dodge'
  | 'galaxian'
  | 'vicecity'
  | 'flappy'
  | 'tetris';

export type GamePhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface GameMeta {
  id: GameType;
  name: string;
  emoji: string;
  shortDesc: string;
  controlHint: string;
  defaultDurationSec: number;
  supportsTop3Live: boolean;
}

export const GAME_CATALOG: GameMeta[] = [
  {
    id: 'snake',
    name: 'AI 資料中心貪食蛇',
    emoji: '🐍',
    shortDesc: '穿梭 AI Data Center 機櫃！吃 AI Token、Custom ASIC 開 224G 超頻與 CPO 光學傳送門！',
    controlHint: '上下左右滑動吃 AI Token (+10) 與 ASIC (+50)，善用 CPO 傳送門',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'redpacket',
    name: '發哥年終分紅雨',
    emoji: '🧧',
    shortDesc: '高速分紅雨！狂搶年終紅包與大獎 MTK 金幣，小心別點到炸彈！',
    controlHint: '狂點紅包 (+10) 與 MTK 金幣 (+50)，避開炸彈 (-30)',
    defaultDurationSec: 45,
    supportsTop3Live: false,
  },
  {
    id: 'dodge',
    name: '躲避 P0 Bug 大作戰',
    emoji: '⚡',
    shortDesc: '高速閃避四面八方飛來的 P0 Bug，收集天璣算力核心，大螢幕實況前三名！',
    controlHint: '手指拖曳閃避紅色 P0 Bug，吃金色天璣核心 (+20)',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'galaxian',
    name: '天璣戰機：除蟲特攻隊',
    emoji: '👾',
    shortDesc: '駕駛天璣戰機自動連發！升級 AI NPU 三發散射砲，掃蕩 Bug 艦隊！',
    controlHint: '左右拖曳戰機，接 ⚡ 升級 NPU 火力、💖 補護盾',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'vicecity',
    name: '竹科下班大逃亡 (GTA 6)',
    emoji: '🌴',
    shortDesc: '駕駛 Dimensity Auto 超跑衝出光復路！吃麥當勞薯條無敵、閃避下班機車陣與行人！',
    controlHint: '左右拖曳變換車道，搶獎金 (+50)、鑽石 (+150) 與薯條 🍟，避開機車 🛵 與行人 🚶',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'flappy',
    name: '天璣飛鳥：飛躍晶圓塔',
    emoji: '🐦',
    shortDesc: '單指點擊讓天璣晶片鳥飛越 2nm 晶圓塔！吃 MTK 金幣與 Wi-Fi 7 渦輪無敵衝刺！',
    controlHint: '點擊螢幕（或空白鍵）拍翅飛翔，穿過晶圓塔 (+15)、吃金幣 (+25) 與 ⚡ Wi-Fi 7 衝刺',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'tetris',
    name: '晶圓堆疊：天璣方塊',
    emoji: '🧱',
    shortDesc: '經典俄羅斯方塊！堆疊天璣 SoC 模組消除整排，觸發 4 排「Tape-Out」超高爆分！',
    controlHint: '點擊旋轉、左右滑動直接平移、下滑加速／快甩直落，一次消 4 排觸發 TAPE-OUT (+900)！',
    defaultDurationSec: 90,
    supportsTop3Live: true,
  },
];

export function getGameMeta(gameType: GameType): GameMeta {
  return GAME_CATALOG.find((g) => g.id === gameType) || GAME_CATALOG[0];
}

export interface PlayerSummary {
  id: string;
  name: string;
  color: string;
  score: number;
  totalScore: number;
  alive: boolean;
  connected: boolean;
  rank?: number;
}

export interface QuizQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface QuizPublicState {
  questionIndex: number;
  totalQuestions: number;
  prompt: string;
  options: [string, string, string, string];
  stage: 'QUESTION' | 'REVEAL';
  stageRemainingSec: number;
  correctIndex?: number;
  answerCounts: [number, number, number, number];
  answeredPlayers: number;
}

/**
 * Compact board states streamed ONLY by Top-3 players for live-view games.
 */
export interface SnakeLiveFrame {
  gameType?: 'snake';
  playerId: string;
  gridSize: number;
  snake: [number, number][];
  food: [number, number];
  bonusFood?: [number, number] | null;
  /** Pair of 5G Warp Portals [[x1,y1], [x2,y2]] */
  portals?: [[number, number], [number, number]] | null;
  /** All-Big-Core Overclock active (wall-wrap + 2x score) */
  overclock?: boolean;
  direction: Direction;
  score: number;
  combo?: number;
  alive: boolean;
  invincible?: boolean;
  ts: number;
}

export interface DodgeLiveFrame {
  gameType: 'dodge';
  playerId: string;
  /** Player normalized [x, y] in 0..100 */
  player: [number, number];
  /** Hazards normalized [x, y, radius] in 0..100 */
  hazards: [number, number, number][];
  /** Collectible orbs [x, y] in 0..100 */
  orbs: [number, number][];
  /** MiraVision 144Hz Bullet-Time active */
  slowMo?: boolean;
  /** HyperEngine 1-hit shield active */
  shield?: boolean;
  score: number;
  alive: boolean;
  ts: number;
}

export interface GalaxianLiveFrame {
  gameType: 'galaxian';
  playerId: string;
  /** Ship x in 0..100 */
  shipX: number;
  /** Player bullets [x, y] in 0..100 */
  bullets: [number, number][];
  /** APU AI Homing Missiles [x, y] in 0..100 */
  missiles?: [number, number][];
  /** Hardware Ray-Tracing vertical beam X (when firing) */
  rayBeamX?: number | null;
  /** Enemy bullets [x, y] in 0..100 */
  enemyBullets: [number, number][];
  /** Enemies [x, y, kind(0=grunt,1=diver,2=boss)] in 0..100 */
  enemies: [number, number, number][];
  /** Falling powerups [x, y, kind(0=NPU weapon, 1=shield, 2=RayTracing beam)] */
  powerups?: [number, number, number][];
  weaponLevel?: number;
  score: number;
  hp: number;
  wave: number;
  alive: boolean;
  ts: number;
}

export interface ViceCityLiveFrame {
  gameType: 'vicecity';
  playerId: string;
  /** Player sports car x in 14..86 */
  carX: number;
  /** Obstacles: [x, y, kind(0=police, 1=bomb)] */
  obstacles: [number, number, number][];
  /** Pickups: [x, y, kind(0=cash, 1=diamond, 2=nitro)] */
  pickups: [number, number, number][];
  /** Wanted level 1..5 */
  stars: number;
  nitroActive: boolean;
  /** Dimensity Auto ADAS auto-swerve radar ready */
  adasReady?: boolean;
  /** Brief flash when ADAS just saved the car */
  adasSaved?: boolean;
  score: number;
  alive: boolean;
  ts: number;
}

export interface FlappyLiveFrame {
  gameType: 'flappy';
  playerId: string;
  /** Bird vertical position in 0..100 */
  birdY: number;
  /** Bird vertical velocity (for tilt pitch) */
  birdVy: number;
  /** Wafer tower pairs: [x, gapY, gapHeight] in 0..100 */
  pipes: [number, number, number][];
  /** Pickups: [x, y, kind(0=MTK coin, 1=Wi-Fi 7 turbo)] */
  pickups: [number, number, number][];
  /** Wi-Fi 7 Hyper-Turbo invincible rush active */
  turbo?: boolean;
  /** HyperEngine 1-hit shield active */
  shield?: boolean;
  /** Brief post-hit invincibility blink */
  invincible?: boolean;
  /** Waiting for player's first tap to take off */
  ready?: boolean;
  pipesCleared: number;
  score: number;
  alive: boolean;
  ts: number;
}

export interface TetrisLiveFrame {
  gameType: 'tetris';
  playerId: string;
  /** 200-char string (20 rows x 10 cols), '0'=empty, '1'..'7'=module color */
  grid: string;
  /** Active falling piece cells [col, row][] */
  activeCells: [number, number][];
  /** Active piece id 1..7 */
  activeColor: number;
  /** Ghost landing cells [col, row][] */
  ghostCells: [number, number][];
  /** Next piece id 1..7 */
  nextPiece: number;
  lines: number;
  combo: number;
  /** Brief celebration label e.g. 'TAPE-OUT! +900' */
  clearText?: string;
  score: number;
  alive: boolean;
  ts: number;
}

export type LiveBoardFrame =
  | SnakeLiveFrame
  | DodgeLiveFrame
  | GalaxianLiveFrame
  | ViceCityLiveFrame
  | FlappyLiveFrame
  | TetrisLiveFrame;

export type OutboundLiveFrame =
  | Omit<SnakeLiveFrame, 'playerId' | 'ts'>
  | Omit<DodgeLiveFrame, 'playerId' | 'ts'>
  | Omit<GalaxianLiveFrame, 'playerId' | 'ts'>
  | Omit<ViceCityLiveFrame, 'playerId' | 'ts'>
  | Omit<FlappyLiveFrame, 'playerId' | 'ts'>
  | Omit<TetrisLiveFrame, 'playerId' | 'ts'>;

export interface RoomStateSnapshot {
  roomId: string;
  gameType: GameType;
  phase: GamePhase;
  playerCount: number;
  maxPlayers: number;
  durationSec: number;
  remainingSec: number;
  countdownSec: number;
  roundsPlayed: number;
  leaderboard: PlayerSummary[];
  grandLeaderboard: PlayerSummary[];
  recentJoiners: Pick<PlayerSummary, 'id' | 'name' | 'color'>[];
  top3Ids: string[];
  quizState?: QuizPublicState | null;
}

export interface ServerInfoResponse {
  lanIp: string;
  serverPort: number;
  clientPort: number;
  suggestedBaseUrl: string;
}

// ---- Socket.IO Events ----

export interface HostCreateRoomAck {
  ok: boolean;
  roomId?: string;
  snapshot?: RoomStateSnapshot;
  error?: string;
}

export interface PlayerJoinPayload {
  roomId: string;
  name: string;
  color: string;
  playerId?: string;
}

export interface PlayerJoinAck {
  ok: boolean;
  playerId?: string;
  roomId?: string;
  gameType?: GameType;
  phase?: GamePhase;
  remainingSec?: number;
  quizState?: QuizPublicState | null;
  error?: string;
}

export interface PlayerScoreUpdate {
  score: number;
  alive: boolean;
}

export interface QuizAnswerPayload {
  questionIndex: number;
  choiceIndex: number;
}

export interface QuizAnswerAck {
  ok: boolean;
  correct?: boolean;
  pointsAwarded?: number;
  totalScore?: number;
}
