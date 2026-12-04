import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlappyCanvas } from '../components/FlappyCanvas';
import { soundFX } from '../game/sound';
import type { FlappyLiveFrame } from '../../../shared/types';

interface FlappyMobileProps {
  playerId: string;
  color: string;
  remainingSec: number;
  isStreaming: boolean;
  boardSize: number;
  onScoreChange: (score: number, alive: boolean) => void;
  onEmitFrame: (frame: Omit<FlappyLiveFrame, 'playerId' | 'ts'>) => void;
}

interface PipeObj {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

interface PickupObj {
  x: number;
  y: number;
  kind: number; // 0 = MTK Gold Coin (+25), 1 = Wi-Fi 7 Turbo (+40 + 3s invincible)
}

const BIRD_X = 26;
const GRAVITY = 132;
const FLAP_VY = -43;
const MAX_FALL_VY = 64;
const PIPE_WIDTH = 11;
const PIPE_SPACING = 46;
const GROUND_Y = 92;

export const FlappyMobile: React.FC<FlappyMobileProps> = ({
  playerId,
  color,
  remainingSec,
  isStreaming,
  boardSize,
  onScoreChange,
  onEmitFrame,
}) => {
  const stateRef = useRef({
    birdY: 46,
    birdVy: 0,
    started: false,
    pipes: [] as PipeObj[],
    pickups: [] as PickupObj[],
    lastGapY: 48,
    pipesCleared: 0,
    score: 0,
    alive: true,
    shield: true,
    invincibleUntil: 0,
    turboUntil: 0,
    elapsed: 0,
  });

  const [frame, setFrame] = useState<FlappyLiveFrame>(() => ({
    gameType: 'flappy',
    playerId,
    birdY: 46,
    birdVy: 0,
    pipes: [],
    pickups: [],
    turbo: false,
    shield: true,
    invincible: false,
    ready: true,
    pipesCleared: 0,
    score: 0,
    alive: true,
    ts: Date.now(),
  }));

  const lastSentScoreRef = useRef<{ score: number; alive: boolean }>({ score: -1, alive: true });
  const lastFlapAtRef = useRef<number>(0);

  const spawnPipeAt = (xPos: number) => {
    const st = stateRef.current;
    const gapH = Math.max(22, 29.5 - st.pipesCleared * 0.25);
    const minY = 16 + gapH / 2;
    const maxY = GROUND_Y - 14 - gapH / 2;
    const rawTarget = st.lastGapY + (Math.random() - 0.5) * 44;
    const gapY = Math.max(minY, Math.min(maxY, rawTarget));
    st.lastGapY = gapY;

    st.pipes.push({
      x: xPos,
      gapY,
      gapH,
      passed: false,
    });

    // Spawn MTK Coin or Wi-Fi 7 Turbo Orb inside or near the gap
    const roll = Math.random();
    if (roll < 0.16) {
      st.pickups.push({
        x: xPos,
        y: gapY + (Math.random() - 0.5) * (gapH * 0.35),
        kind: 1, // Wi-Fi 7 Turbo
      });
    } else if (roll < 0.72) {
      st.pickups.push({
        x: xPos + (Math.random() < 0.45 ? PIPE_SPACING * 0.5 : 0),
        y: gapY + (Math.random() - 0.5) * (gapH * 0.45),
        kind: 0, // MTK Gold Coin
      });
    }
  };

  const triggerFlap = useCallback(() => {
    const st = stateRef.current;
    if (!st.alive) return;
    const now = performance.now();
    // Tiny debounce so duplicate pointer/touch events don't double-fire
    if (now - lastFlapAtRef.current < 55) return;
    lastFlapAtRef.current = now;

    if (!st.started) {
      st.started = true;
      st.pipes = [];
      st.pickups = [];
      spawnPipeAt(108);
      spawnPipeAt(108 + PIPE_SPACING);
    }

    st.birdVy = FLAP_VY;
    soundFX.flap();
    navigator.vibrate?.(8);
  }, []);

  // Keyboard support (Space / ArrowUp / W) for desktop testing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerFlap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerFlap]);

  // Main 60 FPS simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;
      const nowMs = Date.now();
      const turboActive = nowMs < st.turboUntil;
      const invActive = turboActive || nowMs < st.invincibleUntil;

      if (st.alive) {
        if (!st.started) {
          // Gentle hover before first tap
          st.elapsed += dt;
          st.birdY = 46 + Math.sin(st.elapsed * 5.2) * 3.2;
          st.birdVy = Math.cos(st.elapsed * 5.2) * 8;
        } else {
          st.elapsed += dt;

          // Bird vertical physics
          st.birdVy = Math.min(MAX_FALL_VY, st.birdVy + GRAVITY * dt);
          st.birdY += st.birdVy * dt;

          // Gentle ceiling clamp
          if (st.birdY < 4.5) {
            st.birdY = 4.5;
            if (st.birdVy < 0) st.birdVy = 0;
          }

          // Horizontal scroll speed ramps with elapsed time & Wi-Fi 7 Turbo
          const baseSpeed = Math.min(43, 28 + st.elapsed * 0.28);
          const scrollSpeed = turboActive ? baseSpeed * 1.42 : baseSpeed;

          // Move pipes & score cleared towers
          for (const p of st.pipes) {
            p.x -= scrollSpeed * dt;
            if (!p.passed && p.x + PIPE_WIDTH / 2 < BIRD_X) {
              p.passed = true;
              st.pipesCleared += 1;
              st.score += turboActive ? 30 : 15;
              soundFX.eat(Math.min(5, Math.floor(st.pipesCleared / 4) + 1));
            }
          }
          st.pipes = st.pipes.filter((p) => p.x > -14);

          // Spawn next pipe when rightmost is far enough left
          const rightmost = st.pipes.reduce((mx, p) => Math.max(mx, p.x), 0);
          if (st.pipes.length === 0 || rightmost < 110 - PIPE_SPACING) {
            spawnPipeAt(Math.max(108, rightmost + PIPE_SPACING));
          }

          // Move & collect pickups
          const nextPickups: PickupObj[] = [];
          for (const u of st.pickups) {
            u.x -= scrollSpeed * dt;
            if (u.x < -10) continue;
            if (Math.hypot(u.x - BIRD_X, u.y - st.birdY) < 6.8) {
              if (u.kind === 1) {
                st.score += 40;
                st.turboUntil = nowMs + 3000;
                st.shield = true; // Wi-Fi 7 Turbo also recharges HyperEngine Shield!
                soundFX.bonus();
                navigator.vibrate?.([18, 25, 18]);
              } else {
                st.score += 25;
                soundFX.eat(3);
                navigator.vibrate?.(12);
              }
              continue;
            }
            nextPickups.push(u);
          }
          st.pickups = nextPickups;

          // Collision detection (Ground + Pipes)
          const birdR = 3.1;
          let hit = false;

          if (st.birdY + birdR >= GROUND_Y) {
            hit = true;
            st.birdY = GROUND_Y - birdR;
          }

          if (!hit && !invActive) {
            for (const p of st.pipes) {
              const withinX =
                BIRD_X + birdR > p.x - PIPE_WIDTH / 2 + 0.8 &&
                BIRD_X - birdR < p.x + PIPE_WIDTH / 2 - 0.8;
              if (withinX) {
                const topEdge = p.gapY - p.gapH / 2;
                const botEdge = p.gapY + p.gapH / 2;
                if (st.birdY - birdR < topEdge || st.birdY + birdR > botEdge) {
                  hit = true;
                  break;
                }
              }
            }
          }

          if (hit) {
            if (invActive) {
              // Bounce safely off the floor while invincible/turbo
              st.birdVy = FLAP_VY * 0.85;
            } else if (st.shield) {
              // HyperEngine Shield absorbs 1 crash!
              st.shield = false;
              st.invincibleUntil = nowMs + 1350;
              st.birdVy = FLAP_VY * 0.9;
              soundFX.crash();
              navigator.vibrate?.([40, 30, 40]);
            } else {
              st.alive = false;
              soundFX.crash();
              navigator.vibrate?.(95);
            }
          }
        }

        if (
          st.score !== lastSentScoreRef.current.score ||
          st.alive !== lastSentScoreRef.current.alive
        ) {
          lastSentScoreRef.current = { score: st.score, alive: st.alive };
          onScoreChange(st.score, st.alive);
        }
      }

      setFrame({
        gameType: 'flappy',
        playerId,
        birdY: Math.round(st.birdY * 10) / 10,
        birdVy: Math.round(st.birdVy * 10) / 10,
        pipes: st.pipes.map((p) => [
          Math.round(p.x * 10) / 10,
          Math.round(p.gapY * 10) / 10,
          Math.round(p.gapH * 10) / 10,
        ]),
        pickups: st.pickups.map((u) => [
          Math.round(u.x * 10) / 10,
          Math.round(u.y * 10) / 10,
          u.kind,
        ]),
        turbo: turboActive,
        shield: st.shield,
        invincible: invActive,
        ready: !st.started,
        pipesCleared: st.pipesCleared,
        score: st.score,
        alive: st.alive,
        ts: nowMs,
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [playerId, onScoreChange]);

  // Top-3 live stream at ~12 FPS
  useEffect(() => {
    if (!isStreaming) return;
    const id = window.setInterval(() => {
      const st = stateRef.current;
      const nowMs = Date.now();
      const turboActive = nowMs < st.turboUntil;
      onEmitFrame({
        gameType: 'flappy',
        birdY: Math.round(st.birdY * 10) / 10,
        birdVy: Math.round(st.birdVy * 10) / 10,
        pipes: st.pipes.slice(0, 5).map((p) => [
          Math.round(p.x * 10) / 10,
          Math.round(p.gapY * 10) / 10,
          Math.round(p.gapH * 10) / 10,
        ]),
        pickups: st.pickups.slice(0, 6).map((u) => [
          Math.round(u.x * 10) / 10,
          Math.round(u.y * 10) / 10,
          u.kind,
        ]),
        turbo: turboActive,
        shield: st.shield,
        invincible: turboActive || nowMs < st.invincibleUntil,
        ready: !st.started,
        pipesCleared: st.pipesCleared,
        score: st.score,
        alive: st.alive,
      });
    }, 85);
    return () => window.clearInterval(id);
  }, [isStreaming, onEmitFrame]);

  return (
    <div
      className="mobile-play-area"
      onPointerDown={(e) => {
        e.preventDefault();
        triggerFlap();
      }}
    >
      <div className="mobile-hud">
        <div className="hud-item">
          <span className="hud-label">分數</span>
          <strong className="hud-value" style={{ color: 'var(--gold)' }}>
            {frame.score}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">狀態</span>
          <strong
            className="hud-value"
            style={{
              fontSize: '0.92rem',
              color: !frame.alive
                ? '#fca5a5'
                : frame.turbo
                  ? '#22d3ee'
                  : frame.shield
                    ? '#86efac'
                    : '#fbbf24',
            }}
          >
            {!frame.alive
              ? '💀 墜毀'
              : frame.turbo
                ? '⚡ Wi-Fi 7'
                : frame.shield
                  ? '🛡️ 護盾中'
                  : '🐦 衝刺中'}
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

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <FlappyCanvas frame={frame} color={color} size={boardSize} />
      </div>

      {frame.alive ? (
        <div className="swipe-pad">
          <div style={{ fontSize: '1rem', fontWeight: 800, color: 'rgba(255,255,255,0.8)' }}>
            👆 單指點擊螢幕任意處拍翅飛翔
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
            🏭 晶圓塔 +15 · 🪙 MTK 金幣 +25 · ⚡ Wi-Fi 7 渦輪無敵 + 補護盾
          </div>
        </div>
      ) : (
        <div
          className="swipe-pad"
          style={{ borderColor: 'rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.12)' }}
        >
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fca5a5' }}>💀 GAME OVER</div>
          <div style={{ fontSize: '0.88rem' }}>
            飛越 {frame.pipesCleared} 座晶圓塔 · 最終分數：
            <strong style={{ color: 'var(--gold)' }}>{frame.score} 分</strong>
          </div>
        </div>
      )}
    </div>
  );
};
