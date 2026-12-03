import { io, type Socket } from 'socket.io-client';
import type { Direction, PlayerJoinAck } from '../../shared/types.js';

/**
 * Usage:
 *   npm run loadtest -- <ROOM_CODE> [BOT_COUNT=500] [SERVER_URL=http://localhost:3001]
 *
 * Example:
 *   npm run loadtest -- ABCD 500
 */
const roomId = (process.argv[2] || '').toUpperCase();
const botCount = Number(process.argv[3] || 500);
const serverUrl = process.argv[4] || 'http://localhost:3001';

if (!roomId) {
  console.error('Usage: npm run loadtest -- <ROOM_CODE> [BOT_COUNT=500] [SERVER_URL=http://localhost:3001]');
  process.exit(1);
}

const COLORS = ['#22c55e', '#38bdf8', '#f472b6', '#fbbf24', '#a78bfa', '#fb7185', '#2dd4bf', '#f97316'];
const DIRS: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
const GRID_SIZE = 20;

interface BotState {
  socket: Socket;
  name: string;
  score: number;
  streaming: boolean;
  playing: boolean;
  snake: [number, number][];
  food: [number, number];
  direction: Direction;
}

const bots: BotState[] = [];
let joinedCount = 0;

console.log(`[LoadTest] Spawning ${botCount} bots into room ${roomId} on ${serverUrl}...`);

for (let i = 0; i < botCount; i++) {
  const socket = io(serverUrl, {
    transports: ['websocket'],
    reconnection: false,
  });

  const bot: BotState = {
    socket,
    name: `賓客Bot_${String(i + 1).padStart(3, '0')}`,
    score: 0,
    streaming: false,
    playing: false,
    snake: [
      [10, 10],
      [9, 10],
      [8, 10],
    ],
    food: [Math.floor(Math.random() * GRID_SIZE), Math.floor(Math.random() * GRID_SIZE)],
    direction: 'RIGHT',
  };

  socket.on('connect', () => {
    socket.emit(
      'player:join',
      {
        roomId,
        name: bot.name,
        color: COLORS[i % COLORS.length],
      },
      (res: PlayerJoinAck) => {
        if (res.ok) {
          joinedCount++;
          if (res.phase === 'PLAYING') bot.playing = true;
          if (joinedCount % 100 === 0 || joinedCount === botCount) {
            console.log(`[LoadTest] Joined: ${joinedCount}/${botCount}`);
          }
        }
      },
    );
  });

  socket.on('game:start', () => {
    bot.score = 0;
    bot.playing = true;
  });

  socket.on('game:finish', () => {
    bot.playing = false;
    bot.streaming = false;
  });

  socket.on('game:reset', () => {
    bot.playing = false;
    bot.streaming = false;
    bot.score = 0;
  });

  socket.on('stream:toggle', (data: { enabled: boolean }) => {
    bot.streaming = Boolean(data.enabled);
  });

  bots.push(bot);
}

// Simulate bots playing & scoring every 500ms
setInterval(() => {
  let activeStreams = 0;
  for (const bot of bots) {
    if (!bot.playing) continue;
    if (bot.streaming) activeStreams++;

    // Random score increments
    if (Math.random() < 0.25) {
      bot.score += 10;
      bot.socket.emit('player:score', { score: bot.score, alive: true });
    }
  }
  if (activeStreams > 0) {
    process.stdout.write(`\r[LoadTest] Active Top-3 streams: ${activeStreams} / ${joinedCount} bots   `);
  }
}, 500);

// Simulate Top-3 streaming at ~10 FPS (only bots with streaming=true send frames!)
setInterval(() => {
  for (const bot of bots) {
    if (!bot.playing || !bot.streaming) continue;

    if (Math.random() < 0.3) {
      bot.direction = DIRS[Math.floor(Math.random() * DIRS.length)];
    }
    const [hx, hy] = bot.snake[0];
    let nx = hx;
    let ny = hy;
    if (bot.direction === 'UP') ny = (hy - 1 + GRID_SIZE) % GRID_SIZE;
    if (bot.direction === 'DOWN') ny = (hy + 1) % GRID_SIZE;
    if (bot.direction === 'LEFT') nx = (hx - 1 + GRID_SIZE) % GRID_SIZE;
    if (bot.direction === 'RIGHT') nx = (hx + 1) % GRID_SIZE;

    bot.snake.unshift([nx, ny]);
    if (bot.snake.length > Math.min(25, 3 + Math.floor(bot.score / 20))) {
      bot.snake.pop();
    }

    bot.socket.emit('player:frame', {
      gridSize: GRID_SIZE,
      snake: bot.snake,
      food: bot.food,
      direction: bot.direction,
      score: bot.score,
      alive: true,
    });
  }
}, 100);

process.on('SIGINT', () => {
  console.log('\n[LoadTest] Disconnecting bots...');
  for (const bot of bots) bot.socket.disconnect();
  process.exit(0);
});
