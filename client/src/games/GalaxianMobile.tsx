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
  kind: number; // 0=grunt(25pts), 1=diver(50pts), 2=boss(120pts, 2 HP)
  hp: number;
  diving: boolean;
  diveAge: number;
  divePhase: number;
  vx: number;
  vy: number;
}

interface PlayerBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Powerup {
  x: number;
  y: number;
  kind: number; // 0=weapon upgrade, 1=shield repair
}

function createWave(wave: number): Enemy[] {
  const enemies: Enemy[] = [];
  const rows = 4;
  const cols = Math.min(7, 5 + Math.floor((wave + 1) / 2));
  const spacing = 74 / Math.max(1, cols - 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const bx = 13 + c * spacing;
      const by = 13 + r * 9.2;
      const kind = r === 0 ? 2 : r === 1 ? 1 : 0;
      enemies.push({
        x: bx,
        y: by,
        baseX: bx,
        baseY: by,
        kind,
        hp: kind === 2 ? 2 : 1,
        diving: false,
        diveAge: 0,
        divePhase: Math.random() * Math.PI * 2,
        vx: 0,
        vy: 0,
      });
    }
  }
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
    bullets: [] as PlayerBullet[],
    missiles: [] as { x: number; y: number; vx: number; vy: number }[],
    rayBeamUntil: 0,
    enemyBullets: [] as [number, number, number][], // x, y, vx
    enemies: createWave(1),
    powerups: [] as Powerup[],
    weaponLevel: 1,
    formationDir: 1,
    formationOffset: 0,
    score: 0,
    hp: 3,
    wave: 1,
    alive: true,
    elapsed: 0,
    lastShot: 0,
    lastMissile: 0,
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
    powerups: [],
    weaponLevel: 1,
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
          st.shipX -= 68 * dt;
        }
        if (keysRef.current.has('arrowright') || keysRef.current.has('d')) {
          st.shipX += 68 * dt;
        }
        st.shipX = Math.max(7, Math.min(93, st.shipX));

        // Auto-fire laser (scales with weaponLevel: 1=single, 2=twin, 3=triple spread!)
        const shotCooldown = st.weaponLevel >= 3 ? 0.2 : 0.22;
        if (st.elapsed - st.lastShot >= shotCooldown) {
          st.lastShot = st.elapsed;
          if (st.weaponLevel === 1) {
            st.bullets.push({ x: st.shipX, y: 84, vx: 0, vy: -102 });
          } else if (st.weaponLevel === 2) {
            st.bullets.push({ x: st.shipX - 3.2, y: 84, vx: 0, vy: -106 });
            st.bullets.push({ x: st.shipX + 3.2, y: 84, vx: 0, vy: -106 });
          } else {
            st.bullets.push({ x: st.shipX, y: 83, vx: 0, vy: -112 });
            st.bullets.push({ x: st.shipX - 3.2, y: 84, vx: -18, vy: -108 });
            st.bullets.push({ x: st.shipX + 3.2, y: 84, vx: 18, vy: -108 });
          }
        }

        // Launch MediaTek APU AI Homing Missile automatically!
        const missileCooldown = st.weaponLevel >= 2 ? 1.35 : 2.3;
        if (st.elapsed - st.lastMissile >= missileCooldown && st.enemies.length > 0) {
          st.lastMissile = st.elapsed;
          st.missiles.push({ x: st.shipX, y: 84, vx: 0, vy: -55 });
        }

        // Move APU AI Homing Missiles (actively curve toward nearest enemy!)
        const nextMissiles: typeof st.missiles = [];
        for (const m of st.missiles) {
          if (st.enemies.length > 0) {
            let best = st.enemies[0];
            let bestD = Infinity;
            for (const e of st.enemies) {
              const d = Math.hypot(e.x - m.x, e.y - m.y);
              if (d < bestD) {
                bestD = d;
                best = e;
              }
            }
            const ang = Math.atan2(best.y - m.y, best.x - m.x);
            m.vx += (Math.cos(ang) * 78 - m.vx) * Math.min(1, dt * 6);
            m.vy += (Math.sin(ang) * 78 - m.vy) * Math.min(1, dt * 6);
          }
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y < -4 || m.y > 104 || m.x < -4 || m.x > 104) continue;

          let hitEnemy = false;
          for (let ei = st.enemies.length - 1; ei >= 0; ei--) {
            const e = st.enemies[ei];
            if (Math.hypot(m.x - e.x, m.y - e.y) < 6) {
              hitEnemy = true;
              st.score += (e.kind === 2 ? 120 : e.kind === 1 ? 50 : 25) * (e.diving ? 2 : 1);
              st.enemies.splice(ei, 1);
              soundFX.eat(3);
              break;
            }
          }
          if (!hitEnemy) nextMissiles.push(m);
        }
        st.missiles = nextMissiles;

        // Hardware Ray-Tracing Piercing Beam slices all enemies in column!
        if (Date.now() < st.rayBeamUntil) {
          for (let ei = st.enemies.length - 1; ei >= 0; ei--) {
            const e = st.enemies[ei];
            if (Math.abs(e.x - st.shipX) < 6.5) {
              st.score += (e.kind === 2 ? 120 : e.kind === 1 ? 50 : 25) * 2;
              st.enemies.splice(ei, 1);
              soundFX.eat(4);
            }
          }
        }

        // Move player bullets
        st.bullets = st.bullets
          .map((b) => ({ ...b, x: b.x + b.vx * dt, y: b.y + b.vy * dt }))
          .filter((b) => b.y > -4 && b.x > -4 && b.x < 104);

        // Move formation sway
        const swaySpeed = 13 + st.wave * 3.5;
        st.formationOffset += st.formationDir * swaySpeed * dt;
        if (st.formationOffset > 9) st.formationDir = -1;
        if (st.formationOffset < -9) st.formationDir = 1;

        // Trigger Galaxian curved squad dives (1..3 aliens at once as wave grows!)
        const diveCooldown = Math.max(0.55, 1.55 - st.wave * 0.18);
        if (st.elapsed - st.lastDive >= diveCooldown && st.enemies.length > 0) {
          st.lastDive = st.elapsed;
          const candidates = st.enemies.filter((e) => !e.diving);
          const squadSize = Math.min(candidates.length, st.wave >= 3 ? 3 : st.wave >= 2 ? 2 : 1);
          for (let s = 0; s < squadSize; s++) {
            const idx = Math.floor(Math.random() * candidates.length);
            const diver = candidates.splice(idx, 1)[0];
            if (!diver) break;
            diver.diving = true;
            diver.diveAge = 0;
            const dx = st.shipX - diver.x;
            diver.vx = Math.max(-24, Math.min(24, dx * 0.55));
            diver.vy = 34 + st.wave * 5;
          }
        }

        // Enemy fire (aimed slightly toward player on higher waves)
        const fireCooldown = Math.max(0.38, 1.15 - st.wave * 0.14);
        if (st.elapsed - st.lastEnemyFire >= fireCooldown && st.enemies.length > 0) {
          st.lastEnemyFire = st.elapsed;
          const divers = st.enemies.filter((e) => e.diving);
          const pool = divers.length > 0 && Math.random() < 0.65 ? divers : st.enemies;
          const shooter = pool[Math.floor(Math.random() * pool.length)];
          const aimVx = st.wave >= 2 ? Math.max(-18, Math.min(18, (st.shipX - shooter.x) * 0.35)) : 0;
          st.enemyBullets.push([shooter.x, shooter.y + 3, aimVx]);
        }

        // Move enemies (curved sine-wave swoop when diving!)
        for (const e of st.enemies) {
          if (e.diving) {
            e.diveAge += dt;
            const curve = Math.sin(e.diveAge * 5.2 + e.divePhase) * 32;
            e.x = Math.max(5, Math.min(95, e.x + (e.vx + curve) * dt));
            e.y += e.vy * dt;
            if (e.y > 104) {
              e.diving = false;
              e.y = e.baseY;
              e.x = e.baseX + st.formationOffset;
            }
          } else {
            e.x = e.baseX + st.formationOffset;
          }
        }

        // Move & collect powerups
        const nextPowerups: Powerup[] = [];
        for (const p of st.powerups) {
          p.y += 28 * dt;
          if (p.y > 104) continue;
          if (Math.abs(p.x - st.shipX) < 7.5 && Math.abs(p.y - 90) < 7.5) {
            if (p.kind === 2) {
              st.rayBeamUntil = Date.now() + 950;
              st.score += 80;
            } else if (p.kind === 0) {
              st.weaponLevel = Math.min(3, st.weaponLevel + 1);
              st.score += 50;
            } else {
              st.hp = Math.min(3, st.hp + 1);
              st.score += 30;
            }
            soundFX.bonus();
            navigator.vibrate?.([15, 20, 15]);
            continue;
          }
          nextPowerups.push(p);
        }
        st.powerups = nextPowerups;

        // Move enemy bullets & check player hit
        const nextEB: [number, number, number][] = [];
        for (const [bx, by, bvx] of st.enemyBullets) {
          const nx = bx + bvx * dt;
          const ny = by + (46 + st.wave * 4.5) * dt;
          if (ny > 104 || nx < -4 || nx > 104) continue;
          if (Math.abs(nx - st.shipX) < 4.8 && Math.abs(ny - 90) < 4.8) {
            st.hp -= 1;
            st.weaponLevel = Math.max(1, st.weaponLevel - 1);
            soundFX.crash();
            navigator.vibrate?.(80);
            if (st.hp <= 0) st.alive = false;
            continue;
          }
          nextEB.push([nx, ny, bvx]);
        }
        st.enemyBullets = nextEB;

        // Check diving enemy colliding with player
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i];
          if (Math.hypot(e.x - st.shipX, e.y - 90) < 6.4) {
            st.enemies.splice(i, 1);
            st.hp -= 1;
            st.weaponLevel = Math.max(1, st.weaponLevel - 1);
            soundFX.crash();
            navigator.vibrate?.(90);
            if (st.hp <= 0) st.alive = false;
          }
        }

        // Check player bullets hitting enemies
        for (let bi = st.bullets.length - 1; bi >= 0; bi--) {
          const b = st.bullets[bi];
          let hit = false;
          for (let ei = st.enemies.length - 1; ei >= 0; ei--) {
            const e = st.enemies[ei];
            if (Math.abs(b.x - e.x) < 4.8 && Math.abs(b.y - e.y) < 4.8) {
              hit = true;
              e.hp -= 1;
              if (e.hp <= 0) {
                const pts = (e.kind === 2 ? 120 : e.kind === 1 ? 50 : 25) * (e.diving ? 2 : 1);
                st.score += pts;
                // Gold bosses & divers can drop weapon/shield power-ups!
                if (
                  (e.kind === 2 && Math.random() < 0.65) ||
                  (e.kind === 1 && Math.random() < 0.18)
                ) {
                  const r = Math.random();
                  const pKind =
                    r < 0.3 ? 2 : st.hp < 3 && r < 0.65 ? 1 : 0; // 2=RayTracing, 1=Shield, 0=NPU
                  st.powerups.push({ x: e.x, y: e.y, kind: pKind });
                }
                st.enemies.splice(ei, 1);
                soundFX.eat(e.kind + 1);
                navigator.vibrate?.(10);
              } else {
                soundFX.tick();
              }
              break;
            }
          }
          if (hit) st.bullets.splice(bi, 1);
        }

        // Next wave!
        if (st.enemies.length === 0) {
          st.wave += 1;
          st.score += 150;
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

      const rayActive = Date.now() < st.rayBeamUntil;
      setFrame({
        gameType: 'galaxian',
        playerId,
        shipX: Math.round(st.shipX * 10) / 10,
        bullets: st.bullets.map((b) => [Math.round(b.x), Math.round(b.y)]),
        missiles: st.missiles.map((m) => [Math.round(m.x), Math.round(m.y)]),
        rayBeamX: rayActive ? Math.round(st.shipX * 10) / 10 : null,
        enemyBullets: st.enemyBullets.map(([x, y]) => [Math.round(x), Math.round(y)]),
        enemies: st.enemies.map((e) => [Math.round(e.x), Math.round(e.y), e.kind]),
        powerups: st.powerups.map((p) => [Math.round(p.x), Math.round(p.y), p.kind]),
        weaponLevel: st.weaponLevel,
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
        bullets: st.bullets.slice(0, 18).map((b) => [Math.round(b.x), Math.round(b.y)]),
        missiles: st.missiles.slice(0, 6).map((m) => [Math.round(m.x), Math.round(m.y)]),
        rayBeamX: Date.now() < st.rayBeamUntil ? Math.round(st.shipX * 10) / 10 : null,
        enemyBullets: st.enemyBullets.slice(0, 18).map(([x, y]) => [Math.round(x), Math.round(y)]),
        enemies: st.enemies.map((e) => [Math.round(e.x), Math.round(e.y), e.kind]),
        powerups: st.powerups.map((p) => [Math.round(p.x), Math.round(p.y), p.kind]),
        weaponLevel: st.weaponLevel,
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
          <span className="hud-label">護盾 / 火力</span>
          <strong className="hud-value" style={{ fontSize: '0.92rem' }}>
            {'❤️'.repeat(Math.max(0, frame.hp)) || '💀'} ⚡{frame.weaponLevel || 1}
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
            天璣戰機 · 接 ⚡ 升級 AI NPU 散射砲 · 接 💖 補護盾 · 掃蕩 Bug 艦隊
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
