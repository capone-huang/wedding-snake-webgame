import React, { useEffect, useRef, useState } from 'react';
import type { ViceCityLiveFrame } from '../../../shared/types';

interface ViceCityCanvasProps {
  frame?: ViceCityLiveFrame;
  color?: string;
  size?: number;
  responsive?: boolean;
  placeholderText?: string;
}

export const ViceCityCanvas: React.FC<ViceCityCanvasProps> = ({
  frame,
  color = '#f472b6',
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

    // Vice City Miami sunset neon side strips
    const bgGrad = ctx.createLinearGradient(0, 0, 0, s);
    bgGrad.addColorStop(0, '#3b0764');
    bgGrad.addColorStop(0.5, '#831843');
    bgGrad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, s, s);

    // Highway asphalt (x = 12%..88%)
    const roadLeft = s * 0.12;
    const roadWidth = s * 0.76;
    ctx.fillStyle = '#0f1324';
    ctx.fillRect(roadLeft, 0, roadWidth, s);

    // Glowing neon cyan/pink highway edges
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(roadLeft - 3, 0, 3, s);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(roadLeft + roadWidth, 0, 3, s);

    // Animated dashed lane markers (4 lanes)
    const speedFactor = frame?.nitroActive ? 2.1 : 1;
    const scroll = ((Date.now() * 0.14 * speedFactor) % 40) * (s / 280);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = Math.max(2, s * 0.008);
    ctx.setLineDash([s * 0.06, s * 0.08]);
    ctx.lineDashOffset = -scroll;
    for (let lane = 1; lane <= 3; lane++) {
      const lx = roadLeft + (roadWidth / 4) * lane;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, s);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Palm tree silhouettes scrolling on sides
    const palmScroll = ((Date.now() * 0.11 * speedFactor) % 100) * (s / 100);
    ctx.font = `${Math.max(14, Math.floor(s * 0.065))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      const py = ((i * 25 + palmScroll) % 110) - 5;
      ctx.fillText('🌴', s * 0.06, (py / 100) * s);
      ctx.fillText('🌴', s * 0.94, (py / 100) * s);
    }

    if (!frame) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `700 ${Math.max(14, Math.floor(s * 0.05))}px system-ui, sans-serif`;
      ctx.fillText(placeholderText, s / 2, s / 2);
      return;
    }

    const px = (v: number) => (v / 100) * s;
    const sirenRed = Math.floor(Date.now() / 120) % 2 === 0;

    // Draw pickups (cash / diamond / McDonald's fries nitro 🍟)
    for (const [ix, iy, kind] of frame.pickups) {
      const x = px(ix);
      const y = px(iy);
      ctx.save();
      ctx.font = `${Math.max(16, Math.floor(s * 0.078))}px system-ui, sans-serif`;
      ctx.shadowBlur = 12;
      ctx.shadowColor = kind === 1 ? '#38bdf8' : kind === 2 ? '#fbbf24' : '#4ade80';
      ctx.fillText(kind === 1 ? '💎' : kind === 2 ? '🍟' : '💵', x, y);
      ctx.restore();
    }

    // Draw obstacles (0=police cruiser, 1=scooter 機車, 2=pedestrian 行人)
    for (const [ox, oy, kind] of frame.obstacles) {
      const x = px(ox);
      const y = px(oy);
      if (kind === 2) {
        // Crossing Pedestrian (光復路行人)
        ctx.save();
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.beginPath();
        ctx.arc(x, y, s * 0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `${Math.max(18, Math.floor(s * 0.082))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🚶', x, y);
        ctx.restore();
      } else if (kind === 1) {
        // Top-down Commuter Scooter (竹科下班機車)
        const sw = s * 0.048;
        const sh = s * 0.105;
        ctx.save();
        // Scooter body
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(x - sw / 2, y - sh / 2, sw, sh, 6);
        ctx.fill();
        ctx.stroke();
        // Handlebars
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x - sw * 0.9, y - sh * 0.22);
        ctx.lineTo(x + sw * 0.9, y - sh * 0.22);
        ctx.stroke();
        // Rider helmet
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(x, y + sh * 0.05, sw * 0.48, 0, Math.PI * 2);
        ctx.fill();
        // Headlight (front) & red taillight (back)
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#fef08a';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(x, y - sh * 0.48, sw * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.fillRect(x - sw * 0.3, y + sh * 0.44, sw * 0.6, sh * 0.1);
        ctx.restore();
      } else {
        // Police Cruiser with flashing red/blue lightbar
        const cw = s * 0.085;
        const ch = s * 0.13;
        ctx.save();
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x - cw / 2, y - ch / 2, cw, ch, 6);
        ctx.fill();
        ctx.stroke();
        // White doors/roof
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x - cw * 0.42, y - ch * 0.15, cw * 0.84, ch * 0.35);
        // Flashing siren lights
        ctx.shadowBlur = 14;
        ctx.fillStyle = sirenRed ? '#ef4444' : '#3b82f6';
        ctx.shadowColor = ctx.fillStyle;
        ctx.fillRect(x - cw * 0.38, y - ch * 0.06, cw * 0.36, ch * 0.12);
        ctx.fillStyle = sirenRed ? '#3b82f6' : '#ef4444';
        ctx.shadowColor = ctx.fillStyle;
        ctx.fillRect(x + cw * 0.02, y - ch * 0.06, cw * 0.36, ch * 0.12);
        ctx.restore();
      }
    }

    // Draw player Vice City sports car at y = 84
    const carX = px(frame.carX);
    const carY = px(84);
    const cw = s * 0.088;
    const ch = s * 0.14;

    // Draw Dimensity Auto ADAS Forward Radar Cone when ready!
    if (frame.adasReady && frame.alive) {
      ctx.save();
      const coneGrad = ctx.createLinearGradient(carX, carY - ch * 0.5, carX, carY - ch * 2.4);
      coneGrad.addColorStop(0, 'rgba(34, 197, 94, 0.35)');
      coneGrad.addColorStop(1, 'rgba(34, 197, 94, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(carX, carY - ch * 0.45);
      ctx.lineTo(carX - cw * 1.15, carY - ch * 2.3);
      ctx.lineTo(carX + cw * 1.15, carY - ch * 2.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    if (frame.nitroActive) {
      // Cyan/gold Nitro flame aura
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(carX - cw * 0.3, carY + ch * 0.5);
      ctx.lineTo(carX, carY + ch * 0.95);
      ctx.lineTo(carX + cw * 0.3, carY + ch * 0.5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
    }

    // Sports car body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(carX - cw / 2, carY - ch / 2, cw, ch, 8);
    ctx.fill();
    // Windshield
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(carX - cw * 0.36, carY - ch * 0.28, cw * 0.72, ch * 0.25, 3);
    ctx.fill();
    // Headlights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(carX - cw * 0.38, carY - ch * 0.5, cw * 0.22, ch * 0.08);
    ctx.fillRect(carX + cw * 0.16, carY - ch * 0.5, cw * 0.22, ch * 0.08);
    ctx.restore();

    // Top-left ADAS status badge
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `900 ${Math.max(11, Math.floor(s * 0.042))}px system-ui, sans-serif`;
    if (frame.adasSaved) {
      ctx.fillStyle = '#4ade80';
      ctx.fillText('🛡️ ADAS 緊急自動閃避!', 10, 8);
    } else if (frame.adasReady) {
      ctx.fillStyle = '#86efac';
      ctx.fillText('🛡️ ADAS 就緒', 10, 8);
    }

    // Top-right Wanted Stars (GTA style!)
    const stars = Math.max(1, Math.min(5, frame.stars));
    const starText = '★'.repeat(stars) + '☆'.repeat(5 - stars);
    ctx.fillStyle = '#fbbf24';
    ctx.font = `900 ${Math.max(13, Math.floor(s * 0.052))}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(starText, s - 12, 8);

    // Subtle Dimensity Auto road paint
    ctx.fillStyle = 'rgba(243, 152, 0, 0.14)';
    ctx.font = `900 ${Math.max(11, Math.floor(s * 0.048))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DIMENSITY AUTO', s / 2, s * 0.5);

    // Classic BUSTED / WASTED overlay
    if (!frame.alive) {
      ctx.fillStyle = 'rgba(10, 10, 20, 0.78)';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#f39800';
      ctx.font = `900 ${Math.max(22, Math.floor(s * 0.095))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BUSTED!', s / 2, s * 0.42);
      ctx.fillStyle = '#fda4af';
      ctx.font = `800 ${Math.max(13, Math.floor(s * 0.048))}px system-ui, sans-serif`;
      ctx.fillText('被抓回去加班啦！', s / 2, s * 0.53);
      ctx.fillStyle = '#fbbf24';
      ctx.font = `800 ${Math.max(14, Math.floor(s * 0.052))}px system-ui, sans-serif`;
      ctx.fillText(`年終獎金 $${frame.score}`, s / 2, s * 0.64);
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
            border: '2px solid rgba(244,114,182,0.45)',
            display: 'block',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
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
        border: '1px solid rgba(244,114,182,0.4)',
        display: 'block',
        boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
      }}
    />
  );
};
