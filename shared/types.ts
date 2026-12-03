export type GamePhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface PlayerSummary {
  id: string;
  name: string;
  color: string;
  score: number;
  alive: boolean;
  connected: boolean;
  rank?: number;
}

/**
 * Compact board state streamed ONLY by Top-3 players to keep bandwidth low
 * even with 500+ concurrent players.
 */
export interface LiveBoardFrame {
  playerId: string;
  gridSize: number;
  /** [x, y] pairs; index 0 is head */
  snake: [number, number][];
  /** [x, y] position of normal food */
  food: [number, number];
  /** Optional temporary high-value gold bonus item [x, y] */
  bonusFood?: [number, number] | null;
  direction: Direction;
  score: number;
  combo?: number;
  alive: boolean;
  invincible?: boolean;
  ts: number;
}

export interface RoomStateSnapshot {
  roomId: string;
  phase: GamePhase;
  playerCount: number;
  maxPlayers: number;
  durationSec: number;
  remainingSec: number;
  countdownSec: number;
  leaderboard: PlayerSummary[];
  recentJoiners: Pick<PlayerSummary, 'id' | 'name' | 'color'>[];
  top3Ids: string[];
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
  /** Optional reconnect token / existing playerId */
  playerId?: string;
}

export interface PlayerJoinAck {
  ok: boolean;
  playerId?: string;
  roomId?: string;
  phase?: GamePhase;
  remainingSec?: number;
  error?: string;
}

export interface PlayerScoreUpdate {
  score: number;
  alive: boolean;
}
