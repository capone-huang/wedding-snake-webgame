import React, { useEffect, useRef, useState } from 'react';
import type { Direction, SnakeLiveFrame } from '../../../shared/types';

interface LiveBoardCanvasProps {
  frame?: SnakeLiveFrame;
  color?: string;
  /** Fixed pixel size, or omit when responsive=true to auto-fill container */
  size?: number;
  responsive?: boolean;
  placeholderText?: string;
}

function drawSnakeEyes(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  cell: number,
  dir: Direction,
): void {
  const r = Math.max(2, cell * 0.13);
  let e1: [number, number];
  let e2: [number, number];

  if (dir === 'RIGHT') {
    e1 = [hx + cell * 0.72, hy + cell * 0.3];
    e2 = [hx + cell * 0.72, hy + cell * 0.7];
  } else if (dir === 'LEFT') {
    e1 = [hx + cell * 0.28, hy + cell * 0.3];
    e2 = [hx + cell * 0.28, hy + cell * 0.7];
  } else if (dir === 'UP') {
    e1 = [hx + cell * 0.3, hy + cell * 0.28];
    e2 = [hx + cell * 0.7, hy + cell * 0.28];
  } else {
    e1 = [hx + cell * 0.3, hy + cell * 0.72];
    e2 = [hx + cell * 0.7, hy + cell * 0.72];
  }

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(e1[0], e1[1], r, 0, Math.PI * 2);
  ctx.arc(e2[0], e2[1], r, 0, Math.PI * 2);
  ctx.fill();
}

export const LiveBoardCanvas: React.FC<LiveBoardCanvasProps> = ({
  frame,
  color = '#22c55e',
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
      const next = Math.max(180, Math.floor(Math.min(rect.width, rect.height || rect.width)));
      setMeasuredSize(next);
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

    const renderSize = measuredSize;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = renderSize * dpr;
    canvas.height = renderSize * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background with subtle radial vignette
    const grad = ctx.createRadialGradient(
      renderSize / 2,
      renderSize / 2,
      renderSize * 0.1,
      renderSize / 2,
      renderSize / 2,
      renderSize * 0.75,
    );
    grad.addColorStop(0, '#111830');
    grad.addColorStop(1, '#080c18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, renderSize, renderSize);

    const gridSize = frame?.gridSize || 20;
    const cell = renderSize / gridSize;

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1;
    for (let i = 1; i < gridSize; i++) {
      const pos = i * cell;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, renderSize);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(renderSize, pos);
      ctx.stroke();
    }

    if (!frame) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = `700 ${Math.max(14, Math.floor(renderSize * 0.05))}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(placeholderText, renderSize / 2, renderSize / 2);
      return;
    }

    // Subtle AI Data Center watermark
    ctx.fillStyle = 'rgba(34, 211, 238, 0.08)';
    ctx.font = `900 ${Math.max(13, Math.floor(renderSize * 0.068))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AI DATA CENTER', renderSize / 2, renderSize / 2);

    // Draw normal food (glowing MediaTek Orange chip core)
    const [fx, fy] = frame.food;
    ctx.save();
    ctx.fillStyle = '#f39800';
    ctx.shadowColor = '#f39800';
    ctx.shadowBlur = Math.max(12, cell * 0.7);
    ctx.beginPath();
    ctx.roundRect(fx * cell + cell * 0.14, fy * cell + cell * 0.14, cell * 0.72, cell * 0.72, 4);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(fx * cell + cell * 0.34, fy * cell + cell * 0.34, cell * 0.32, cell * 0.32);
    ctx.restore();

    // Draw temporary bonus gold item (+50 pts)
    if (frame.bonusFood) {
      const [bx, by] = frame.bonusFood;
      const cx = bx * cell + cell / 2;
      const cy = by * cell + cell / 2;
      const pulse = 0.44 + Math.sin(Date.now() / 120) * 0.06;
      ctx.save();
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = Math.max(14, cell * 0.8);
      ctx.beginPath();
      ctx.moveTo(cx, cy - cell * pulse);
      ctx.lineTo(cx + cell * pulse, cy);
      ctx.lineTo(cx, cy + cell * pulse);
      ctx.lineTo(cx - cell * pulse, cy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Draw CPO Optical Link Portals (AI Data Center Co-Packaged Optics)
    if (frame.portals) {
      for (const [pxCell, pyCell] of frame.portals) {
        const cx = pxCell * cell + cell / 2;
        const cy = pyCell * cell + cell / 2;
        const pulse = 0.4 + Math.sin(Date.now() / 130) * 0.08;
        ctx.save();
        ctx.strokeStyle = '#22d3ee';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 12;
        ctx.lineWidth = Math.max(2, cell * 0.14);
        ctx.beginPath();
        ctx.arc(cx, cy, cell * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#cffafe';
        ctx.font = `900 ${Math.max(7, Math.floor(cell * 0.36))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CPO', cx, cy);
        ctx.restore();
      }
    }

    // Overclock glowing border when 224G SerDes Overclock is active
    if (frame.overclock) {
      ctx.save();
      ctx.strokeStyle = '#f39800';
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, renderSize - 5, renderSize - 5);
      ctx.fillStyle = '#fbbf24';
      ctx.font = `900 ${Math.max(11, Math.floor(renderSize * 0.04))}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('🔥 224G SerDes 超頻 2X · 穿牆', 10, 8);
      ctx.restore();
    }

    // Draw snake body
    const snake = frame.snake;
    const flashAlpha = frame.invincible && Math.floor(Date.now() / 110) % 2 === 0 ? 0.45 : 1;
    const bodyColor = frame.overclock ? '#f39800' : color;

    for (let i = snake.length - 1; i >= 0; i--) {
      const [sx, sy] = snake[i];
      const isHead = i === 0;
      const pad = isHead ? 0.8 : 1.5;
      const x = sx * cell + pad;
      const y = sy * cell + pad;
      const w = cell - pad * 2;

      ctx.fillStyle = isHead ? '#ffffff' : bodyColor;
      ctx.globalAlpha =
        flashAlpha * (isHead ? 1 : Math.max(0.45, 1 - (i / (snake.length + 8)) * 0.5));
      ctx.beginPath();
      ctx.roundRect(x, y, w, w, isHead ? cell * 0.3 : cell * 0.22);
      ctx.fill();

      if (isHead) {
        ctx.globalAlpha = flashAlpha;
        drawSnakeEyes(ctx, sx * cell, sy * cell, cell, frame.direction);
      }
    }
    ctx.globalAlpha = 1;

    // Game Over overlay
    if (!frame.alive) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, renderSize, renderSize);
      ctx.fillStyle = '#fca5a5';
      ctx.font = `900 ${Math.max(20, Math.floor(renderSize * 0.08))}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💀 GAME OVER', renderSize / 2, renderSize / 2);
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
