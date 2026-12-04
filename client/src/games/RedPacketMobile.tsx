import React, { useEffect, useRef, useState } from 'react';
import { soundFX } from '../game/sound';

interface RedPacketMobileProps {
  remainingSec: number;
  onScoreChange: (score: number, alive: boolean) => void;
}

interface FallingItem {
  id: number;
  kind: 'packet' | 'mtk' | 'bomb';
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

export const RedPacketMobile: React.FC<RedPacketMobileProps> = ({
  remainingSec,
  onScoreChange,
}) => {
  const [score, setScore] = useState(0);
  const [items, setItems] = useState<FallingItem[]>([]);
  const [floats, setFloats] = useState<FloatText[]>([]);
  const [bombFlash, setBombFlash] = useState(false);

  const scoreRef = useRef(0);
  const nextIdRef = useRef(1);
  const itemsRef = useRef<FallingItem[]>([]);
  const lastSpawnRef = useRef(0);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      // Fast original red packet rain (~175ms spawn)
      if (now - lastSpawnRef.current > 175) {
        lastSpawnRef.current = now;
        const r = Math.random();
        const kind: FallingItem['kind'] = r < 0.16 ? 'mtk' : r < 0.35 ? 'bomb' : 'packet';
        itemsRef.current.push({
          id: nextIdRef.current++,
          kind,
          x: 10 + Math.random() * 80,
          y: -8,
          speed:
            kind === 'mtk'
              ? 78 + Math.random() * 32
              : kind === 'bomb'
                ? 58 + Math.random() * 28
                : 54 + Math.random() * 28,
          size: kind === 'mtk' ? 56 : 58,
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

  const handleTapItem = (item: FallingItem, e: React.PointerEvent) => {
    e.stopPropagation();
    itemsRef.current = itemsRef.current.filter((it) => it.id !== item.id);
    setItems([...itemsRef.current]);

    let delta = 10;
    let text = '+10 分紅';
    let color = '#fbbf24';

    if (item.kind === 'mtk') {
      delta = 50;
      text = '+50 MTK!';
      color = '#f39800';
      soundFX.bonus();
      navigator.vibrate?.([15, 25, 15]);
    } else if (item.kind === 'bomb') {
      delta = -30;
      text = '-30 💥';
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

    const fid = nextIdRef.current++;
    setFloats((prev) => [...prev.slice(-8), { id: fid, x: item.x, y: item.y, text, color }]);
    window.setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.id !== fid));
    }, 550);
  };

  return (
    <div className="mobile-play-area">
      <div className="mobile-hud">
        <div className="hud-item">
          <span className="hud-label">搶到分數</span>
          <strong className="hud-value" style={{ color: 'var(--gold)' }}>
            {score}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">目標</span>
          <strong className="hud-value" style={{ fontSize: '0.92rem' }}>
            🧧+10 · MTK+50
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
          boxShadow: bombFlash ? 'inset 0 0 60px rgba(239,68,68,0.75)' : undefined,
        }}
      >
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
            }}
            onPointerDown={(e) => handleTapItem(item, e)}
          >
            {item.kind === 'mtk' ? (
              <span
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #ffb700, #f39800 55%, #ea580c)',
                  border: '3px solid #fef08a',
                  boxShadow: '0 0 18px rgba(243, 152, 0, 0.85)',
                  color: '#ffffff',
                  fontSize: '0.95rem',
                  fontWeight: 900,
                  letterSpacing: '0.03em',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                MTK
              </span>
            ) : item.kind === 'packet' ? (
              '🧧'
            ) : (
              '💣'
            )}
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
