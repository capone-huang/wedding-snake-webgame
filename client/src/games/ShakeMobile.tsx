import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundFX } from '../game/sound';

interface ShakeMobileProps {
  remainingSec: number;
  color: string;
  onScoreChange: (score: number, alive: boolean) => void;
}

export const ShakeMobile: React.FC<ShakeMobileProps> = ({
  remainingSec,
  color,
  onScoreChange,
}) => {
  const [score, setScore] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);

  const scoreRef = useRef(0);
  const lastShakeAtRef = useRef(0);
  const lastAccRef = useRef<{ x: number; y: number; z: number } | null>(null);

  const addSprint = useCallback(
    (points: number) => {
      const next = scoreRef.current + points;
      scoreRef.current = next;
      setScore(next);
      setEnergy((e) => Math.min(100, e + 18));
      onScoreChange(next, true);
      soundFX.eat(Math.min(5, Math.floor(next / 120) + 1));
      navigator.vibrate?.(10);
    },
    [onScoreChange],
  );

  // Decay energy meter smoothly
  useEffect(() => {
    const id = window.setInterval(() => {
      setEnergy((e) => Math.max(0, e - 8));
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  // Attach DeviceMotion listener if supported
  useEffect(() => {
    const DME = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DME && typeof DME.requestPermission === 'function') {
      setNeedsPermission(true);
      return;
    }

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;
      const prev = lastAccRef.current;
      lastAccRef.current = { x, y, z };
      if (!prev) return;

      const delta = Math.abs(x - prev.x) + Math.abs(y - prev.y) + Math.abs(z - prev.z);
      const now = Date.now();
      if (delta > 20 && now - lastShakeAtRef.current > 110) {
        lastShakeAtRef.current = now;
        addSprint(15);
      }
    };

    window.addEventListener('devicemotion', onMotion);
    setMotionEnabled(true);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [addSprint]);

  const requestIOSMotion = async () => {
    try {
      const DME = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (DME?.requestPermission) {
        const res = await DME.requestPermission();
        if (res === 'granted') {
          setNeedsPermission(false);
          setMotionEnabled(true);
          window.addEventListener('devicemotion', (e) => {
            const acc = e.accelerationIncludingGravity;
            if (!acc) return;
            const x = acc.x || 0;
            const y = acc.y || 0;
            const z = acc.z || 0;
            const prev = lastAccRef.current;
            lastAccRef.current = { x, y, z };
            if (!prev) return;
            const delta = Math.abs(x - prev.x) + Math.abs(y - prev.y) + Math.abs(z - prev.z);
            const now = Date.now();
            if (delta > 20 && now - lastShakeAtRef.current > 110) {
              lastShakeAtRef.current = now;
              addSprint(15);
            }
          });
        }
      }
    } catch {
      // Fallback to tapping
    }
  };

  return (
    <div className="mobile-play-area">
      <div className="mobile-hud">
        <div className="hud-item">
          <span className="hud-label">衝刺距離</span>
          <strong className="hud-value" style={{ color: 'var(--gold)' }}>
            {score}m
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">速度爆發</span>
          <strong className="hud-value" style={{ color: energy > 60 ? '#fb7185' : 'var(--text)' }}>
            {energy > 70 ? '🔥 MAX' : `${energy}%`}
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

      {needsPermission && (
        <button type="button" className="btn btn-primary" onClick={requestIOSMotion}>
          📱 點此開啟 iPhone 搖晃感測器
        </button>
      )}

      <div
        className="shake-pad"
        style={{
          borderColor: energy > 50 ? color : 'rgba(255,255,255,0.2)',
          transform: `scale(${1 + energy * 0.0008})`,
        }}
        onPointerDown={() => addSprint(10)}
      >
        <div style={{ fontSize: '4.5rem', lineHeight: 1 }}>
          {energy > 65 ? '🔥🏃💨' : '📱💨'}
        </div>
        <div style={{ fontSize: '1.35rem', fontWeight: 900 }}>
          用力搖晃手機！
        </div>
        <div style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
          {motionEnabled ? '也可以雙指狂點這裡同步加速 (+10m)' : '雙指狂點這裡全力衝刺 (+10m)'}
        </div>

        <div className="energy-bar-bg">
          <div className="energy-bar-fill" style={{ width: `${energy}%`, background: color }} />
        </div>
      </div>
    </div>
  );
};
