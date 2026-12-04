import type { Direction, SnakeLiveFrame } from '../../../shared/types';

export const GRID_SIZE = 20;

export type SnakeTickEvent = 'none' | 'move' | 'eat' | 'eat_bonus' | 'crash' | 'respawn';

export interface SnakeState {
  gridSize: number;
  snake: [number, number][];
  direction: Direction;
  dirQueue: Direction[];
  food: [number, number];
  bonusFood: [number, number] | null;
  bonusExpiresAt: number;
  nextBonusCheckAt: number;
  /** Pair of 5G Warp Portals */
  portals: [[number, number], [number, number]];
  /** All-Big-Core Overclock expiry timestamp (wall-wrap + 2x score) */
  overclockUntil: number;
  score: number;
  combo: number;
  lastEatAt: number;
  alive: boolean;
  respawnAt: number;
  invincibleUntil: number;
  crashes: number;
}

const OPPOSITE: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

function spawnFreeCell(
  gridSize: number,
  snake: [number, number][],
  extraBlocked?: [number, number] | null,
): [number, number] {
  const occupied = new Set(snake.map(([x, y]) => `${x},${y}`));
  if (extraBlocked) {
    occupied.add(`${extraBlocked[0]},${extraBlocked[1]}`);
  }
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(Math.random() * gridSize);
    const y = Math.floor(Math.random() * gridSize);
    if (!occupied.has(`${x},${y}`)) return [x, y];
  }
  // Fallback scan
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (!occupied.has(`${x},${y}`)) return [x, y];
    }
  }
  return [0, 0];
}

export function createInitialSnakeState(now = Date.now()): SnakeState {
  const snake: [number, number][] = [
    [10, 10],
    [9, 10],
    [8, 10],
  ];
  const food = spawnFreeCell(GRID_SIZE, snake);
  const p1 = spawnFreeCell(GRID_SIZE, snake, food);
  const p2 = spawnFreeCell(GRID_SIZE, [...snake, p1], food);
  return {
    gridSize: GRID_SIZE,
    snake,
    direction: 'RIGHT',
    dirQueue: [],
    food,
    bonusFood: null,
    bonusExpiresAt: 0,
    nextBonusCheckAt: now + 6000,
    portals: [p1, p2],
    overclockUntil: 0,
    score: 0,
    combo: 1,
    lastEatAt: 0,
    alive: true,
    respawnAt: 0,
    invincibleUntil: 0,
    crashes: 0,
  };
}

export function queueDirection(state: SnakeState, nextDir: Direction): void {
  if (!state.alive) return;
  const lastDir =
    state.dirQueue.length > 0 ? state.dirQueue[state.dirQueue.length - 1] : state.direction;
  if (nextDir === lastDir || nextDir === OPPOSITE[lastDir]) return;
  if (state.dirQueue.length < 2) {
    state.dirQueue.push(nextDir);
  } else {
    state.dirQueue[1] = nextDir;
  }
}

export function getTickIntervalMs(score: number): number {
  const reduction = Math.floor(score / 40) * 3;
  return Math.max(92, 152 - reduction);
}

export function stepSnake(state: SnakeState, now = Date.now()): SnakeTickEvent {
  // Game Over — no respawn
  if (!state.alive) {
    return 'none';
  }

  // Expire combo if > 3.8s since last eat
  if (state.combo > 1 && now - state.lastEatAt > 3800) {
    state.combo = 1;
  }

  // Manage bonus gold item lifecycle
  if (state.bonusFood && now >= state.bonusExpiresAt) {
    state.bonusFood = null;
    state.nextBonusCheckAt = now + 8000;
  } else if (!state.bonusFood && now >= state.nextBonusCheckAt) {
    state.bonusFood = spawnFreeCell(state.gridSize, state.snake, state.food);
    state.bonusExpiresAt = now + 6500;
  }

  // Consume next buffered direction
  if (state.dirQueue.length > 0) {
    state.direction = state.dirQueue.shift()!;
  }

  const [hx, hy] = state.snake[0];
  let nx = hx;
  let ny = hy;
  if (state.direction === 'UP') ny -= 1;
  if (state.direction === 'DOWN') ny += 1;
  if (state.direction === 'LEFT') nx -= 1;
  if (state.direction === 'RIGHT') nx += 1;

  const isOverclock = now < state.overclockUntil;
  const isInvincible = now < state.invincibleUntil;

  // Wall collision check — All-Big-Core Overclock allows wall-wrapping!
  const hitWall = nx < 0 || nx >= state.gridSize || ny < 0 || ny >= state.gridSize;
  if (hitWall) {
    if (isInvincible || isOverclock) {
      nx = (nx + state.gridSize) % state.gridSize;
      ny = (ny + state.gridSize) % state.gridSize;
    } else {
      triggerCrash(state, now);
      return 'crash';
    }
  }

  // 5G Warp Portal teleportation!
  let warped = false;
  const [p1, p2] = state.portals;
  if (nx === p1[0] && ny === p1[1]) {
    nx = p2[0];
    ny = p2[1];
    warped = true;
  } else if (nx === p2[0] && ny === p2[1]) {
    nx = p1[0];
    ny = p1[1];
    warped = true;
  }

  if (warped) {
    state.score += isOverclock ? 50 : 25;
    const np1 = spawnFreeCell(state.gridSize, state.snake, state.food);
    const np2 = spawnFreeCell(state.gridSize, [...state.snake, np1], state.food);
    state.portals = [np1, np2];
  }

  const ateFood = nx === state.food[0] && ny === state.food[1];
  const ateBonus =
    state.bonusFood !== null && nx === state.bonusFood[0] && ny === state.bonusFood[1];

  // Self collision check (ignore tail tip when not growing)
  const bodyCheckLen = ateFood || ateBonus ? state.snake.length : state.snake.length - 1;
  if (!isInvincible) {
    for (let i = 0; i < bodyCheckLen; i++) {
      if (state.snake[i][0] === nx && state.snake[i][1] === ny) {
        triggerCrash(state, now);
        return 'crash';
      }
    }
  }

  // Advance snake
  state.snake.unshift([nx, ny]);
  if (!ateFood && !ateBonus) {
    state.snake.pop();
    return warped ? 'eat' : 'move';
  }

  // Update combo
  if (now - state.lastEatAt <= 3800 && state.lastEatAt > 0) {
    state.combo = Math.min(5, state.combo + 1);
  } else {
    state.combo = 1;
  }
  state.lastEatAt = now;

  const mult = isOverclock ? 2 : 1;

  if (ateBonus) {
    state.score += 50 * state.combo * mult;
    state.overclockUntil = now + 5000; // 5s All-Big-Core Overclock!
    state.bonusFood = null;
    state.nextBonusCheckAt = now + 8500;
    return 'eat_bonus';
  }

  state.score += 10 * state.combo * mult;
  state.food = spawnFreeCell(state.gridSize, state.snake, state.bonusFood);
  return 'eat';
}

function triggerCrash(state: SnakeState, _now: number): void {
  state.alive = false;
  state.crashes += 1;
  state.combo = 1;
  state.respawnAt = 0;
}

export function toLiveFrame(
  state: SnakeState,
  playerId: string,
  now = Date.now(),
): SnakeLiveFrame {
  return {
    gameType: 'snake',
    playerId,
    gridSize: state.gridSize,
    snake: state.snake,
    food: state.food,
    bonusFood: state.bonusFood,
    portals: state.portals,
    overclock: now < state.overclockUntil,
    direction: state.direction,
    score: state.score,
    combo: state.combo,
    alive: state.alive,
    invincible: now < state.invincibleUntil,
    ts: now,
  };
}
