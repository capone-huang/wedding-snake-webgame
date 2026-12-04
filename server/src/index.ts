import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import cors from 'cors';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';
import type {
  GameType,
  HostCreateRoomAck,
  LiveBoardFrame,
  PlayerJoinAck,
  PlayerJoinPayload,
  PlayerScoreUpdate,
  QuizAnswerAck,
  QuizAnswerPayload,
  ServerInfoResponse,
} from '../../shared/types.js';

const PORT = Number(process.env.PORT || 3001);
const CLIENT_PORT = Number(process.env.CLIENT_PORT || 5173);

function getLanIp(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingInterval: 15000,
  pingTimeout: 20000,
  maxHttpBufferSize: 1e5,
  transports: ['websocket', 'polling'],
});

const roomManager = new RoomManager(io);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, connections: io.engine.clientsCount });
});

app.get('/api/server-info', (_req, res) => {
  const lanIp = getLanIp();
  const isProd = process.env.NODE_ENV === 'production';
  const port = isProd ? PORT : CLIENT_PORT;
  const info: ServerInfoResponse = {
    lanIp,
    serverPort: PORT,
    clientPort: CLIENT_PORT,
    suggestedBaseUrl: `http://${lanIp}:${port}`,
  };
  res.json(info);
});

const clientDistDir = path.resolve(process.cwd(), '../client/dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

io.on('connection', (socket) => {
  // ---- Host Events ----
  socket.on(
    'host:create_room',
    (payload: { roomId?: string } | undefined, ack?: (res: HostCreateRoomAck) => void) => {
      const room = roomManager.createRoom(socket.id, payload?.roomId);
      const snapshot = roomManager.getSnapshot(room);
      if (ack) {
        ack({ ok: true, roomId: room.roomId, snapshot });
      }
    },
  );

  socket.on('host:select_game', (payload?: { gameType?: GameType }) => {
    const room = roomManager.getRoomByHost(socket.id);
    if (!room || !payload?.gameType) return;
    roomManager.selectGame(room, payload.gameType);
  });

  socket.on('host:start_game', (payload?: { durationSec?: number }) => {
    const room = roomManager.getRoomByHost(socket.id);
    if (!room) return;
    roomManager.startGame(room, payload?.durationSec);
  });

  socket.on('host:end_game', () => {
    const room = roomManager.getRoomByHost(socket.id);
    if (!room) return;
    roomManager.finishGame(room);
  });

  socket.on('host:reset_room', () => {
    const room = roomManager.getRoomByHost(socket.id);
    if (!room) return;
    roomManager.resetRoom(room);
  });

  socket.on('host:clear_players', () => {
    const room = roomManager.getRoomByHost(socket.id);
    if (!room) return;
    roomManager.clearPlayers(room);
  });

  socket.on('host:reset_totals', () => {
    const room = roomManager.getRoomByHost(socket.id);
    if (!room) return;
    roomManager.resetTotals(room);
  });

  // ---- Player Events ----
  socket.on('player:join', (payload: PlayerJoinPayload, ack?: (res: PlayerJoinAck) => void) => {
    const result = roomManager.joinPlayer(
      socket.id,
      payload.roomId || '',
      payload.name || '',
      payload.color || '#22c55e',
      payload.playerId,
    );

    if (!result.ok) {
      if (ack) ack({ ok: false, error: result.error });
      return;
    }

    socket.join(result.room.roomId);

    if (ack) {
      ack({
        ok: true,
        playerId: result.player.id,
        roomId: result.room.roomId,
        gameType: result.room.gameType,
        phase: result.room.phase,
        remainingSec: result.room.remainingSec,
        quizState: roomManager.getPublicQuizState(result.room),
      });
    }
  });

  socket.on('player:score', (payload: PlayerScoreUpdate) => {
    roomManager.updatePlayerScore(socket.id, payload.score, payload.alive);
  });

  socket.on(
    'player:quiz_neuropilot',
    (
      payload: { questionIndex: number },
      ack?: (res: { ok: boolean; eliminatedIndices?: number[] }) => void,
    ) => {
      const res = roomManager.useQuizNeuroPilot(socket.id, payload?.questionIndex ?? -1);
      if (ack) ack(res);
    },
  );

  socket.on(
    'player:quiz_answer',
    (payload: QuizAnswerPayload, ack?: (res: QuizAnswerAck) => void) => {
      const res = roomManager.submitQuizAnswer(
        socket.id,
        payload.questionIndex,
        payload.choiceIndex,
      );
      if (ack) ack(res);
    },
  );

  socket.on('player:frame', (frame: Omit<LiveBoardFrame, 'playerId' | 'ts'>) => {
    roomManager.forwardLiveFrame(socket.id, frame);
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIp();
  console.log(`[Server] Listening on http://0.0.0.0:${PORT} (LAN: http://${lanIp}:${PORT})`);
});
