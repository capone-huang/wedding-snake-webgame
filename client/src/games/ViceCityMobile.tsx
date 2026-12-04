import React, { useEffect, useRef, useState } from 'react';
import { ViceCityCanvas } from '../components/ViceCityCanvas';
import { soundFX } from '../game/sound';
import type { ViceCityLiveFrame } from '../../../shared/types';

interface ViceCityMobileProps {
  playerId: string;
  color: string;
  remainingSec: number;
  isStreaming: boolean;
  boardSize: number;
  onScoreChange: (score: number, alive: boolean) => void;
  onEmitFrame: (frame: Omit<ViceCityLiveFrame, 'playerId' | 'ts'>) => void;
}

const LANE_CENTERS = [21.5, 40.5, 59.5, 78.5];

export const ViceCityMobile: React.FC<ViceCityMobileProps> = ({
  playerId,
  color,
  remainingSec,
  isStreaming,
  boardSize,
  onScoreChange,
  onEmitFrame,
}) => {
  const stateRef = useRef({
    carX: 50,
    /** Obstacles: [x, y, kind(0=police,1=scooter,2=pedestrian), vx] */
    obstacles: [] as [number, number, number, number][],
    pickups: [] as [number, number, number][],
    score: 0,
    stars: 1,
    nitroUntil: 0,
    adasReadyAt: 0,
    adasSavedUntil: 0,
    alive: true,
    elapsed: 0,
    lastObsSpawn: 0,
    lastPickSpawn: 0,
    lastDistTick: 0,
  });

  const [frame, setFrame] = useState<ViceCityLiveFrame>(() => ({
    gameType: 'vicecity',
    playerId,
    carX: 50,
    obstacles: [],
    pickups: [],
    stars: 1,
    nitroActive: false,
    score: 0,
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
      const nowMs = Date.now();
      const nitroActive = nowMs < st.nitroUntil;

      if (st.alive) {
        st.elapsed += dt;

        // Wanted level scales 1..5 with both score AND survival time
        const timeTier = Math.floor(st.elapsed / 12);
        const scoreTier = Math.floor(st.score / 250);
        st.stars = Math.min(5, 1 + Math.max(timeTier, scoreTier));

        // Keyboard movement for desktop testing
        if (keysRef.current.has('arrowleft') || keysRef.current.has('a')) st.carX -= 72 * dt;
        if (keysRef.current.has('arrowright') || keysRef.current.has('d')) st.carX += 72 * dt;
        st.carX = Math.max(17, Math.min(83, st.carX));

        // Distance cash bonus (+10 every second, x2 during Nitro)
        if (st.elapsed - st.lastDistTick >= 1) {
          st.lastDistTick = st.elapsed;
          st.score += nitroActive ? 20 : 10;
        }

        // Smoothly escalating highway speed over time & stars
        const timeRamp = Math.min(36, st.elapsed * 0.72);
        const roadSpeed = (42 + st.stars * 7 + timeRamp) * (nitroActive ? 1.5 : 1);

        // Spawn police cruisers & bombs with escalating frequency and multi-lane waves
        const obsCooldown = Math.max(0.26, 0.84 - st.stars * 0.08 - st.elapsed * 0.0055);
        if (st.elapsed - st.lastObsSpawn >= obsCooldown) {
          st.lastObsSpawn = st.elapsed;
          const multiChance = st.elapsed > 18 ? Math.min(0.55, (st.elapsed - 18) * 0.015) : 0;
          const spawnCount = Math.random() < multiChance ? 2 : 1;
          const shuffledLanes = [...LANE_CENTERS].sort(() => Math.random() - 0.5);
          for (let i = 0; i < spawnCount; i++) {
            const laneX = shuffledLanes[i];
            // Fewer police cars (~16%), lots of scooters (~58%) + pedestrians (~26%)
            const r = Math.random();
            const kind = r < 0.16 ? 0 : r < 0.74 ? 1 : 2; // 0=police, 1=scooter, 2=pedestrian
            if (kind === 2) {
              if (Math.random() < 0.48) {
                // Crowd of 2-3 pedestrians stuck in the middle lanes!
                const crowdCount = Math.random() < 0.5 ? 3 : 2;
                const centerX = 40 + Math.random() * 20;
                for (let c = 0; c < crowdCount; c++) {
                  const px = Math.max(20, Math.min(80, centerX + (c - 1) * 7.5));
                  const py = -8 - i * 4 - (c % 2) * 3;
                  // Slight hesitant shuffle in the middle of the road
                  st.obstacles.push([px, py, 2, (Math.random() - 0.5) * 6]);
                }
              } else {
                // Fast jaywalker dashing across lanes from left or right curb!
                const fromLeft = Math.random() < 0.5;
                const startX = fromLeft ? 16 : 84;
                const dashVx = (fromLeft ? 1 : -1) * (28 + Math.random() * 16);
                st.obstacles.push([startX, -8 - i * 4, 2, dashVx]);
              }
            } else {
              st.obstacles.push([laneX, -8 - i * 4, kind, 0]);
            }
          }
        }

        // Spawn cash, diamonds, nitro
        if (st.elapsed - st.lastPickSpawn >= 0.85) {
          st.lastPickSpawn = st.elapsed;
          const laneX = LANE_CENTERS[Math.floor(Math.random() * LANE_CENTERS.length)];
          const r = Math.random();
          const kind = r < 0.12 ? 2 : r < 0.32 ? 1 : 0; // 0=cash, 1=diamond, 2=nitro
          st.pickups.push([laneX, -8, kind]);
        }

        // Advance pickups & collect
        const nextPickups: [number, number, number][] = [];
        for (const [px, py, kind] of st.pickups) {
          const ny = py + roadSpeed * 0.88 * dt;
          if (ny > 108) continue;
          if (Math.abs(px - st.carX) < 8.5 && Math.abs(ny - 84) < 9.5) {
            if (kind === 2) {
              st.nitroUntil = nowMs + 4000;
              st.score += 50;
              soundFX.bonus();
              navigator.vibrate?.([20, 25, 20]);
            } else if (kind === 1) {
              st.score += 150;
              soundFX.bonus();
              navigator.vibrate?.(18);
            } else {
              st.score += 50;
              soundFX.eat(st.stars);
              navigator.vibrate?.(10);
            }
            continue;
          }
          nextPickups.push([px, ny, kind]);
        }
        st.pickups = nextPickups;

        // Advance obstacles & check collision
        const nextObstacles: [number, number, number, number][] = [];
        for (const [ox, oy, kind, ovx] of st.obstacles) {
          const speedMult = kind === 0 ? 1.1 : kind === 1 ? 0.96 : 0.72;
          const ny = oy + roadSpeed * speedMult * dt;
          if (ny > 110) continue;
          let nx = ox;
          let nvx = ovx;
          if (kind === 0 && st.stars >= 3 && ny > 15 && ny < 68) {
            const steer = Math.sign(st.carX - ox) * (st.stars >= 5 ? 11 : 6.5) * dt;
            nx = Math.max(17, Math.min(83, ox + steer));
          } else if (kind === 2) {
            // Fast jaywalkers dash across lanes (bouncing off curbs); stuck crowds shuffle in middle
            nx = ox + nvx * dt;
            if (nx < 16) {
              nx = 16;
              nvx = Math.abs(nvx);
            } else if (nx > 84) {
              nx = 84;
              nvx = -Math.abs(nvx);
            }
          }
          const hitW = kind === 2 ? 5.6 : kind === 1 ? 6.2 : 7.2;
          const hitH = kind === 2 ? 7.0 : kind === 1 ? 9.2 : 10.2;

          // Dimensity Auto ADAS Auto-Swerve! Detects imminent collision ahead & swerves to safe lane!
          if (
            !nitroActive &&
            nowMs >= st.adasReadyAt &&
            ny > 60 &&
            ny < 80 &&
            Math.abs(nx - st.carX) < hitW + 2.5
          ) {
            // Pick safest lane furthest from current obstacles in danger zone
            let bestLane = LANE_CENTERS[0];
            let bestClearance = -1;
            for (const lane of LANE_CENTERS) {
              if (Math.abs(lane - nx) < 10) continue;
              let minDist = 999;
              for (const [ox2, oy2] of st.obstacles) {
                if (oy2 > 45 && oy2 < 95) {
                  minDist = Math.min(minDist, Math.abs(ox2 - lane));
                }
              }
              if (minDist > bestClearance) {
                bestClearance = minDist;
                bestLane = lane;
              }
            }
            st.carX = bestLane;
            st.adasReadyAt = nowMs + 8000; // 8s recharge
            st.adasSavedUntil = nowMs + 1400;
            soundFX.bonus();
            navigator.vibrate?.([15, 20, 15]);
          }

          if (Math.abs(nx - st.carX) < hitW && Math.abs(ny - 84) < hitH) {
            if (nitroActive) {
              // Smash right through during Nitro for +40 bonus!
              st.score += 40;
              soundFX.eat(4);
              navigator.vibrate?.(20);
              continue;
            } else {
              st.alive = false;
              soundFX.crash();
              navigator.vibrate?.(100);
            }
          }
          nextObstacles.push([nx, ny, kind, nvx]);
        }
        st.obstacles = nextObstacles;

        if (
          st.score !== lastSentScoreRef.current.score ||
          st.alive !== lastSentScoreRef.current.alive
        ) {
          lastSentScoreRef.current = { score: st.score, alive: st.alive };
          onScoreChange(st.score, st.alive);
        }
      }

      setFrame({
        gameType: 'vicecity',
        playerId,
        carX: Math.round(st.carX * 10) / 10,
        obstacles: st.obstacles.map(([x, y, k]) => [Math.round(x), Math.round(y), k]),
        pickups: st.pickups.map(([x, y, k]) => [Math.round(x), Math.round(y), k]),
        stars: st.stars,
        nitroActive,
        adasReady: nowMs >= st.adasReadyAt,
        adasSaved: nowMs < st.adasSavedUntil,
        score: st.score,
        alive: st.alive,
        ts: nowMs,
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [playerId, onScoreChange]);

  // Top-3 live streaming at ~12 FPS
  useEffect(() => {
    if (!isStreaming) return;
    const id = window.setInterval(() => {
      const st = stateRef.current;
      onEmitFrame({
        gameType: 'vicecity',
        carX: Math.round(st.carX * 10) / 10,
        obstacles: st.obstacles.slice(0, 16).map(([x, y, k]) => [Math.round(x), Math.round(y), k]),
        pickups: st.pickups.slice(0, 12).map(([x, y, k]) => [Math.round(x), Math.round(y), k]),
        stars: st.stars,
        nitroActive: Date.now() < st.nitroUntil,
        adasReady: Date.now() >= st.adasReadyAt,
        adasSaved: Date.now() < st.adasSavedUntil,
        score: st.score,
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
    const dx = ((cx - dragXRef.current) / boardSize) * 120;
    dragXRef.current = cx;
    stateRef.current.carX = Math.max(17, Math.min(83, stateRef.current.carX + dx));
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
          <span className="hud-label">搶到美金</span>
          <strong className="hud-value" style={{ color: '#4ade80' }}>
            ${frame.score}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">通緝等級</span>
          <strong className="hud-value" style={{ fontSize: '0.95rem', color: 'var(--gold)' }}>
            {'★'.repeat(frame.stars)}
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
        <div className="stream-banner">🔴 你是通緝榜前三名！大螢幕正在實況追捕中</div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <ViceCityCanvas frame={frame} color={color} size={boardSize} />
      </div>

      {frame.alive ? (
        <div className="swipe-pad">
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>
            {frame.nitroActive
              ? '🍟 麥當勞薯條無敵加速衝刺中！'
              : '👈👉 駕駛 Dimensity Auto 衝出竹科光復路！'}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
            💵 +50 · 💎 +150 · 🍟 麥當勞薯條無敵 · 避開機車 🛵 與行人 🚶
          </div>
        </div>
      ) : (
        <div
          className="swipe-pad"
          style={{ borderColor: 'rgba(244,114,182,0.6)', background: 'rgba(244,114,182,0.14)' }}
        >
          <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#f472b6' }}>
            🚔 BUSTED!
          </div>
          <div style={{ fontSize: '0.9rem' }}>
            最終搶得金額：<strong style={{ color: 'var(--gold)' }}>${frame.score}</strong>
          </div>
        </div>
      )}
    </div>
  );
};
