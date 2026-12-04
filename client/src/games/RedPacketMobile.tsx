import React, { useEffect, useRef, useState } from 'react';
import { soundFX } from '../game/sound';

interface RedPacketMobileProps {
  remainingSec: number;
  onScoreChange: (score: number, alive: boolean) => void;
}

interface FallingItem {
  id: number;
  kind: 'packet' | 'gold' | 'bomb' | 'mlo';
  x: number; // 8..92 (%)
  y: number; // -10..110 (%)
  speed: number; // % per sec
  size: number;
}

interface FloatText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface Shockwave {
  id: number;
  x: number;
  y: number;
}

export const RedPacketMobile: React.FC<RedPacketMobileProps> = ({
  remainingSec,
  onScoreChange,
}) => {
  const [score, setScore] = useState(0);
  const [items, setItems] = useState<FallingItem[]>([]);
  const [floats, setFloats] = useState<FloatText[]>([]);
  const [waves, setWaves] = useState<Shockwave[]>([]);
  const [bombFlash, setBombFlash] = useState(false);
  const [mloActive, setMloActive] = useState(false);

  const scoreRef = useRef(0);
  const nextIdRef = useRef(1);
  const itemsRef = useRef<FallingItem[]>([]);
  const lastSpawnRef = useRef(0);
  const mloUntilRef = useRef(0);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const isMlo = Date.now() < mloUntilRef.current;
      setMloActive(isMlo);

      // Spawn new items rapidly (~175ms)
      if (now - lastSpawnRef.current > 175) {
        lastSpawnRef.current = now;
        const r = Math.random();
        const kind: FallingItem['kind'] =
          r < 0.06 ? 'mlo' : r < 0.2 ? 'gold' : r < 0.38 ? 'bomb' : 'packet';
        itemsRef.current.push({
          id: nextIdRef.current++,
          kind,
          x: 10 + Math.random() * 80,
          y: -8,
          speed:
            kind === 'mlo'
              ? 64
              : kind === 'gold'
                ? 78 + Math.random() * 32
                : kind === 'bomb'
                  ? 58 + Math.random() * 28
                  : 54 + Math.random() * 28,
          size: kind === 'mlo' ? 60 : kind === 'gold' ? 54 : 58,
        });
      }

      const next: FallingItem[] = [];
      for (const item of itemsRef.current) {
        item.y += item.speed * dt;
        if (item.y < 108) next.push(item);
      }
      itemsRef.current = next;
      setItems([...next]);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const addFloat = (x: number, y: number, text: string, color: string) => {
    const fid = nextIdRef.current++;
    setFloats((prev) => [...prev.slice(-10), { id: fid, x, y, text, color }]);
    window.setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.id !== fid));
    }, 550);
  };

  const triggerMloShockwave = (cx: number, cy: number) => {
    const wid = nextIdRef.current++;
    setWaves((prev) => [...prev.slice(-4), { id: wid, x: cx, y: cy }]);
    window.setTimeout(() => {
      setWaves((prev) => prev.filter((w) => w.id !== wid));
    }, 360);

    let gained = 0;
    const remaining: FallingItem[] = [];
    for (const it of itemsRef.current) {
      const dist = Math.hypot(it.x - cx, it.y - cy);
      if (dist <= 34) {
        if (it.kind === 'packet') gained += 15;
        else if (it.kind === 'gold') gained += 60;
        else if (it.kind === 'mlo') mloUntilRef.current = Date.now() + 4500;
        // Bombs inside MLO shockwave are safely vaporized!
      } else {
        remaining.push(it);
      }
    }
    itemsRef.current = remaining;
    setItems([...remaining]);

    if (gained > 0) {
      scoreRef.current += gained;
      setScore(scoreRef.current);
      onScoreChange(scoreRef.current, true);
      addFloat(cx, cy, `📡 MLO +${gained}!`, '#22d3ee');
      soundFX.bonus();
      navigator.vibrate?.(15);
    }
  };

  const handleTapItem = (item: FallingItem, e: React.PointerEvent) => {
    e.stopPropagation();

    if (item.kind === 'mlo') {
      mloUntilRef.current = Date.now() + 4500;
      setMloActive(true);
      itemsRef.current = itemsRef.current.filter((it) => it.id !== item.id);
      triggerMloShockwave(item.x, item.y);
      addFloat(item.x, item.y - 6, '📡 Wi-Fi 7 MLO 啟動!', '#22d3ee');
      return;
    }

    // If Wi-Fi 7 MLO is active, every tap triggers multi-band area collection!
    if (Date.now() < mloUntilRef.current && item.kind !== 'bomb') {
      triggerMloShockwave(item.x, item.y);
      return;
    }

    itemsRef.current = itemsRef.current.filter((it) => it.id !== item.id);
    setItems([...itemsRef.current]);

    let delta = 10;
    let text = '+10 分紅';
    let color = '#fbbf24';

    if (item.kind === 'gold') {
      delta = 50;
      text = '+50 大獎🪙';
      color = '#fde047';
      soundFX.bonus();
      navigator.vibrate?.([15, 25, 15]);
    } else if (item.kind === 'bomb') {
      delta = -30;
      text = '-30 P0 Bug!';
      color = '#f87171';
      soundFX.crash();
      navigator.vibrate?.(70);
      setBombFlash(true);
      window.setTimeout(() => setBombFlash(false), 220);
    } else {
      soundFX.eat(1);
      navigator.vibrate?.(10);
    }

    const nextScore = Math.max(0, scoreRef.current + delta);
    scoreRef.current = nextScore;
    setScore(nextScore);
    onScoreChange(nextScore, true);
    addFloat(item.x, item.y, text, color);
  };

  return (
    <div className="mobile-play-area">
      <div className="mobile-hud">
        <div className="hud-item">
          <span className="hud-label">搶到分紅</span>
          <strong className="hud-value" style={{ color: 'var(--gold)' }}>
            {score}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">Wi-Fi 7 MLO</span>
          <strong
            className="hud-value"
            style={{ fontSize: '0.9rem', color: mloActive ? '#22d3ee' : 'var(--muted)' }}
          >
            {mloActive ? '📡 雙頻群收!' : '📡 等掉落'}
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

      <div
        className="redpacket-arena"
        style={{
          borderColor: mloActive ? '#22d3ee' : undefined,
          boxShadow: bombFlash
            ? 'inset 0 0 60px rgba(239,68,68,0.75)'
            : mloActive
              ? 'inset 0 0 40px rgba(34,211,238,0.45)'
              : undefined,
        }}
        onPointerDown={(e) => {
          if (Date.now() < mloUntilRef.current) {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            triggerMloShockwave(x, y);
          }
        }}
      >
        {waves.map((w) => (
          <div
            key={w.id}
            style={{
              position: 'absolute',
              left: `${w.x}%`,
              top: `${w.y}%`,
              width: 170,
              height: 170,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              border: '3px solid #22d3ee',
              background: 'rgba(34, 211, 238, 0.18)',
              pointerEvents: 'none',
            }}
          />
        ))}

        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`falling-item falling-${item.kind}`}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              width: item.size,
              height: item.size,
              filter: item.kind === 'mlo' ? 'drop-shadow(0 0 12px #22d3ee)' : undefined,
            }}
            onPointerDown={(e) => handleTapItem(item, e)}
          >
            {item.kind === 'mlo'
              ? '📡'
              : item.kind === 'packet'
                ? '🧧'
                : item.kind === 'gold'
                  ? '🪙'
                  : '💣'}
          </button>
        ))}

        {floats.map((f) => (
          <div
            key={f.id}
            className="float-score"
            style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.color }}
          >
            {f.text}
          </div>
        ))}
      </div>
    </div>
  );
};
