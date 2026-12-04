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

    // Draw enemies (Classic Galaxian Space-Bug / Cyber-Bee with flapping wings & antennae!)
    const nowMs = Date.now();
    for (const [ex, ey, kind] of frame.enemies) {
      const x = px(ex);
      const y = px(ey);
      const sz = Math.max(7, s * 0.036);
      const flap = Math.sin(nowMs / 85 + ex * 0.4) * sz * 0.32;
      const bodyColor = kind === 2 ? '#fbbf24' : kind === 1 ? '#f43f5e' : '#a855f7';
      const wingColor = kind === 2 ? '#fde047' : kind === 1 ? '#fb7185' : '#38bdf8';

      ctx.save();
      ctx.shadowColor = bodyColor;
      ctx.shadowBlur = 9;

      // 1. Flapping insect wings (upper + lower wing pairs)
      ctx.fillStyle = wingColor;
      ctx.globalAlpha = 0.85;
      // Left upper wing
      ctx.beginPath();
      ctx.ellipse(x - sz * 0.95, y - sz * 0.15 + flap, sz * 0.72, sz * 0.34, -0.35, 0, Math.PI * 2);
      ctx.fill();
      // Right upper wing
      ctx.beginPath();
      ctx.ellipse(x + sz * 0.95, y - sz * 0.15 + flap, sz * 0.72, sz * 0.34, 0.35, 0, Math.PI * 2);
      ctx.fill();
      // Lower hind wings
      ctx.beginPath();
      ctx.ellipse(x - sz * 0.65, y + sz * 0.38 - flap * 0.6, sz * 0.45, sz * 0.22, -0.5, 0, Math.PI * 2);
      ctx.ellipse(x + sz * 0.65, y + sz * 0.38 - flap * 0.6, sz * 0.45, sz * 0.22, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 2. Two curved bug antennae (觸角)
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = Math.max(1.4, sz * 0.15);
      ctx.beginPath();
      ctx.moveTo(x - sz * 0.22, y - sz * 0.55);
      ctx.quadraticCurveTo(x - sz * 0.55, y - sz * 1.1, x - sz * 0.75, y - sz * 0.95);
      ctx.moveTo(x + sz * 0.22, y - sz * 0.55);
      ctx.quadraticCurveTo(x + sz * 0.55, y - sz * 1.1, x + sz * 0.75, y - sz * 0.95);
      ctx.stroke();

      // 3. Segmented insect thorax & abdomen
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.ellipse(x, y + sz * 0.05, sz * 0.46, sz * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bee / bug dark stripes across abdomen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - sz * 0.38, y + sz * 0.12, sz * 0.76, sz * 0.15);
      ctx.fillRect(x - sz * 0.3, y + sz * 0.4, sz * 0.6, sz * 0.14);

      // 4. Mandibles / pincers pointing down + glowing compound eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x - sz * 0.22, y - sz * 0.28, sz * 0.18, 0, Math.PI * 2);
      ctx.arc(x + sz * 0.22, y - sz * 0.28, sz * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(x - sz * 0.22, y - sz * 0.28, sz * 0.09, 0, Math.PI * 2);
      ctx.arc(x + sz * 0.22, y - sz * 0.28, sz * 0.09, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Draw falling powerups (0=NPU weapon, 1=shield, 2=Ray-Tracing beam)
    if (frame.powerups) {
      for (const [ux, uy, kind] of frame.powerups) {
        const x = px(ux);
        const y = px(uy);
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = kind === 2 ? '#22d3ee' : kind === 0 ? '#fbbf24' : '#f472b6';
        ctx.font = `${Math.max(15, Math.floor(s * 0.068))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(kind === 2 ? '🔆' : kind === 0 ? '⚡' : '💖', x, y);
        ctx.restore();
      }
    }

    // Hardware Ray-Tracing Piercing Laser Beam!
    if (typeof frame.rayBeamX === 'number') {
      const rx = px(frame.rayBeamX);
      ctx.save();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 24;
      ctx.fillRect(rx - s * 0.045, 0, s * 0.09, px(88));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(rx - s * 0.015, 0, s * 0.03, px(88));
      ctx.restore();
    }

    // APU AI Homing Missiles (glowing MediaTek Orange diamonds)
    if (frame.missiles && frame.missiles.length > 0) {
      ctx.save();
      ctx.fillStyle = '#f39800';
      ctx.shadowColor = '#f39800';
      ctx.shadowBlur = 14;
      for (const [mx, my] of frame.missiles) {
        const x = px(mx);
        const y = px(my);
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 4, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 4, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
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

    // Player Ace Starfighter (天璣旗艦戰機) at y = 90
    const shipX = px(frame.shipX);
    const shipY = px(90);
    const sw = Math.max(12, s * 0.052);
    const flame = sw * (0.55 + Math.sin(nowMs / 45) * 0.22);

    ctx.save();
    // 1. Twin animated afterburner flames
    ctx.fillStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 14;
    for (const offset of [-sw * 0.34, sw * 0.34]) {
      ctx.beginPath();
      ctx.moveTo(shipX + offset - sw * 0.14, shipY + sw * 0.55);
      ctx.lineTo(shipX + offset, shipY + sw * 0.55 + flame);
      ctx.lineTo(shipX + offset + sw * 0.14, shipY + sw * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(shipX - sw * 0.14, shipY + sw * 0.58);
    ctx.lineTo(shipX, shipY + sw * 0.62 + flame * 1.15);
    ctx.lineTo(shipX + sw * 0.14, shipY + sw * 0.58);
    ctx.closePath();
    ctx.fill();

    // 2. Swept main wings & wingtip cannons
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - sw * 1.25); // sharp nose
    ctx.lineTo(shipX + sw * 0.32, shipY - sw * 0.35);
    ctx.lineTo(shipX + sw * 1.35, shipY + sw * 0.45); // right outer wingtip
    ctx.lineTo(shipX + sw * 1.18, shipY + sw * 0.78);
    ctx.lineTo(shipX + sw * 0.48, shipY + sw * 0.52);
    ctx.lineTo(shipX + sw * 0.32, shipY + sw * 0.72);
    ctx.lineTo(shipX - sw * 0.32, shipY + sw * 0.72);
    ctx.lineTo(shipX - sw * 0.48, shipY + sw * 0.52);
    ctx.lineTo(shipX - sw * 1.18, shipY + sw * 0.78);
    ctx.lineTo(shipX - sw * 1.35, shipY + sw * 0.45); // left outer wingtip
    ctx.lineTo(shipX - sw * 0.32, shipY - sw * 0.35);
    ctx.closePath();
    ctx.fill();

    // 3. White armor fuselage overlay
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - sw * 1.18);
    ctx.lineTo(shipX + sw * 0.36, shipY + sw * 0.42);
    ctx.lineTo(shipX, shipY + sw * 0.58);
    ctx.lineTo(shipX - sw * 0.36, shipY + sw * 0.42);
    ctx.closePath();
    ctx.fill();

    // 4. MediaTek Orange wing accent stripes & wingtip gun barrels
    ctx.fillStyle = '#f39800';
    ctx.fillRect(shipX - sw * 1.15, shipY + sw * 0.05, sw * 0.16, sw * 0.52);
    ctx.fillRect(shipX + sw * 0.99, shipY + sw * 0.05, sw * 0.16, sw * 0.52);
    if ((frame.weaponLevel || 1) >= 2) {
      // Glowing upgraded wingtip cannons at NPU LV2+
      ctx.fillStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 10;
      ctx.fillRect(shipX - sw * 1.13, shipY - sw * 0.2, sw * 0.12, sw * 0.32);
      ctx.fillRect(shipX + sw * 1.01, shipY - sw * 0.2, sw * 0.12, sw * 0.32);
    }

    // 5. Glowing cyan cockpit canopy
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(shipX, shipY - sw * 0.22, sw * 0.17, sw * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(shipX - sw * 0.04, shipY - sw * 0.32, sw * 0.06, sw * 0.15, 0, 0, Math.PI * 2);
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
