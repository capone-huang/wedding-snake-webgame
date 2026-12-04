import React, { useEffect, useRef, useState } from 'react';
import type { DodgeLiveFrame } from '../../../shared/types';

interface DodgeCanvasProps {
  frame?: DodgeLiveFrame;
  color?: string;
  size?: number;
  responsive?: boolean;
  placeholderText?: string;
}

export const DodgeCanvas: React.FC<DodgeCanvasProps> = ({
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

    // Deep neon cyber background (cyan-tinted during MiraVision Bullet-Time!)
    const grad = ctx.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.72);
    if (frame?.slowMo) {
      grad.addColorStop(0, '#083344');
      grad.addColorStop(1, '#050c1a');
    } else {
      grad.addColorStop(0, '#131633');
      grad.addColorStop(1, '#070914');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);

    // Subtle radar rings
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.12)';
    ctx.lineWidth = 1;
    for (const r of [0.18, 0.34, 0.48]) {
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * r, 0, Math.PI * 2);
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

    const px = (v: number) => (v / 100) * s;

    // Collectible energy orbs
    for (const [ox, oy] of frame.orbs) {
      ctx.save();
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(px(ox), px(oy), Math.max(4, s * 0.022), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Incoming neon red hazards
    for (const [hx, hy, hr] of frame.hazards) {
      ctx.save();
      ctx.fillStyle = '#f43f5e';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(px(hx), px(hy), Math.max(4, px(hr)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath();
      ctx.arc(px(hx), px(hy), Math.max(2, px(hr) * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player neon ship/orb
    const [ux, uy] = frame.player;
    ctx.save();
    if (frame.shield) {
      // HyperEngine 1-Hit Orange Energy Shield
      ctx.strokeStyle = '#f39800';
      ctx.shadowColor = '#f39800';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px(ux), px(uy), Math.max(11, s * 0.056), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(px(ux), px(uy), Math.max(6, s * 0.032), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px(ux), px(uy), Math.max(3, s * 0.015), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (frame.slowMo) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.fillStyle = '#67e8f9';
      ctx.font = `900 ${Math.max(11, Math.floor(s * 0.04))}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('⚡ MIRAVISION 144Hz 慢動作', 10, 8);
      ctx.restore();
    }

    // Subtle MTK watermark
    ctx.fillStyle = 'rgba(243, 152, 0, 0.08)';
    ctx.font = `900 ${Math.max(13, Math.floor(s * 0.065))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MTK BUG DODGE', s / 2, s / 2);

    if (!frame.alive) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#fca5a5';
      ctx.font = `900 ${Math.max(18, Math.floor(s * 0.072))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💀 被 P0 BUG 抓到了!', s / 2, s / 2);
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
