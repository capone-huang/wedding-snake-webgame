import React, { useEffect, useRef, useState } from 'react';
import type { FlappyLiveFrame } from '../../../shared/types';

interface FlappyCanvasProps {
  frame?: FlappyLiveFrame;
  color?: string;
  size?: number;
  responsive?: boolean;
  placeholderText?: string;
}

const SKYLINE_BUILDINGS: [number, number, number][] = [
  [0, 14, 18],
  [13, 10, 26],
  [22, 16, 15],
  [37, 12, 30],
  [48, 15, 20],
  [62, 11, 24],
  [72, 18, 17],
  [89, 13, 28],
];

const TOWER_LABELS = ['2nm', 'NPU', '5G', 'APU'];

export const FlappyCanvas: React.FC<FlappyCanvasProps> = ({
  frame,
  color = '#f39800',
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

    const px = (v: number) => (v / 100) * s;
    const nowMs = Date.now();
    const isTurbo = Boolean(frame?.turbo);

    // 1. Cyber Silicon Fab Sky Background
    const skyGrad = ctx.createLinearGradient(0, 0, 0, s);
    if (isTurbo) {
      skyGrad.addColorStop(0, '#07243c');
      skyGrad.addColorStop(0.55, '#132447');
      skyGrad.addColorStop(1, '#2b1908');
    } else {
      skyGrad.addColorStop(0, '#070b1a');
      skyGrad.addColorStop(0.6, '#111833');
      skyGrad.addColorStop(1, '#1e162b');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, s, s);

    // Subtle glowing PCB circuit grid in sky
    ctx.strokeStyle = isTurbo ? 'rgba(56, 189, 248, 0.14)' : 'rgba(243, 152, 0, 0.08)';
    ctx.lineWidth = 1;
    const gridStep = s / 10;
    const bgScroll = ((nowMs / (isTurbo ? 18 : 38)) % gridStep);
    for (let x = -bgScroll; x < s; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, px(92));
      ctx.stroke();
    }
    for (let y = gridStep; y < px(92); y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y);
      ctx.stroke();
    }

    // Parallax Hsinchu Science Park / Fab Skyline Silhouette
    const skylineShift = (nowMs / (isTurbo ? 45 : 95)) % 100;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    for (let rep = 0; rep < 2; rep++) {
      for (const [bx, bw, bh] of SKYLINE_BUILDINGS) {
        const rx = px(bx - skylineShift + rep * 100);
        const ry = px(92 - bh);
        ctx.fillRect(rx, ry, px(bw), px(bh));
        // Tiny fab window lights
        ctx.fillStyle = isTurbo ? 'rgba(56, 189, 248, 0.28)' : 'rgba(243, 152, 0, 0.22)';
        for (let wy = ry + 5; wy < px(90); wy += 7) {
          ctx.fillRect(rx + 3, wy, Math.max(2, px(bw) - 6), 2);
        }
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      }
    }

    // Watermark
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.font = `900 ${Math.max(16, Math.floor(s * 0.095))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEDIATEK', s / 2, s * 0.42);
    ctx.font = `800 ${Math.max(10, Math.floor(s * 0.045))}px system-ui, sans-serif`;
    ctx.fillText('DIMENSITY 2nm FAB', s / 2, s * 0.51);
    ctx.restore();

    // Ground silicon conveyor belt (y = 92..100)
    ctx.fillStyle = '#0c1222';
    ctx.fillRect(0, px(92), s, px(8));
    ctx.strokeStyle = isTurbo ? '#22d3ee' : '#f39800';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, px(92));
    ctx.lineTo(s, px(92));
    ctx.stroke();

    const groundShift = (nowMs / (isTurbo ? 10 : 20)) % 12;
    ctx.strokeStyle = isTurbo ? 'rgba(34, 211, 238, 0.5)' : 'rgba(243, 152, 0, 0.42)';
    ctx.lineWidth = 2;
    for (let gx = -groundShift; gx < 112; gx += 12) {
      ctx.beginPath();
      ctx.moveTo(px(gx), px(92.5));
      ctx.lineTo(px(gx - 4), px(99.5));
      ctx.stroke();
    }

    if (!frame) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = `700 ${Math.max(14, Math.floor(s * 0.05))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(placeholderText, s / 2, s / 2);
      return;
    }

    // 2. Draw 2nm Wafer Towers (Pipes)
    const pipeW = px(11);
    const capW = px(13.2);
    const capH = px(3.6);
    frame.pipes.forEach(([pipeX, gapY, gapH]) => {
      const cx = px(pipeX);
      const topBottom = px(gapY - gapH / 2);
      const botTop = px(gapY + gapH / 2);
      const groundY = px(92);

      const drawTower = (yStart: number, height: number, isTop: boolean) => {
        if (height <= 0) return;
        const xLeft = cx - pipeW / 2;

        // Metallic silicon body gradient
        const grad = ctx.createLinearGradient(xLeft, 0, xLeft + pipeW, 0);
        grad.addColorStop(0, '#1e293b');
        grad.addColorStop(0.3, '#334155');
        grad.addColorStop(0.7, '#1e293b');
        grad.addColorStop(1, '#0f172a');
        ctx.fillStyle = grad;
        ctx.fillRect(xLeft, yStart, pipeW, height);

        // Glowing neon circuit stripe down the tower
        ctx.fillStyle = isTurbo ? 'rgba(34, 211, 238, 0.7)' : 'rgba(243, 152, 0, 0.65)';
        ctx.fillRect(xLeft + pipeW * 0.16, yStart, Math.max(2, pipeW * 0.1), height);

        // Tower side border
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(xLeft, yStart, pipeW, height);

        // Heatsink cap at the gap opening
        const capY = isTop ? yStart + height - capH : yStart;
        const capGrad = ctx.createLinearGradient(cx - capW / 2, 0, cx + capW / 2, 0);
        capGrad.addColorStop(0, '#b45309');
        capGrad.addColorStop(0.45, '#f39800');
        capGrad.addColorStop(1, '#92400e');
        ctx.fillStyle = isTurbo ? '#0284c7' : capGrad;
        ctx.fillRect(cx - capW / 2, capY, capW, capH);
        ctx.strokeStyle = isTurbo ? '#7dd3fc' : '#fde68a';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cx - capW / 2, capY, capW, capH);

        // Subtle tech label on bottom tower (deterministic per pipe so it won't shift when earlier pipes despawn)
        if (!isTop && height > px(14)) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.font = `800 ${Math.max(8, Math.floor(s * 0.028))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(TOWER_LABELS[Math.abs(Math.round(gapY)) % TOWER_LABELS.length], cx, capY + capH + 4);
        }
      };

      drawTower(0, topBottom, true);
      drawTower(botTop, groundY - botTop, false);
    });

    // 3. Draw Pickups (MTK Gold Coins & Wi-Fi 7 Turbo Orbs)
    for (const [ux, uy, kind] of frame.pickups) {
      const x = px(ux);
      const y = px(uy);
      const pulse = 1 + Math.sin(nowMs / 120 + ux) * 0.12;
      ctx.save();
      if (kind === 1) {
        // Wi-Fi 7 Turbo Orb
        const r = Math.max(7, s * 0.032) * pulse;
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 16;
        ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
        ctx.beginPath();
        ctx.arc(x, y, r * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = `${Math.max(12, Math.floor(s * 0.05))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', x, y + 1);
      } else {
        // MTK Gold Coin
        const r = Math.max(6, s * 0.027) * pulse;
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#78350f';
        ctx.font = `900 ${Math.max(8, Math.floor(r * 1.25))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('M', x, y + 0.5);
      }
      ctx.restore();
    }

    // 4. Draw Dimensity Microchip Bird at x = 26, y = frame.birdY
    const bx = px(26);
    const by = px(frame.birdY);
    const br = Math.max(8, s * 0.036);
    const angle = Math.max(-0.55, Math.min(1.05, frame.birdVy * 0.014));
    const blinkHide = frame.invincible && !isTurbo && Math.floor(nowMs / 75) % 2 === 0;

    if (!blinkHide) {
      ctx.save();
      ctx.translate(bx, by);

      // Wi-Fi 7 Turbo Speed Flame & Sonic Cone
      if (isTurbo) {
        ctx.save();
        ctx.fillStyle = 'rgba(34, 211, 238, 0.32)';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(0, 0, br * 1.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Jet exhaust cone
        ctx.fillStyle = '#f39800';
        ctx.beginPath();
        ctx.moveTo(-br * 1.1, -br * 0.55);
        ctx.lineTo(-br * (2.6 + Math.sin(nowMs / 40) * 0.5), 0);
        ctx.lineTo(-br * 1.1, br * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (frame.shield) {
        // HyperEngine Shield Bubble
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, br * 1.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(angle);

      // Gold silicon package pins
      ctx.fillStyle = '#fbbf24';
      for (const offset of [-0.55, 0, 0.55]) {
        ctx.fillRect(offset * br - 1.5, -br * 1.15, 3, br * 0.35);
        ctx.fillRect(offset * br - 1.5, br * 0.8, 3, br * 0.35);
      }

      // Main microchip bird body (rounded square / SoC die)
      ctx.shadowColor = isTurbo ? '#22d3ee' : '#f39800';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = isTurbo ? '#38bdf8' : '#f39800';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-br * 1.05, -br * 0.88, br * 2.1, br * 1.76, br * 0.48);
      ctx.fill();
      ctx.stroke();

      // Inner player-colored Dimensity core glow
      ctx.shadowBlur = 0;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-br * 0.65, -br * 0.52, br * 1.05, br * 1.04, br * 0.25);
      ctx.fill();

      // Flapping holographic cyber wing
      const wingAngle = frame.birdVy < 0 ? -0.55 : Math.sin(nowMs / 85) * 0.35;
      ctx.save();
      ctx.translate(-br * 0.25, br * 0.05);
      ctx.rotate(wingAngle);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(-br * 0.25, 0, br * 0.68, br * 0.34, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Glowing cyber eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(br * 0.48, -br * 0.22, br * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(br * 0.58, -br * 0.22, br * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // MediaTek orange aerodynamic beak
      ctx.fillStyle = '#f39800';
      ctx.beginPath();
      ctx.moveTo(br * 0.98, -br * 0.22);
      ctx.lineTo(br * 1.52, br * 0.05);
      ctx.lineTo(br * 0.98, br * 0.32);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 5. Top HUD Badges on Canvas
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `800 ${Math.max(10, Math.floor(s * 0.038))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`🏭 晶圓塔 ${frame.pipesCleared}`, 10, 8);

    ctx.textAlign = 'right';
    if (isTurbo) {
      ctx.fillStyle = '#22d3ee';
      ctx.fillText('⚡ WI-FI 7 渦輪無敵', s - 10, 8);
    } else if (frame.shield) {
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('🛡️ 護盾就緒', s - 10, 8);
    }

    // Ready-to-takeoff prompt
    if (frame.ready && frame.alive) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.beginPath();
      ctx.roundRect(s * 0.16, s * 0.62, s * 0.68, s * 0.13, 12);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.font = `900 ${Math.max(13, Math.floor(s * 0.05))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👆 點擊螢幕起飛！', s / 2, s * 0.685);
      ctx.restore();
    }

    // Game Over Overlay
    if (!frame.alive) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#fca5a5';
      ctx.font = `900 ${Math.max(20, Math.floor(s * 0.082))}px system-ui, sans-serif`;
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
