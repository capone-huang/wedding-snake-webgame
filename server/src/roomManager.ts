import type { Server } from 'socket.io';
import type {
  GamePhase,
  LiveBoardFrame,
  PlayerSummary,
  RoomStateSnapshot,
} from '../../shared/types.js';

export interface PlayerRecord {
  id: string;
  socketId: string;
  name: string;
  color: string;
  score: number;
  alive: boolean;
  connected: boolean;
  joinedAt: number;
  lastFrameAt: number;
}

export interface Room {
  roomId: string;
  hostSocketId: string | null;
  phase: GamePhase;
  maxPlayers: number;
  durationSec: number;
  remainingSec: number;
  countdownSec: number;
  players: Map<string, PlayerRecord>;
  recentJoiners: Pick<PlayerSummary, 'id' | 'name' | 'color'>[];
  top3Ids: Set<string>;
  dirty: boolean;
  tickInterval?: NodeJS.Timeout;
  timerInterval?: NodeJS.Timeout;
  createdAt: number;
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

export class RoomManager {
  private io: Server;
  private rooms = new Map<string, Room>();
  private socketToPlayer = new Map<string, { roomId: string; playerId: string }>();
  private socketToHostRoom = new Map<string, string>();

  constructor(io: Server) {
    this.io = io;
  }

  createRoom(hostSocketId: string, preferredRoomId?: string): Room {
    // Detach previous host room if this socket already hosted one
    const prevRoomId = this.socketToHostRoom.get(hostSocketId);
    if (prevRoomId) {
      const prev = this.rooms.get(prevRoomId);
      if (prev && prev.hostSocketId === hostSocketId) {
        prev.hostSocketId = null;
      }
    }

    // Reclaim existing room if requested and valid
    if (preferredRoomId) {
      const existing = this.rooms.get(preferredRoomId.toUpperCase());
      if (existing) {
        existing.hostSocketId = hostSocketId;
        this.socketToHostRoom.set(hostSocketId, existing.roomId);
        return existing;
      }
    }

    const roomId = generateRoomCode(new Set(this.rooms.keys()));
    const room: Room = {
      roomId,
      hostSocketId,
      phase: 'LOBBY',
      maxPlayers: 600,
      durationSec: 60,
      remainingSec: 60,
      countdownSec: 0,
      players: new Map(),
      recentJoiners: [],
      top3Ids: new Set(),
      dirty: true,
      createdAt: Date.now(),
    };

    // Fixed 500ms tick per room prevents O(N^2) broadcast storms at 500+ players
    room.tickInterval = setInterval(() => {
      this.tickRoom(room);
    }, 500);

    this.rooms.set(roomId, room);
    this.socketToHostRoom.set(hostSocketId, roomId);
    return room;
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId.toUpperCase());
  }

  getRoomByHost(hostSocketId: string): Room | undefined {
    const roomId = this.socketToHostRoom.get(hostSocketId);
    return roomId ? this.rooms.get(roomId) : undefined;
  }

  getPlayerContext(socketId: string): { room: Room; player: PlayerRecord } | undefined {
    const ref = this.socketToPlayer.get(socketId);
    if (!ref) return undefined;
    const room = this.rooms.get(ref.roomId);
    if (!room) return undefined;
    const player = room.players.get(ref.playerId);
    if (!player) return undefined;
    return { room, player };
  }

  joinPlayer(
    socketId: string,
    roomIdInput: string,
    rawName: string,
    color: string,
    existingPlayerId?: string,
  ): { ok: true; room: Room; player: PlayerRecord } | { ok: false; error: string } {
    const room = this.rooms.get(roomIdInput.toUpperCase());
    if (!room) {
      return { ok: false, error: '找不到房間代碼，請確認 QR Code 是否正確' };
    }

    const name = rawName.trim().slice(0, 16) || `玩家${room.players.size + 1}`;
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#22c55e';

    // Reconnect existing player if ID matches
    if (existingPlayerId && room.players.has(existingPlayerId)) {
      const existing = room.players.get(existingPlayerId)!;
      // Clean up old socket mapping
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToPlayer.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.connected = true;
      existing.name = name;
      existing.color = safeColor;
      this.socketToPlayer.set(socketId, { roomId: room.roomId, playerId: existing.id });
      room.dirty = true;
      // If currently in Top 3 during PLAYING, re-enable streaming
      if (room.phase === 'PLAYING' && room.top3Ids.has(existing.id)) {
        this.io.to(socketId).emit('stream:toggle', { enabled: true, fps: 12 });
      }
      return { ok: true, room, player: existing };
    }

    if (room.players.size >= room.maxPlayers) {
      return { ok: false, error: `房間人數已達上限 (${room.maxPlayers} 人)` };
    }

    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const player: PlayerRecord = {
      id: playerId,
      socketId,
      name,
      color: safeColor,
      score: 0,
      alive: true,
      connected: true,
      joinedAt: Date.now(),
      lastFrameAt: 0,
    };

    room.players.set(playerId, player);
    this.socketToPlayer.set(socketId, { roomId: room.roomId, playerId });

    room.recentJoiners.unshift({ id: player.id, name: player.name, color: player.color });
    if (room.recentJoiners.length > 18) {
      room.recentJoiners.length = 18;
    }

    room.dirty = true;
    return { ok: true, room, player };
  }

  updatePlayerScore(socketId: string, score: number, alive: boolean): void {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'PLAYING') return;

    // Basic sanity clamp
    const safeScore = Math.max(0, Math.min(999999, Math.floor(Number(score) || 0)));
    if (player.score !== safeScore || player.alive !== Boolean(alive)) {
      player.score = safeScore;
      player.alive = Boolean(alive);
      room.dirty = true;
    }
  }

  forwardLiveFrame(socketId: string, frame: Omit<LiveBoardFrame, 'playerId' | 'ts'>): void {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (room.phase !== 'PLAYING' || !room.hostSocketId) return;
    // Only allow players currently in Top 3 to forward frames to the Host screen
    if (!room.top3Ids.has(player.id)) return;

    const now = Date.now();
    // Rate-limit to ~15 FPS max per Top-3 player
    if (now - player.lastFrameAt < 65) return;
    player.lastFrameAt = now;

    const payload: LiveBoardFrame = {
      playerId: player.id,
      gridSize: frame.gridSize,
      snake: frame.snake,
      food: frame.food,
      bonusFood: frame.bonusFood ?? null,
      direction: frame.direction,
      score: frame.score,
      combo: frame.combo ?? 1,
      alive: frame.alive,
      invincible: Boolean(frame.invincible),
      ts: now,
    };

    this.io.to(room.hostSocketId).emit('host:live_frame', payload);
  }

  startGame(room: Room, durationSec?: number): void {
    if (room.phase === 'COUNTDOWN' || room.phase === 'PLAYING') return;

    if (durationSec && durationSec >= 15 && durationSec <= 600) {
      room.durationSec = Math.floor(durationSec);
    }

    // Reset all player scores for the new round
    for (const p of room.players.values()) {
      p.score = 0;
      p.alive = true;
    }
    this.clearTop3Streams(room);

    room.phase = 'COUNTDOWN';
    room.countdownSec = 3;
    room.remainingSec = room.durationSec;
    room.dirty = true;

    this.emitHostSnapshot(room);
    this.io.to(room.roomId).emit('game:countdown', { countdownSec: room.countdownSec });

    if (room.timerInterval) clearInterval(room.timerInterval);

    room.timerInterval = setInterval(() => {
      if (room.phase === 'COUNTDOWN') {
        room.countdownSec -= 1;
        if (room.countdownSec > 0) {
          this.io.to(room.roomId).emit('game:countdown', { countdownSec: room.countdownSec });
          this.emitHostSnapshot(room);
        } else {
          room.phase = 'PLAYING';
          room.remainingSec = room.durationSec;
          room.dirty = true;
          this.io.to(room.roomId).emit('game:start', {
            durationSec: room.durationSec,
            remainingSec: room.remainingSec,
          });
          this.tickRoom(room);
        }
      } else if (room.phase === 'PLAYING') {
        room.remainingSec -= 1;
        room.dirty = true;

        if (room.remainingSec <= 0) {
          room.remainingSec = 0;
          this.finishGame(room);
        } else {
          // Lightweight 1Hz timer sync for all players
          this.io.to(room.roomId).emit('game:timer', { remainingSec: room.remainingSec });
        }
      }
    }, 1000);
  }

  finishGame(room: Room): void {
    if (room.timerInterval) {
      clearInterval(room.timerInterval);
      room.timerInterval = undefined;
    }

    room.phase = 'FINISHED';
    this.clearTop3Streams(room);

    const ranked = this.getRankedPlayers(room);
    const top10 = ranked.slice(0, 10);

    // Send final leaderboard to everyone in the room
    this.io.to(room.roomId).emit('game:finish', {
      leaderboard: top10,
      totalPlayers: room.players.size,
    });

    // Send personal rank to each connected player
    for (let i = 0; i < ranked.length; i++) {
      const p = ranked[i];
      const rec = room.players.get(p.id);
      if (rec && rec.connected) {
        this.io.to(rec.socketId).emit('player:final_rank', {
          rank: i + 1,
          totalPlayers: ranked.length,
          score: rec.score,
        });
      }
    }

    room.dirty = true;
    this.emitHostSnapshot(room);
  }

  clearPlayers(room: Room): void {
    if (room.timerInterval) {
      clearInterval(room.timerInterval);
      room.timerInterval = undefined;
    }

    this.clearTop3Streams(room);
    room.phase = 'LOBBY';
    room.countdownSec = 0;
    room.remainingSec = room.durationSec;

    for (const p of room.players.values()) {
      this.socketToPlayer.delete(p.socketId);
      const sock = this.io.sockets.sockets.get(p.socketId);
      if (sock) {
        sock.emit('room:kicked', { reason: '主持人已清空房間，請重新加入' });
        sock.leave(room.roomId);
      }
    }

    room.players.clear();
    room.recentJoiners = [];
    room.dirty = true;
    this.emitHostSnapshot(room);
  }

  resetRoom(room: Room): void {
    if (room.timerInterval) {
      clearInterval(room.timerInterval);
      room.timerInterval = undefined;
    }

    this.clearTop3Streams(room);
    room.phase = 'LOBBY';
    room.countdownSec = 0;
    room.remainingSec = room.durationSec;

    // Remove disconnected players on reset, keep connected ones
    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        room.players.delete(id);
      } else {
        p.score = 0;
        p.alive = true;
      }
    }

    this.io.to(room.roomId).emit('game:reset', { phase: 'LOBBY' });
    room.dirty = true;
    this.emitHostSnapshot(room);
  }

  handleDisconnect(socketId: string): void {
    // Check if host disconnected
    const hostRoomId = this.socketToHostRoom.get(socketId);
    if (hostRoomId) {
      this.socketToHostRoom.delete(socketId);
      const room = this.rooms.get(hostRoomId);
      if (room && room.hostSocketId === socketId) {
        room.hostSocketId = null;
      }
    }

    // Check if player disconnected
    const ref = this.socketToPlayer.get(socketId);
    if (ref) {
      this.socketToPlayer.delete(socketId);
      const room = this.rooms.get(ref.roomId);
      if (room) {
        const player = room.players.get(ref.playerId);
        if (player && player.socketId === socketId) {
          if (room.phase === 'LOBBY') {
            room.players.delete(ref.playerId);
            room.recentJoiners = room.recentJoiners.filter((j) => j.id !== ref.playerId);
          } else {
            player.connected = false;
          }
          room.dirty = true;
        }
      }
    }
  }

  getSnapshot(room: Room): RoomStateSnapshot {
    const ranked = this.getRankedPlayers(room);
    const leaderboard = ranked.slice(0, 10);
    const top3Ids = Array.from(room.top3Ids);

    let connectedCount = 0;
    for (const p of room.players.values()) {
      if (p.connected) connectedCount++;
    }

    return {
      roomId: room.roomId,
      phase: room.phase,
      playerCount: connectedCount,
      maxPlayers: room.maxPlayers,
      durationSec: room.durationSec,
      remainingSec: room.remainingSec,
      countdownSec: room.countdownSec,
      leaderboard,
      recentJoiners: room.recentJoiners,
      top3Ids,
    };
  }

  private getRankedPlayers(room: Room): PlayerSummary[] {
    const list: PlayerSummary[] = [];
    for (const p of room.players.values()) {
      list.push({
        id: p.id,
        name: p.name,
        color: p.color,
        score: p.score,
        alive: p.alive,
        connected: p.connected,
      });
    }

    list.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.connected !== b.connected) return a.connected ? -1 : 1;
      return a.id.localeCompare(b.id);
    });

    for (let i = 0; i < list.length; i++) {
      list[i].rank = i + 1;
    }

    return list;
  }

  private tickRoom(room: Room): void {
    if (!room.dirty) return;
    room.dirty = false;

    if (room.phase === 'PLAYING') {
      this.syncTop3Streams(room);
    }

    this.emitHostSnapshot(room);
  }

  private syncTop3Streams(room: Room): void {
    const ranked = this.getRankedPlayers(room);
    // Prefer connected players for Top 3 live view
    const nextTop3 = new Set<string>();
    for (const p of ranked) {
      if (p.connected) {
        nextTop3.add(p.id);
        if (nextTop3.size >= 3) break;
      }
    }

    // Disable stream for players who fell out of Top 3
    for (const oldId of room.top3Ids) {
      if (!nextTop3.has(oldId)) {
        const rec = room.players.get(oldId);
        if (rec && rec.connected) {
          this.io.to(rec.socketId).emit('stream:toggle', { enabled: false });
        }
      }
    }

    // Enable stream for players who entered Top 3
    for (const newId of nextTop3) {
      if (!room.top3Ids.has(newId)) {
        const rec = room.players.get(newId);
        if (rec && rec.connected) {
          this.io.to(rec.socketId).emit('stream:toggle', { enabled: true, fps: 12 });
        }
      }
    }

    room.top3Ids = nextTop3;
  }

  private clearTop3Streams(room: Room): void {
    for (const id of room.top3Ids) {
      const rec = room.players.get(id);
      if (rec && rec.connected) {
        this.io.to(rec.socketId).emit('stream:toggle', { enabled: false });
      }
    }
    room.top3Ids.clear();
  }

  private emitHostSnapshot(room: Room): void {
    if (!room.hostSocketId) return;
    this.io.to(room.hostSocketId).emit('host:room_state', this.getSnapshot(room));
  }
}
