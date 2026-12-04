import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TetrisCanvas } from '../components/TetrisCanvas';
import { soundFX } from '../game/sound';
import type { TetrisLiveFrame } from '../../../shared/types';

interface TetrisMobileProps {
  playerId: string;
  color: string;
  remainingSec: number;
  isStreaming: boolean;
  boardSize: number;
  onScoreChange: (score: number, alive: boolean) => void;
  onEmitFrame: (frame: Omit<TetrisLiveFrame, 'playerId' | 'ts'>) => void;
}

const COLS = 10;
const ROWS = 20;

const BASE_SHAPES: Record<number, [number, number][]> = {
  1: [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ],
  2: [
    [1, 0],
    [2, 0],
    [1, 1],
    [2, 1],
  ],
  3: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  4: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  5: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  6: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  7: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
};

function createShuffledBag(): number[] {
  const bag = [1, 2, 3, 4, 5, 6, 7];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function rotateCellsCW(pieceId: number, cells: [number, number][]): [number, number][] {
  if (pieceId === 2) return cells; // O piece does not rotate
  const n = pieceId === 1 ? 3 : 2;
  return cells.map(([x, y]) => [n - y, x]);
}

interface ActivePiece {
  id: number;
  x: number;
  y: number;
  cells: [number, number][];
}

interface TetrisState {
  grid: number[][];
  bag: number[];
  active: ActivePiece;
  nextPiece: number;
  score: number;
  lines: number;
  combo: number;
  alive: boolean;
  clearText: string;
  clearTextUntil: number;
  lastFallAt: number;
  lockStartAt: number | null;
}

interface GestureTracker {
  startX: number;
  startY: number;
  startTime: number;
  anchorX: number;
  anchorY: number;
  movedX: boolean;
  movedY: boolean;
}

function collides(
  grid: number[][],
  piece: ActivePiece,
  dx = 0,
  dy = 0,
  nextCells?: [number, number][],
): boolean {
  const cells = nextCells || piece.cells;
  for (const [cx, cy] of cells) {
    const nx = piece.x + cx + dx;
    const ny = piece.y + cy + dy;
    if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
    if (ny >= 0 && grid[ny][nx] !== 0) return true;
  }
  return false;
}

function getAbsoluteCells(piece: ActivePiece, dy = 0): [number, number][] {
  return piece.cells.map(([cx, cy]) => [piece.x + cx, piece.y + cy + dy]);
}

function computeGhostCells(grid: number[][], piece: ActivePiece): [number, number][] {
  let drop = 0;
  while (!collides(grid, piece, 0, drop + 1)) {
    drop++;
  }
  return getAbsoluteCells(piece, drop);
}

function encodeGrid(grid: number[][]): string {
  let out = '';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      out += grid[r][c];
    }
  }
  return out;
}

function pullNextFromBag(bag: number[]): number {
  if (bag.length === 0) {
    bag.push(...createShuffledBag());
  }
  return bag.pop()!;
}

function spawnPiece(id: number): ActivePiece {
  return {
    id,
    x: 3,
    y: id === 1 ? -1 : 0,
    cells: BASE_SHAPES[id].map(([x, y]) => [x, y] as [number, number]),
  };
}

function createInitialState(): TetrisState {
  const grid = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));
  const bag = createShuffledBag();
  const firstId = pullNextFromBag(bag);
  const nextId = pullNextFromBag(bag);
  return {
    grid,
    bag,
    active: spawnPiece(firstId),
    nextPiece: nextId,
    score: 0,
    lines: 0,
    combo: 0,
    alive: true,
    clearText: '',
    clearTextUntil: 0,
    lastFallAt: performance.now(),
    lockStartAt: null,
  };
}

function buildLiveFrame(st: TetrisState, playerId: string, nowMs = Date.now()): TetrisLiveFrame {
  return {
    gameType: 'tetris',
    playerId,
    grid: encodeGrid(st.grid),
    activeCells: getAbsoluteCells(st.active),
    activeColor: st.active.id,
    ghostCells: st.alive ? computeGhostCells(st.grid, st.active) : [],
    nextPiece: st.nextPiece,
    lines: st.lines,
    combo: st.combo,
    clearText: nowMs < st.clearTextUntil ? st.clearText : undefined,
    score: st.score,
    alive: st.alive,
    ts: nowMs,
  };
}

export const TetrisMobile: React.FC<TetrisMobileProps> = ({
  playerId,
  color,
  remainingSec,
  isStreaming,
  boardSize,
  onScoreChange,
  onEmitFrame,
}) => {
  const stateRef = useRef<TetrisState>(createInitialState());
  const [frame, setFrame] = useState<TetrisLiveFrame>(() =>
    buildLiveFrame(stateRef.current, playerId),
  );
  const [gestureFlash, setGestureFlash] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState<number>(() =>
    Math.min(
      boardSize,
      Math.max(240, (typeof window !== 'undefined' ? window.innerHeight : 700) - 245),
    ),
  );

  const lastSentScoreRef = useRef<{ score: number; alive: boolean }>({ score: -1, alive: true });
  const gestureRef = useRef<GestureTracker | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const triggerFlash = useCallback((icon: string) => {
    setGestureFlash(icon);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setGestureFlash(null), 240);
  }, []);

  useEffect(() => {
    const updateSize = () => {
      setCanvasSize(Math.min(boardSize, Math.max(240, window.innerHeight - 245)));
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [boardSize]);

  const syncScoreAndFrame = useCallback(() => {
    const st = stateRef.current;
    if (
      st.score !== lastSentScoreRef.current.score ||
      st.alive !== lastSentScoreRef.current.alive
    ) {
      lastSentScoreRef.current = { score: st.score, alive: st.alive };
      onScoreChange(st.score, st.alive);
    }
    setFrame(buildLiveFrame(st, playerId));
  }, [onScoreChange, playerId]);

  const lockActivePiece = useCallback(() => {
    const st = stateRef.current;
    const { active, grid } = st;
    let toppedOut = false;

    for (const [cx, cy] of active.cells) {
      const gx = active.x + cx;
      const gy = active.y + cy;
      if (gy < 0) {
        toppedOut = true;
      } else if (gy < ROWS && gx >= 0 && gx < COLS) {
        grid[gy][gx] = active.id;
      }
    }

    // Clear completed rows
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (grid[r].every((v) => v !== 0)) {
        grid.splice(r, 1);
        grid.unshift(Array<number>(COLS).fill(0));
        cleared++;
        r++;
      }
    }

    const nowMs = Date.now();
    if (cleared > 0) {
      st.lines += cleared;
      st.combo += 1;
      const basePts = cleared === 4 ? 900 : cleared === 3 ? 500 : cleared === 2 ? 300 : 100;
      const comboPts = st.combo > 1 ? (st.combo - 1) * 50 : 0;
      const gained = basePts + comboPts;
      st.score += gained;

      if (cleared === 4) {
        st.clearText = `🔥 TAPE-OUT! +${gained}`;
        soundFX.bonus();
        navigator.vibrate?.([22, 25, 22, 25, 35]);
      } else if (cleared === 3) {
        st.clearText = `⚡ TRIPLE +${gained}`;
        soundFX.bonus();
        navigator.vibrate?.([18, 20, 18]);
      } else if (cleared === 2) {
        st.clearText = `✨ DOUBLE +${gained}`;
        soundFX.eat(Math.min(5, st.combo + 1));
        navigator.vibrate?.(15);
      } else {
        st.clearText = st.combo > 1 ? `COMBO x${st.combo} +${gained}` : `CLEAR +${gained}`;
        soundFX.eat(Math.min(5, st.combo));
        navigator.vibrate?.(10);
      }
      st.clearTextUntil = nowMs + 1150;
    } else {
      st.combo = 0;
      soundFX.drop();
    }

    // Spawn next piece
    const nextActive = spawnPiece(st.nextPiece);
    st.nextPiece = pullNextFromBag(st.bag);
    st.active = nextActive;
    st.lockStartAt = null;
    st.lastFallAt = performance.now();

    if (toppedOut || collides(st.grid, nextActive, 0, 0)) {
      st.alive = false;
      soundFX.crash();
      navigator.vibrate?.(95);
    }

    syncScoreAndFrame();
  }, [syncScoreAndFrame]);

  const moveHorizontal = useCallback(
    (dir: -1 | 1) => {
      const st = stateRef.current;
      if (!st.alive) return;
      if (!collides(st.grid, st.active, dir, 0)) {
        st.active.x += dir;
        if (st.lockStartAt !== null && !collides(st.grid, st.active, 0, 1)) {
          st.lockStartAt = null;
        }
        syncScoreAndFrame();
      }
    },
    [syncScoreAndFrame],
  );

  const rotatePiece = useCallback(() => {
    const st = stateRef.current;
    if (!st.alive) return;
    const rotated = rotateCellsCW(st.active.id, st.active.cells);
    const kicks: [number, number][] = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [-2, 0],
      [2, 0],
      [0, -1],
    ];
    for (const [kx, ky] of kicks) {
      if (!collides(st.grid, st.active, kx, ky, rotated)) {
        st.active.x += kx;
        st.active.y += ky;
        st.active.cells = rotated;
        soundFX.rotate();
        navigator.vibrate?.(6);
        triggerFlash('🔄');
        syncScoreAndFrame();
        return;
      }
    }
  }, [syncScoreAndFrame, triggerFlash]);

  const softDrop = useCallback(() => {
    const st = stateRef.current;
    if (!st.alive) return;
    if (!collides(st.grid, st.active, 0, 1)) {
      st.active.y += 1;
      st.score += 1;
      st.lastFallAt = performance.now();
      st.lockStartAt = null;
      syncScoreAndFrame();
    } else {
      lockActivePiece();
    }
  }, [lockActivePiece, syncScoreAndFrame]);

  const hardDrop = useCallback(() => {
    const st = stateRef.current;
    if (!st.alive) return;
    let dropped = 0;
    while (!collides(st.grid, st.active, 0, 1)) {
      st.active.y += 1;
      dropped++;
    }
    st.score += dropped * 2;
    navigator.vibrate?.(14);
    triggerFlash('⏬');
    lockActivePiece();
  }, [lockActivePiece, triggerFlash]);

  // Gravity + lock-delay loop
  useEffect(() => {
    let rafId = 0;
    const tick = (now: number) => {
      const st = stateRef.current;
      if (st.alive) {
        const fallInterval = Math.max(170, 620 - st.lines * 18);
        const onGround = collides(st.grid, st.active, 0, 1);

        if (onGround) {
          if (st.lockStartAt === null) {
            st.lockStartAt = now;
          } else if (now - st.lockStartAt >= 360) {
            lockActivePiece();
          }
        } else {
          st.lockStartAt = null;
          if (now - st.lastFallAt >= fallInterval) {
            st.lastFallAt = now;
            st.active.y += 1;
            syncScoreAndFrame();
          }
        }

        if (st.clearText && Date.now() >= st.clearTextUntil) {
          st.clearText = '';
          syncScoreAndFrame();
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [lockActivePiece, syncScoreAndFrame]);

  // Top-3 live stream at ~12 FPS
  useEffect(() => {
    if (!isStreaming) return;
    const send = () => {
      const f = buildLiveFrame(stateRef.current, playerId);
      onEmitFrame({
        gameType: 'tetris',
        grid: f.grid,
        activeCells: f.activeCells,
        activeColor: f.activeColor,
        ghostCells: f.ghostCells,
        nextPiece: f.nextPiece,
        lines: f.lines,
        combo: f.combo,
        clearText: f.clearText,
        score: f.score,
        alive: f.alive,
      });
    };
    send();
    const id = window.setInterval(send, 85);
    return () => window.clearInterval(id);
  }, [isStreaming, onEmitFrame, playerId]);

  // Keyboard controls for desktop testing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!stateRef.current.alive) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        moveHorizontal(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        moveHorizontal(1);
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'w' ||
        e.key === 'W' ||
        e.key === 'x' ||
        e.key === 'X'
      ) {
        e.preventDefault();
        rotatePiece();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        softDrop();
      } else if (e.code === 'Space') {
        e.preventDefault();
        hardDrop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveHorizontal, rotatePiece, softDrop, hardDrop]);

  // Tap & Sweep Gesture Engine (anywhere in play area):
  // - Double tap -> Rotate clockwise
  // - Sweep left/right -> Directly track touch X-axis 1:1 by column
  // - Fast flick down -> Instant Hard Drop
  // - Steady drag down -> Continuous Soft Drop (still lets you slide left/right to tuck!)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (!stateRef.current.alive) return;
    const t = e.touches[0];
    gestureRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      startTime: performance.now(),
      anchorX: t.clientX,
      anchorY: t.clientY,
      movedX: false,
      movedY: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g || !stateRef.current.alive) return;
    const t = e.touches[0];
    const now = performance.now();

    // 1. Direct X-axis tracking (column-width step feels 1:1 with the 10-col board)
    const stepX = Math.max(20, (canvasSize * 0.58) / COLS);
    while (Math.abs(t.clientX - g.anchorX) >= stepX) {
      const dir: -1 | 1 = t.clientX > g.anchorX ? 1 : -1;
      moveHorizontal(dir);
      g.anchorX += dir * stepX;
      g.movedX = true;
    }

    // 2. Steady downward drag -> Soft Drop (wait 135ms first so quick downward flicks cleanly Hard Drop)
    const elapsed = now - g.startTime;
    const stepY = 22;
    const totalDx = Math.abs(t.clientX - g.startX);
    const totalDy = t.clientY - g.startY;
    if (elapsed >= 135 && totalDy > 24 && (g.movedY || totalDy > totalDx * 1.15)) {
      while (t.clientY - g.anchorY >= stepY) {
        softDrop();
        g.anchorY += stepY;
        g.movedY = true;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || !stateRef.current.alive) return;

    const t = e.changedTouches[0];
    const now = performance.now();
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;
    const dist = Math.hypot(dx, dy);
    const duration = now - g.startTime;

    // 1. Quick downward flick -> Hard Drop
    if (!g.movedX && !g.movedY && dy >= 42 && duration < 260 && dy > Math.abs(dx) * 1.4) {
      hardDrop();
      return;
    }

    // 2. Single Tap -> Rotate clockwise
    if (!g.movedX && !g.movedY && dist < 14 && duration < 220) {
      rotatePiece();
    }
  };

  return (
    <div
      className="mobile-play-area"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div className="mobile-hud">
        <div className="hud-item">
          <span className="hud-label">分數</span>
          <strong className="hud-value" style={{ color: 'var(--gold)' }}>
            {frame.score}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">消除 / 連擊</span>
          <strong
            className="hud-value"
            style={{ fontSize: '1.05rem', color: frame.combo > 1 ? '#fb7185' : '#38bdf8' }}
          >
            {frame.lines} 排{frame.combo > 1 ? ` 🔥x${frame.combo}` : ''}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">剩餘時間</span>
          <strong
            className="hud-value"
            style={{ color: remainingSec <= 10 ? '#f87171' : 'var(--text)' }}
          >
            {remainingSec}s
          </strong>
        </div>
      </div>

      {isStreaming && (
        <div className="stream-banner">🔴 你目前是前三名！畫面正在大螢幕實況中</div>
      )}

      <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
        <TetrisCanvas frame={frame} color={color} size={canvasSize} />
        {gestureFlash && <div className="swipe-flash">{gestureFlash}</div>}
      </div>

      {frame.alive ? (
        <div className="swipe-pad">
          <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'rgba(255,255,255,0.82)' }}>
            👆 點擊旋轉 · ↔️ 左右滑動平移
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
            👇 慢拉向下加速（可微調卡位） · 快速下甩直接硬降 ⏬
          </div>
        </div>
      ) : (
        <div
          className="swipe-pad"
          style={{
            borderColor: 'rgba(239,68,68,0.5)',
            background: 'rgba(239,68,68,0.12)',
          }}
        >
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fca5a5' }}>💀 GAME OVER</div>
          <div style={{ fontSize: '0.88rem' }}>
            消除 {frame.lines} 排 · 最終分數：
            <strong style={{ color: 'var(--gold)' }}>{frame.score} 分</strong>
          </div>
        </div>
      )}
    </div>
  );
};
