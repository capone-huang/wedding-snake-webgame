export type GameType =
  | 'snake'
  | 'redpacket'
  | 'shake'
  | 'quiz'
  | 'dodge'
  | 'galaxian'
  | 'vicecity';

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
    name: '貪食蛇大賽',
    emoji: '🐍',
    shortDesc: '經典貪食蛇！自由滑動吃紅果與金元寶，一命淘汰衝高分',
    controlHint: '上下左右滑動控制方向，撞牆或撞身體即 Game Over',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'redpacket',
    name: '天降紅包雨',
    emoji: '🧧',
    shortDesc: '限時搶紅包與金元寶，小心別點到炸彈！',
    controlHint: '狂點掉落的紅包 (+10) 與金元寶 (+50)，避開炸彈 (-30)',
    defaultDurationSec: 45,
    supportsTop3Live: false,
  },
  {
    id: 'shake',
    name: '瘋狂搖手機賽跑',
    emoji: '📱',
    shortDesc: '用力搖晃手機（或狂點螢幕）衝刺賽跑，大螢幕即時競速！',
    controlHint: '用力上下搖晃手機，或雙指連點加速條全力衝刺',
    defaultDurationSec: 30,
    supportsTop3Live: false,
  },
  {
    id: 'quiz',
    name: '婚禮／尾牙快問快答',
    emoji: '❓',
    shortDesc: 'Kahoot 風格趣味問答，越快答對分數越高！',
    controlHint: '看大螢幕題目，手機 4 選 1 快速搶答',
    defaultDurationSec: 90,
    supportsTop3Live: false,
  },
  {
    id: 'dodge',
    name: '霓虹躲避球',
    emoji: '⚡',
    shortDesc: '閃避四面八方飛來的霓虹隕石並收集能量球，大螢幕實況前三名！',
    controlHint: '手指在螢幕拖曳移動，閃避紅色隕石、吃能量球 (+20)',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'galaxian',
    name: '經典小蜜蜂',
    emoji: '👾',
    shortDesc: '復古街機射擊！左右拖曳戰機自動連發，擊落俯衝外星艦隊！',
    controlHint: '手指左右拖曳移動戰機（自動射擊），躲避敵機與子彈',
    defaultDurationSec: 60,
    supportsTop3Live: true,
  },
  {
    id: 'vicecity',
    name: '罪惡都市大逃亡',
    emoji: '🌴',
    shortDesc: 'GTA 6 邁阿密霓虹風格！飆車搶美金鑽石、閃避五星通緝警車！',
    controlHint: '手指左右拖曳變換車道，搶美金 (+50) 與鑽石 (+150)，避開警車與路障',
    defaultDurationSec: 60,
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
  /** Enemy bullets [x, y] in 0..100 */
  enemyBullets: [number, number][];
  /** Enemies [x, y, kind(0=grunt,1=diver,2=boss)] in 0..100 */
  enemies: [number, number, number][];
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
  /** Obstacles: [x, y, kind(0=police, 1=roadblock)] */
  obstacles: [number, number, number][];
  /** Pickups: [x, y, kind(0=cash, 1=diamond, 2=nitro)] */
  pickups: [number, number, number][];
  /** Wanted level 1..5 */
  stars: number;
  nitroActive: boolean;
  score: number;
  alive: boolean;
  ts: number;
}

export type LiveBoardFrame =
  | SnakeLiveFrame
  | DodgeLiveFrame
  | GalaxianLiveFrame
  | ViceCityLiveFrame;

export type OutboundLiveFrame =
  | Omit<SnakeLiveFrame, 'playerId' | 'ts'>
  | Omit<DodgeLiveFrame, 'playerId' | 'ts'>
  | Omit<GalaxianLiveFrame, 'playerId' | 'ts'>
  | Omit<ViceCityLiveFrame, 'playerId' | 'ts'>;

export interface RoomStateSnapshot {
  roomId: string;
  gameType: GameType;
  phase: GamePhase;
  playerCount: number;
  maxPlayers: number;
  durationSec: number;
  remainingSec: number;
  countdownSec: number;
  leaderboard: PlayerSummary[];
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
