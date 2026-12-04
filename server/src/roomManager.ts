import type { Server } from 'socket.io';
import {
  GAME_CATALOG,
  getGameMeta,
  type GamePhase,
  type GameType,
  type LiveBoardFrame,
  type PlayerSummary,
  type QuizAnswerAck,
  type QuizPublicState,
  type QuizQuestion,
  type RoomStateSnapshot,
} from '../../shared/types.js';
import { DEFAULT_QUIZ_QUESTIONS } from './quizBank.js';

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

interface QuizRuntime {
  questions: QuizQuestion[];
  questionIndex: number;
  stage: 'QUESTION' | 'REVEAL';
  stageEndsAt: number;
  stageRemainingSec: number;
  answerCounts: [number, number, number, number];
  answeredPlayerIds: Set<string>;
  neuroPilotUsedIds: Set<string>;
}

export interface Room {
  roomId: string;
  gameType: GameType;
  hostSocketId: string | null;
  phase: GamePhase;
  maxPlayers: number;
  durationSec: number;
  remainingSec: number;
  countdownSec: number;
  players: Map<string, PlayerRecord>;
  recentJoiners: Pick<PlayerSummary, 'id' | 'name' | 'color'>[];
  top3Ids: Set<string>;
  quiz?: QuizRuntime | null;
  dirty: boolean;
  tickInterval?: NodeJS.Timeout;
  timerInterval?: NodeJS.Timeout;
  createdAt: number;
}

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const QUIZ_QUESTION_SEC = 12;
const QUIZ_REVEAL_SEC = 4;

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

function isValidGameType(val: string): val is GameType {
  return GAME_CATALOG.some((g) => g.id === val);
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
    const prevRoomId = this.socketToHostRoom.get(hostSocketId);
    if (prevRoomId) {
      const prev = this.rooms.get(prevRoomId);
      if (prev && prev.hostSocketId === hostSocketId) {
        prev.hostSocketId = null;
      }
    }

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
      gameType: 'snake',
      hostSocketId,
      phase: 'LOBBY',
      maxPlayers: 600,
      durationSec: 60,
      remainingSec: 60,
      countdownSec: 0,
      players: new Map(),
      recentJoiners: [],
      top3Ids: new Set(),
      quiz: null,
      dirty: true,
      createdAt: Date.now(),
    };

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

  selectGame(room: Room, gameType: string): void {
    if (room.phase !== 'LOBBY') return;
    if (!isValidGameType(gameType)) return;
    const meta = getGameMeta(gameType);
    room.gameType = gameType;
    room.durationSec = meta.defaultDurationSec;
    room.remainingSec = meta.defaultDurationSec;
    room.quiz = null;
    room.dirty = true;
    this.io.to(room.roomId).emit('room:game_changed', { gameType });
    this.emitHostSnapshot(room);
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

    if (existingPlayerId && room.players.has(existingPlayerId)) {
      const existing = room.players.get(existingPlayerId)!;
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToPlayer.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.connected = true;
      existing.name = name;
      existing.color = safeColor;
      this.socketToPlayer.set(socketId, { roomId: room.roomId, playerId: existing.id });
      room.dirty = true;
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
    if (room.gameType === 'quiz') return; // Quiz scores are server-authoritative

    const safeScore = Math.max(0, Math.min(999999, Math.floor(Number(score) || 0)));
    if (player.score !== safeScore || player.alive !== Boolean(alive)) {
      player.score = safeScore;
      player.alive = Boolean(alive);
      room.dirty = true;
    }
  }

  useQuizNeuroPilot(
    socketId: string,
    questionIndex: number,
  ): { ok: boolean; eliminatedIndices?: number[] } {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return { ok: false };
    const { room, player } = ctx;
    if (room.phase !== 'PLAYING' || room.gameType !== 'quiz' || !room.quiz) return { ok: false };
    const q = room.quiz;
    if (q.stage !== 'QUESTION' || q.questionIndex !== questionIndex) return { ok: false };
    if (q.neuroPilotUsedIds.has(player.id) || q.answeredPlayerIds.has(player.id)) {
      return { ok: false };
    }

    const currentQ = q.questions[q.questionIndex];
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== currentQ.correctIndex);
    // Shuffle and eliminate 2 wrong answers
    wrongIndices.sort(() => Math.random() - 0.5);
    const eliminatedIndices = wrongIndices.slice(0, 2);
    q.neuroPilotUsedIds.add(player.id);
    return { ok: true, eliminatedIndices };
  }

  submitQuizAnswer(socketId: string, questionIndex: number, choiceIndex: number): QuizAnswerAck {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return { ok: false };
    const { room, player } = ctx;
    if (room.phase !== 'PLAYING' || room.gameType !== 'quiz' || !room.quiz) {
      return { ok: false };
    }

    const q = room.quiz;
    if (q.stage !== 'QUESTION' || q.questionIndex !== questionIndex) {
      return { ok: false };
    }
    if (choiceIndex < 0 || choiceIndex > 3) return { ok: false };
    if (q.answeredPlayerIds.has(player.id)) return { ok: false };

    q.answeredPlayerIds.add(player.id);
    q.answerCounts[choiceIndex] += 1;

    const currentQ = q.questions[q.questionIndex];
    const correct = choiceIndex === currentQ.correctIndex;
    let pointsAwarded = 0;

    if (correct) {
      const remainingMs = Math.max(0, q.stageEndsAt - Date.now());
      const speedBonus = Math.round((remainingMs / (QUIZ_QUESTION_SEC * 1000)) * 500);
      pointsAwarded = 500 + speedBonus;
      player.score += pointsAwarded;
    }

    room.dirty = true;
    return {
      ok: true,
      correct,
      pointsAwarded,
      totalScore: player.score,
    };
  }

  forwardLiveFrame(socketId: string, frame: Omit<LiveBoardFrame, 'playerId' | 'ts'>): void {
    const ctx = this.getPlayerContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (room.phase !== 'PLAYING' || !room.hostSocketId) return;
    if (!room.top3Ids.has(player.id)) return;

    const now = Date.now();
    if (now - player.lastFrameAt < 65) return;
    player.lastFrameAt = now;

    const payload = {
      ...frame,
      playerId: player.id,
      ts: now,
    } as LiveBoardFrame;

    this.io.to(room.hostSocketId).emit('host:live_frame', payload);
  }

  startGame(room: Room, durationSec?: number): void {
    if (room.phase === 'COUNTDOWN' || room.phase === 'PLAYING') return;

    if (durationSec && durationSec >= 15 && durationSec <= 600) {
      room.durationSec = Math.floor(durationSec);
    }

    for (const p of room.players.values()) {
      p.score = 0;
      p.alive = true;
    }
    this.clearTop3Streams(room);
    room.quiz = null;

    room.phase = 'COUNTDOWN';
    room.countdownSec = 3;
    room.remainingSec = room.durationSec;
    room.dirty = true;

    this.emitHostSnapshot(room);
    this.io.to(room.roomId).emit('game:countdown', {
      countdownSec: room.countdownSec,
      gameType: room.gameType,
    });

    if (room.timerInterval) clearInterval(room.timerInterval);

    room.timerInterval = setInterval(() => {
      if (room.phase === 'COUNTDOWN') {
        room.countdownSec -= 1;
        if (room.countdownSec > 0) {
          this.io.to(room.roomId).emit('game:countdown', {
            countdownSec: room.countdownSec,
            gameType: room.gameType,
          });
          this.emitHostSnapshot(room);
        } else {
          room.phase = 'PLAYING';
          room.dirty = true;

          if (room.gameType === 'quiz') {
            this.initQuizRound(room);
          } else {
            room.remainingSec = room.durationSec;
            this.io.to(room.roomId).emit('game:start', {
              gameType: room.gameType,
              durationSec: room.durationSec,
              remainingSec: room.remainingSec,
            });
            this.tickRoom(room);
          }
        }
      } else if (room.phase === 'PLAYING') {
        if (room.gameType === 'quiz') {
          this.tickQuizSecond(room);
        } else {
          room.remainingSec -= 1;
          room.dirty = true;

          if (room.remainingSec <= 0) {
            room.remainingSec = 0;
            this.finishGame(room);
          } else {
            this.io.to(room.roomId).emit('game:timer', { remainingSec: room.remainingSec });
          }
        }
      }
    }, 1000);
  }

  private initQuizRound(room: Room): void {
    const questions = DEFAULT_QUIZ_QUESTIONS;
    room.quiz = {
      questions,
      questionIndex: 0,
      stage: 'QUESTION',
      stageEndsAt: Date.now() + QUIZ_QUESTION_SEC * 1000,
      stageRemainingSec: QUIZ_QUESTION_SEC,
      answerCounts: [0, 0, 0, 0],
      answeredPlayerIds: new Set(),
      neuroPilotUsedIds: new Set(),
    };
    room.remainingSec = questions.length * (QUIZ_QUESTION_SEC + QUIZ_REVEAL_SEC);

    const quizState = this.getPublicQuizState(room);
    this.io.to(room.roomId).emit('game:start', {
      gameType: room.gameType,
      durationSec: room.remainingSec,
      remainingSec: room.remainingSec,
      quizState,
    });
    this.io.to(room.roomId).emit('quiz:state', quizState);
    this.emitHostSnapshot(room);
  }

  private tickQuizSecond(room: Room): void {
    const q = room.quiz;
    if (!q) return;

    q.stageRemainingSec -= 1;
    room.remainingSec = Math.max(0, room.remainingSec - 1);

    if (q.stageRemainingSec <= 0) {
      if (q.stage === 'QUESTION') {
        q.stage = 'REVEAL';
        q.stageRemainingSec = QUIZ_REVEAL_SEC;
        q.stageEndsAt = Date.now() + QUIZ_REVEAL_SEC * 1000;
      } else {
        // Advance to next question or finish
        if (q.questionIndex + 1 >= q.questions.length) {
          this.finishGame(room);
          return;
        }
        q.questionIndex += 1;
        q.stage = 'QUESTION';
        q.stageRemainingSec = QUIZ_QUESTION_SEC;
        q.stageEndsAt = Date.now() + QUIZ_QUESTION_SEC * 1000;
        q.answerCounts = [0, 0, 0, 0];
        q.answeredPlayerIds.clear();
      }
    }

    const quizState = this.getPublicQuizState(room);
    this.io.to(room.roomId).emit('quiz:state', quizState);
    room.dirty = true;
    this.emitHostSnapshot(room);
  }

  getPublicQuizState(room: Room): QuizPublicState | null {
    const q = room.quiz;
    if (!q) return null;
    const current = q.questions[q.questionIndex];
    if (!current) return null;

    return {
      questionIndex: q.questionIndex,
      totalQuestions: q.questions.length,
      prompt: current.prompt,
      options: current.options,
      stage: q.stage,
      stageRemainingSec: q.stageRemainingSec,
      correctIndex: q.stage === 'REVEAL' ? current.correctIndex : undefined,
      answerCounts: [...q.answerCounts] as [number, number, number, number],
      answeredPlayers: q.answeredPlayerIds.size,
    };
  }

  finishGame(room: Room): void {
    if (room.timerInterval) {
      clearInterval(room.timerInterval);
      room.timerInterval = undefined;
    }

    room.phase = 'FINISHED';
    room.quiz = null;
    this.clearTop3Streams(room);

    const ranked = this.getRankedPlayers(room);
    const top10 = ranked.slice(0, 10);

    this.io.to(room.roomId).emit('game:finish', {
      leaderboard: top10,
      totalPlayers: room.players.size,
    });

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
    room.quiz = null;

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
    room.quiz = null;

    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        room.players.delete(id);
      } else {
        p.score = 0;
        p.alive = true;
      }
    }

    this.io.to(room.roomId).emit('game:reset', { phase: 'LOBBY', gameType: room.gameType });
    room.dirty = true;
    this.emitHostSnapshot(room);
  }

  handleDisconnect(socketId: string): void {
    const hostRoomId = this.socketToHostRoom.get(socketId);
    if (hostRoomId) {
      this.socketToHostRoom.delete(socketId);
      const room = this.rooms.get(hostRoomId);
      if (room && room.hostSocketId === socketId) {
        room.hostSocketId = null;
      }
    }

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
      gameType: room.gameType,
      phase: room.phase,
      playerCount: connectedCount,
      maxPlayers: room.maxPlayers,
      durationSec: room.durationSec,
      remainingSec: room.remainingSec,
      countdownSec: room.countdownSec,
      leaderboard,
      recentJoiners: room.recentJoiners,
      top3Ids,
      quizState: this.getPublicQuizState(room),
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

    if (room.phase === 'PLAYING' && getGameMeta(room.gameType).supportsTop3Live) {
      this.syncTop3Streams(room);
    }

    this.emitHostSnapshot(room);
  }

  private syncTop3Streams(room: Room): void {
    const ranked = this.getRankedPlayers(room);
    const nextTop3 = new Set<string>();
    for (const p of ranked) {
      if (p.connected) {
        nextTop3.add(p.id);
        if (nextTop3.size >= 3) break;
      }
    }

    for (const oldId of room.top3Ids) {
      if (!nextTop3.has(oldId)) {
        const rec = room.players.get(oldId);
        if (rec && rec.connected) {
          this.io.to(rec.socketId).emit('stream:toggle', { enabled: false });
        }
      }
    }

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
