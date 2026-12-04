import React, { useEffect, useRef, useState } from 'react';
import { GalaxianCanvas } from '../components/GalaxianCanvas';
import { soundFX } from '../game/sound';
import type { GalaxianLiveFrame } from '../../../shared/types';

interface GalaxianMobileProps {
  playerId: string;
  color: string;
  remainingSec: number;
  isStreaming: boolean;
  boardSize: number;
  onScoreChange: (score: number, alive: boolean) => void;
  onEmitFrame: (frame: Omit<GalaxianLiveFrame, 'playerId' | 'ts'>) => void;
}

interface Enemy {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  kind: number; // 0=grunt(20pts), 1=diver(40pts), 2=boss(80pts)
  diving: boolean;
  vx: number;
  vy: number;
}

function createWave(wave: number): Enemy[] {
  const enemies: Enemy[] = [];
  const rows = 4;
  const cols = 6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bx = 18 + c * 12.8;
      const by = 14 + r * 9.5;
      const kind = r === 0 ? 2 : r === 1 ? 1 : 0;
      enemies.push({
        x: bx,
        y: by,
        baseX: bx,
        baseY: by,
        kind,
        diving: false,
        vx: 0,
        vy: 0,
      });
    }
  }
  void wave;
  return enemies;
}

export const GalaxianMobile: React.FC<GalaxianMobileProps> = ({
  playerId,
  color,
  remainingSec,
  isStreaming,
  boardSize,
  onScoreChange,
  onEmitFrame,
}) => {
  const stateRef = useRef({
    shipX: 50,
    bullets: [] as [number, number][],
    enemyBullets: [] as [number, number][],
    enemies: createWave(1),
    formationDir: 1,
    formationOffset: 0,
    score: 0,
    hp: 3,
    wave: 1,
    alive: true,
    elapsed: 0,
    lastShot: 0,
    lastDive: 0,
    lastEnemyFire: 0,
  });

  const [frame, setFrame] = useState<GalaxianLiveFrame>(() => ({
    gameType: 'galaxian',
    playerId,
    shipX: 50,
    bullets: [],
    enemyBullets: [],
    enemies: [],
    score: 0,
    hp: 3,
    wave: 1,
    alive: true,
    ts: Date.now(),
  }));

  const keysRef = useRef<Set<string>>(new Set());
  const dragXRef = useRef<number | null>(null);
  const lastSentScoreRef = useRef<{ score: number; alive: boolean }>({ score: -1, alive: true });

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
        if (keysRef.current.has('arrowleft') || keysRef.current.has('a')) {
          st.shipX -= 64 * dt;
        }
        if (keysRef.current.has('arrowright') || keysRef.current.has('d')) {
          st.shipX += 64 * dt;
        }
        st.shipX = Math.max(7, Math.min(93, st.shipX));

        // Auto-fire laser every 0.24s
        if (st.elapsed - st.lastShot >= 0.24) {
          st.lastShot = st.elapsed;
          st.bullets.push([st.shipX, 84]);
        }

        // Move player bullets
        st.bullets = st.bullets
          .map(([bx, by]): [number, number] => [bx, by - 95 * dt])
          .filter(([, by]) => by > -4);

        // Move formation sway
        const swaySpeed = 12 + st.wave * 3;
        st.formationOffset += st.formationDir * swaySpeed * dt;
        if (st.formationOffset > 10) st.formationDir = -1;
        if (st.formationOffset < -10) st.formationDir = 1;

        // Trigger a Galaxian diving attack periodically
        const diveCooldown = Math.max(0.7, 1.8 - st.wave * 0.18);
        if (st.elapsed - st.lastDive >= diveCooldown && st.enemies.length > 0) {
          st.lastDive = st.elapsed;
          const candidates = st.enemies.filter((e) => !e.diving);
          if (candidates.length > 0) {
            const diver = candidates[Math.floor(Math.random() * candidates.length)];
            diver.diving = true;
            const dx = st.shipX - diver.x;
            diver.vx = Math.max(-28, Math.min(28, dx * 0.7));
            diver.vy = 32 + st.wave * 4;
          }
        }

        // Enemy fire
        const fireCooldown = Math.max(0.55, 1.35 - st.wave * 0.14);
        if (st.elapsed - st.lastEnemyFire >= fireCooldown && st.enemies.length > 0) {
          st.lastEnemyFire = st.elapsed;
          const shooter = st.enemies[Math.floor(Math.random() * st.enemies.length)];
          st.enemyBullets.push([shooter.x, shooter.y + 3]);
        }

        // Move enemies
        for (const e of st.enemies) {
          if (e.diving) {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            // Wrap back to top formation if missed player
            if (e.y > 104) {
              e.diving = false;
              e.y = e.baseY;
              e.x = e.baseX + st.formationOffset;
            }
          } else {
            e.x = e.baseX + st.formationOffset;
          }
        }

        // Move enemy bullets & check player hit
        const nextEB: [number, number][] = [];
        for (const [bx, by] of st.enemyBullets) {
          const ny = by + (42 + st.wave * 4) * dt;
          if (ny > 104) continue;
          if (Math.abs(bx - st.shipX) < 5 && Math.abs(ny - 90) < 5) {
            st.hp -= 1;
            soundFX.crash();
            navigator.vibrate?.(80);
            if (st.hp <= 0) st.alive = false;
            continue;
          }
          nextEB.push([bx, ny]);
        }
        st.enemyBullets = nextEB;

        // Check diving enemy colliding with player
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i];
          if (Math.hypot(e.x - st.shipX, e.y - 90) < 6.5) {
            st.enemies.splice(i, 1);
            st.hp -= 1;
            soundFX.crash();
            navigator.vibrate?.(90);
            if (st.hp <= 0) st.alive = false;
          }
        }

        // Check player bullets hitting enemies
        for (let bi = st.bullets.length - 1; bi >= 0; bi--) {
          const [bx, by] = st.bullets[bi];
          let hit = false;
          for (let ei = st.enemies.length - 1; ei >= 0; ei--) {
            const e = st.enemies[ei];
            if (Math.abs(bx - e.x) < 4.8 && Math.abs(by - e.y) < 4.8) {
              const pts = (e.kind === 2 ? 80 : e.kind === 1 ? 40 : 20) * (e.diving ? 2 : 1);
              st.score += pts;
              st.enemies.splice(ei, 1);
              hit = true;
              soundFX.eat(e.kind + 1);
              navigator.vibrate?.(10);
              break;
            }
          }
          if (hit) st.bullets.splice(bi, 1);
        }

        // Next wave!
        if (st.enemies.length === 0) {
          st.wave += 1;
          st.score += 100;
          st.enemies = createWave(st.wave);
          soundFX.bonus();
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
        gameType: 'galaxian',
        playerId,
        shipX: Math.round(st.shipX * 10) / 10,
        bullets: st.bullets.map(([x, y]) => [Math.round(x), Math.round(y)]),
        enemyBullets: st.enemyBullets.map(([x, y]) => [Math.round(x), Math.round(y)]),
        enemies: st.enemies.map((e) => [Math.round(e.x), Math.round(e.y), e.kind]),
        score: st.score,
        hp: st.hp,
        wave: st.wave,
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
        gameType: 'galaxian',
        shipX: Math.round(st.shipX * 10) / 10,
        bullets: st.bullets.slice(0, 12).map(([x, y]) => [Math.round(x), Math.round(y)]),
        enemyBullets: st.enemyBullets.slice(0, 16).map(([x, y]) => [Math.round(x), Math.round(y)]),
        enemies: st.enemies.map((e) => [Math.round(e.x), Math.round(e.y), e.kind]),
        score: st.score,
        hp: st.hp,
        wave: st.wave,
        alive: st.alive,
      });
    }, 85);
    return () => window.clearInterval(id);
  }, [isStreaming, onEmitFrame]);

  const handleTouchStart = (e: React.TouchEvent) => {
    dragXRef.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragXRef.current === null || !stateRef.current.alive) return;
    const cx = e.touches[0].clientX;
    const dx = ((cx - dragXRef.current) / boardSize) * 125;
    dragXRef.current = cx;
    stateRef.current.shipX = Math.max(7, Math.min(93, stateRef.current.shipX + dx));
  };

  const handleTouchEnd = () => {
    dragXRef.current = null;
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
          <span className="hud-label">護盾 / 波次</span>
          <strong className="hud-value" style={{ fontSize: '0.95rem' }}>
            {'❤️'.repeat(Math.max(0, frame.hp)) || '💀'} W{frame.wave}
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
        <GalaxianCanvas frame={frame} color={color} size={boardSize} />
      </div>

      {frame.alive ? (
        <div className="swipe-pad">
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>
            👈👉 左右拖曳控制戰機（自動連發！）
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
            擊落俯衝敵機雙倍得分 · 清空艦隊 +100 分
          </div>
        </div>
      ) : (
        <div
          className="swipe-pad"
          style={{ borderColor: 'rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.12)' }}
        >
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fca5a5' }}>💀 GAME OVER</div>
          <div style={{ fontSize: '0.88rem' }}>
            最終分數：<strong style={{ color: 'var(--gold)' }}>{frame.score} 分</strong>（Wave {frame.wave}）
          </div>
        </div>
      )}
    </div>
  );
};
