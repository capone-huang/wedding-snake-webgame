import React, { useEffect, useRef, useState } from 'react';
import type { GalaxianLiveFrame } from '../../../shared/types';

interface GalaxianCanvasProps {
  frame?: GalaxianLiveFrame;
  color?: string;
  size?: number;
  responsive?: boolean;
  placeholderText?: string;
}

const STARS: [number, number, number][] = Array.from({ length: 32 }, (_, i) => [
  ((i * 37) % 97) + 1.5,
  ((i * 53) % 97) + 1.5,
  (i % 3) * 0.5 + 0.8,
]);

export const GalaxianCanvas: React.FC<GalaxianCanvasProps> = ({
  frame,
  color = '#38bdf8',
  size = 280,
  responsive = false,
  placeholderText = '等待畫面訊號...',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [measuredSize, setMeasuredSize] = useState<number>(size);

  useEffect(() => {
    if (!responsive) {
      setMeasuredSize(size);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setMeasuredSize(Math.max(180, Math.floor(Math.min(rect.width, rect.height || rect.width))));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [responsive, size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = measuredSize;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = s * dpr;
    canvas.height = s * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Retro deep space background
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, s, s);

    // Animated starfield
    const scroll = (Date.now() / 45) % 100;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (const [sx, sy, sr] of STARS) {
      const y = ((sy + scroll) % 100) * (s / 100);
      ctx.fillRect((sx / 100) * s, y, sr * 1.4, sr * 1.4);
    }

    if (!frame) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = `700 ${Math.max(14, Math.floor(s * 0.05))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(placeholderText, s / 2, s / 2);
      return;
    }

    const px = (v: number) => (v / 100) * s;

    // Draw enemies (Galaxian style winged bugs)
    for (const [ex, ey, kind] of frame.enemies) {
      const x = px(ex);
      const y = px(ey);
      const sz = Math.max(6, s * 0.032);
      ctx.save();
      ctx.fillStyle = kind === 2 ? '#fbbf24' : kind === 1 ? '#f43f5e' : '#a855f7';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 8;
      // Wings + body
      ctx.beginPath();
      ctx.moveTo(x, y + sz * 0.8);
      ctx.lineTo(x - sz * 1.1, y - sz * 0.4);
      ctx.lineTo(x - sz * 0.4, y - sz * 0.8);
      ctx.lineTo(x + sz * 0.4, y - sz * 0.8);
      ctx.lineTo(x + sz * 1.1, y - sz * 0.4);
      ctx.closePath();
      ctx.fill();
      // Alien eyes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - sz * 0.35, y - sz * 0.25, sz * 0.22, sz * 0.22);
      ctx.fillRect(x + sz * 0.13, y - sz * 0.25, sz * 0.22, sz * 0.22);
      ctx.restore();
    }

    // Draw falling powerups (weapon upgrade / shield repair)
    if (frame.powerups) {
      for (const [ux, uy, kind] of frame.powerups) {
        const x = px(ux);
        const y = px(uy);
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = kind === 0 ? '#fbbf24' : '#f472b6';
        ctx.font = `${Math.max(15, Math.floor(s * 0.068))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(kind === 0 ? '⚡' : '💖', x, y);
        ctx.restore();
      }
    }

    // Player lasers
    ctx.save();
    const wLv = frame.weaponLevel || 1;
    ctx.fillStyle = wLv >= 3 ? '#fbbf24' : wLv === 2 ? '#22d3ee' : '#38bdf8';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    for (const [bx, by] of frame.bullets) {
      ctx.fillRect(px(bx) - 2, px(by) - 8, 4, 14);
    }
    ctx.restore();

    // Enemy plasma bolts
    ctx.save();
    ctx.fillStyle = '#fb7185';
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 10;
    for (const [bx, by] of frame.enemyBullets) {
      ctx.beginPath();
      ctx.arc(px(bx), px(by), Math.max(3, s * 0.013), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Player Starfighter at y = 90
    const shipX = px(frame.shipX);
    const shipY = px(90);
    const sw = Math.max(10, s * 0.045);
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - sw * 1.1);
    ctx.lineTo(shipX + sw * 1.1, shipY + sw * 0.85);
    ctx.lineTo(shipX + sw * 0.35, shipY + sw * 0.55);
    ctx.lineTo(shipX - sw * 0.35, shipY + sw * 0.55);
    ctx.lineTo(shipX - sw * 1.1, shipY + sw * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - sw * 0.65);
    ctx.lineTo(shipX + sw * 0.25, shipY + sw * 0.2);
    ctx.lineTo(shipX - sw * 0.25, shipY + sw * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Top-left HUD on canvas (Wave, Weapon Lv & Hearts)
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `700 ${Math.max(11, Math.floor(s * 0.04))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const wLabel = (frame.weaponLevel || 1) >= 3 ? 'NPU MAX' : `NPU LV${frame.weaponLevel || 1}`;
    ctx.fillText(`W${frame.wave} ${wLabel}`, 10, 8);
    ctx.textAlign = 'right';
    ctx.fillText('❤️'.repeat(Math.max(0, frame.hp)), s - 10, 8);

    if (!frame.alive) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#fca5a5';
      ctx.font = `900 ${Math.max(20, Math.floor(s * 0.08))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💀 GAME OVER', s / 2, s / 2);
    }
  }, [frame, color, measuredSize, placeholderText]);

  if (responsive) {
    return (
      <div
        ref={containerRef}
        style={{
          width: '100%',
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            width: measuredSize,
            height: measuredSize,
            borderRadius: 14,
            border: '2px solid rgba(255,255,255,0.16)',
            display: 'block',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
          }}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: measuredSize,
        height: measuredSize,
        borderRadius: 14,
        border: '1px solid rgba(255,255,255,0.14)',
        display: 'block',
        boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      }}
    />
  );
};
