import React, { useEffect, useRef, useState } from 'react';
import { DodgeCanvas } from '../components/DodgeCanvas';
import { soundFX } from '../game/sound';
import type { DodgeLiveFrame } from '../../../shared/types';

interface DodgeMobileProps {
  playerId: string;
  color: string;
  remainingSec: number;
  isStreaming: boolean;
  boardSize: number;
  onScoreChange: (score: number, alive: boolean) => void;
  onEmitFrame: (frame: Omit<DodgeLiveFrame, 'playerId' | 'ts'>) => void;
}

interface Hazard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export const DodgeMobile: React.FC<DodgeMobileProps> = ({
  playerId,
  color,
  remainingSec,
  isStreaming,
  boardSize,
  onScoreChange,
  onEmitFrame,
}) => {
  const stateRef = useRef({
    px: 50,
    py: 50,
    hazards: [] as Hazard[],
    orbs: [[25 + Math.random() * 50, 25 + Math.random() * 50]] as [number, number][],
    score: 0,
    alive: true,
    elapsed: 0,
    lastScoreTick: 0,
    lastSpawn: 0,
    orbsCollected: 0,
    slowMoUntil: 0,
    shield: false,
  });

  const [frame, setFrame] = useState<DodgeLiveFrame>(() => ({
    gameType: 'dodge',
    playerId,
    player: [50, 50],
    hazards: [],
    orbs: [[50, 30]],
    score: 0,
    alive: true,
    ts: Date.now(),
  }));

  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const lastSentScoreRef = useRef<{ score: number; alive: boolean }>({ score: -1, alive: true });

  // Keyboard support for desktop testing
  useEffect(() => {
    const down = (e: KeyboardEvent) => keysRef.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Main 60fps loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;

      if (st.alive) {
        st.elapsed += dt;

        // Keyboard movement
        const kSpeed = 52 * dt;
        if (keysRef.current.has('arrowleft') || keysRef.current.has('a')) st.px -= kSpeed;
        if (keysRef.current.has('arrowright') || keysRef.current.has('d')) st.px += kSpeed;
        if (keysRef.current.has('arrowup') || keysRef.current.has('w')) st.py -= kSpeed;
        if (keysRef.current.has('arrowdown') || keysRef.current.has('s')) st.py += kSpeed;
        st.px = Math.max(4, Math.min(96, st.px));
        st.py = Math.max(4, Math.min(96, st.py));

        // Survival points (+5 every second)
        if (st.elapsed - st.lastScoreTick >= 1) {
          st.lastScoreTick = st.elapsed;
          st.score += 5;
        }

        // Spawn hazards faster & in bursts as time goes on (harder!)
        const spawnInterval = Math.max(0.13, 0.46 - st.elapsed * 0.0085);
        if (st.elapsed - st.lastSpawn >= spawnInterval) {
          st.lastSpawn = st.elapsed;
          const burstCount = st.elapsed > 35 ? 3 : st.elapsed > 14 ? 2 : 1;
          for (let b = 0; b < burstCount; b++) {
            const edge = Math.floor(Math.random() * 4);
            let x = 0;
            let y = 0;
            if (edge === 0) {
              x = Math.random() * 100;
              y = -4;
            } else if (edge === 1) {
              x = 104;
              y = Math.random() * 100;
            } else if (edge === 2) {
              x = Math.random() * 100;
              y = 104;
            } else {
              x = -4;
              y = Math.random() * 100;
            }
            const isSniper = Math.random() < 0.25;
            const angle =
              Math.atan2(st.py - y, st.px - x) + (isSniper ? 0 : (Math.random() - 0.5) * 0.4);
            const baseSpd = 32 + Math.min(40, st.elapsed * 1.15) + Math.random() * 12;
            const spd = isSniper ? baseSpd * 1.28 : baseSpd;
            st.hazards.push({
              x,
              y,
              vx: Math.cos(angle) * spd,
              vy: Math.sin(angle) * spd,
              r: isSniper ? 2.5 : 2.6 + Math.random() * 1.8,
            });
          }
        }

        const isSlowMo = Date.now() < st.slowMoUntil;
        const hazardTimeScale = isSlowMo ? 0.32 : 1;

        // Move hazards & check collision
        const nextHazards: Hazard[] = [];
        for (const h of st.hazards) {
          h.x += h.vx * dt * hazardTimeScale;
          h.y += h.vy * dt * hazardTimeScale;
          if (h.x < -10 || h.x > 110 || h.y < -10 || h.y > 110) continue;

          const dist = Math.hypot(h.x - st.px, h.y - st.py);
          if (dist < h.r + 2.8) {
            if (st.shield) {
              // HyperEngine Shield absorbs the P0 Bug & awards +30!
              st.shield = false;
              st.score += 30;
              soundFX.bonus();
              navigator.vibrate?.([20, 20, 20]);
              continue;
            }
            st.alive = false;
            soundFX.crash();
            navigator.vibrate?.(90);
          }
          nextHazards.push(h);
        }
        st.hazards = nextHazards;

        // Collect energy orbs (every 3 orbs triggers MiraVision 144Hz Slow-Mo + HyperEngine Shield!)
        for (let i = st.orbs.length - 1; i >= 0; i--) {
          const [ox, oy] = st.orbs[i];
          if (Math.hypot(ox - st.px, oy - st.py) < 5.5) {
            st.score += 20;
            st.orbsCollected += 1;
            if (st.orbsCollected % 3 === 0) {
              st.slowMoUntil = Date.now() + 2000;
              st.shield = true;
              soundFX.bonus();
              navigator.vibrate?.([15, 25, 15]);
            } else {
              soundFX.eat(2);
              navigator.vibrate?.(12);
            }
            st.orbs[i] = [10 + Math.random() * 80, 10 + Math.random() * 80];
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
        gameType: 'dodge',
        playerId,
        player: [Math.round(st.px * 10) / 10, Math.round(st.py * 10) / 10],
        hazards: st.hazards.map((h) => [
          Math.round(h.x * 10) / 10,
          Math.round(h.y * 10) / 10,
          Math.round(h.r * 10) / 10,
        ]),
        orbs: st.orbs.map(([ox, oy]) => [Math.round(ox), Math.round(oy)]),
        slowMo: Date.now() < st.slowMoUntil,
        shield: st.shield,
        score: st.score,
        alive: st.alive,
        ts: Date.now(),
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [playerId, onScoreChange]);

  // Stream Top-3 live frame at ~12 FPS
  useEffect(() => {
    if (!isStreaming) return;
    const id = window.setInterval(() => {
      const st = stateRef.current;
      onEmitFrame({
        gameType: 'dodge',
        player: [Math.round(st.px * 10) / 10, Math.round(st.py * 10) / 10],
        hazards: st.hazards.slice(0, 28).map((h) => [
          Math.round(h.x * 10) / 10,
          Math.round(h.y * 10) / 10,
          Math.round(h.r * 10) / 10,
        ]),
        orbs: st.orbs.map(([ox, oy]) => [Math.round(ox), Math.round(oy)]),
        slowMo: Date.now() < st.slowMoUntil,
        shield: st.shield,
        score: st.score,
        alive: st.alive,
      });
    }, 85);
    return () => window.clearInterval(id);
  }, [isStreaming, onEmitFrame]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    dragRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!dragRef.current || !stateRef.current.alive) return;
    const t = e.touches[0];
    const dx = ((t.clientX - dragRef.current.x) / boardSize) * 115;
    const dy = ((t.clientY - dragRef.current.y) / boardSize) * 115;
    dragRef.current = { x: t.clientX, y: t.clientY };
    stateRef.current.px = Math.max(4, Math.min(96, stateRef.current.px + dx));
    stateRef.current.py = Math.max(4, Math.min(96, stateRef.current.py + dy));
  };

  const handleTouchEnd = () => {
    dragRef.current = null;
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
          <span className="hud-label">狀態</span>
          <strong className="hud-value" style={{ fontSize: '0.95rem', color: frame.alive ? '#86efac' : '#fca5a5' }}>
            {frame.alive ? '存活中 ⚡' : '💀 陣亡'}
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
        <DodgeCanvas frame={frame} color={color} size={boardSize} />
      </div>

      {frame.alive ? (
        <div className="swipe-pad">
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>
            👆 手指在螢幕任意處拖曳閃避
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
            🟡 天璣算力核心 +20 · 🔴 撞到 P0 Bug 即 Game Over
          </div>
        </div>
      ) : (
        <div
          className="swipe-pad"
          style={{ borderColor: 'rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.12)' }}
        >
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fca5a5' }}>💀 GAME OVER</div>
          <div style={{ fontSize: '0.88rem' }}>
            最終分數：<strong style={{ color: 'var(--gold)' }}>{frame.score} 分</strong>
          </div>
        </div>
      )}
    </div>
  );
};
