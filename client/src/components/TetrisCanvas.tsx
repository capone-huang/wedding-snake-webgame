import React, { useEffect, useRef, useState } from 'react';
import type { TetrisLiveFrame } from '../../../shared/types';

interface TetrisCanvasProps {
  frame?: TetrisLiveFrame;
  color?: string;
  size?: number;
  responsive?: boolean;
  placeholderText?: string;
}

const COLS = 10;
const ROWS = 20;

export const TETRIS_COLORS: Record<number, { fill: string; glow: string; label: string }> = {
  1: { fill: '#22d3ee', glow: '#06b6d4', label: '5G' }, // I - 5G Modem Bus
  2: { fill: '#fbbf24', glow: '#f59e0b', label: 'DM' }, // O - Dimensity Core
  3: { fill: '#a855f7', glow: '#9333ea', label: 'AI' }, // T - AI NPU
  4: { fill: '#22c55e', glow: '#16a34a', label: 'APU' }, // S - APU Engine
  5: { fill: '#f43f5e', glow: '#e11d48', label: 'GPU' }, // Z - Ray-Tracing GPU
  6: { fill: '#3b82f6', glow: '#2563eb', label: 'WF7' }, // J - Wi-Fi 7 RF
  7: { fill: '#f39800', glow: '#ea580c', label: 'ASIC' }, // L - Custom ASIC
};

const NEXT_SHAPES: Record<number, [number, number][]> = {
  1: [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ],
  2: [
    [1, 0],
    [2, 0],
    [1, 1],
    [2, 1],
  ],
  3: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  4: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  5: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  6: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  7: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
};

function drawChipBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  colorId: number,
  ghost = false,
) {
  const spec = TETRIS_COLORS[colorId] || TETRIS_COLORS[7];
  const pad = Math.max(1, cell * 0.08);
  const bx = x + pad;
  const by = y + pad;
  const bw = cell - pad * 2;
  const bh = cell - pad * 2;
  const r = Math.max(2, cell * 0.16);

  if (ghost) {
    ctx.save();
    ctx.strokeStyle = spec.fill;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx + 0.5, by + 0.5, bw - 1, bh - 1, r);
    ctx.stroke();
    ctx.fillStyle = spec.fill;
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.fillStyle = spec.fill;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, r);
  ctx.fill();

  // Top-left metallic highlight bevel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(bx + 1, by + 1, bw - 2, Math.max(2, bh * 0.22));

  // Inner dark silicon die square
  const inset = bw * 0.24;
  ctx.fillStyle = 'rgba(9, 13, 26, 0.36)';
  ctx.beginPath();
  ctx.roundRect(bx + inset, by + inset, bw - inset * 2, bh - inset * 2, Math.max(1, r * 0.5));
  ctx.fill();

  // Tiny metallic contact dot in center
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(x + cell * 0.45, y + cell * 0.45, Math.max(1.5, cell * 0.1), Math.max(1.5, cell * 0.1));
  ctx.restore();
}

export const TetrisCanvas: React.FC<TetrisCanvasProps> = ({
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

    // Outer MediaTek PCB Dark Slate Background
    const bgGrad = ctx.createLinearGradient(0, 0, s, s);
    bgGrad.addColorStop(0, '#070b18');
    bgGrad.addColorStop(1, '#11162b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, s, s);

    // Compute 10x20 Silicon Matrix geometry (left ~56%) + HUD Sidebar (right ~36%)
    const padY = Math.max(8, Math.floor(s * 0.032));
    const cell = Math.floor((s - padY * 2) / ROWS);
    const boardW = cell * COLS;
    const boardH = cell * ROWS;
    const boardX = Math.max(10, Math.floor(s * 0.055));
    const boardY = Math.floor((s - boardH) / 2);

    // Subtle PCB decorative trace lines outside the matrix
    ctx.strokeStyle = 'rgba(243, 152, 0, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const y = boardY + (boardH / 6) * i + 12;
      ctx.beginPath();
      ctx.moveTo(boardX + boardW, y);
      ctx.lineTo(s - 6, y);
      ctx.stroke();
    }

    // Matrix die background
    ctx.fillStyle = '#060a14';
    ctx.fillRect(boardX, boardY, boardW, boardH);

    // Matrix grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(boardX + c * cell, boardY);
      ctx.lineTo(boardX + c * cell, boardY + boardH);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(boardX, boardY + r * cell);
      ctx.lineTo(boardX + boardW, boardY + r * cell);
      ctx.stroke();
    }

    // Matrix glowing wafer frame
    ctx.strokeStyle = 'rgba(243, 152, 0, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(boardX - 1, boardY - 1, boardW + 2, boardH + 2);

    if (!frame) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = `700 ${Math.max(13, Math.floor(s * 0.048))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(placeholderText, s / 2, s / 2);
      return;
    }

    // 1. Draw locked grid cells
    const gridStr = frame.grid || '';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = gridStr.charCodeAt(r * COLS + c) - 48;
        if (ch >= 1 && ch <= 7) {
          drawChipBlock(ctx, boardX + c * cell, boardY + r * cell, cell, ch, false);
        }
      }
    }

    // 2. Draw ghost landing preview
    if (frame.alive && frame.ghostCells) {
      for (const [gc, gr] of frame.ghostCells) {
        if (gr >= 0 && gr < ROWS && gc >= 0 && gc < COLS) {
          drawChipBlock(
            ctx,
            boardX + gc * cell,
            boardY + gr * cell,
            cell,
            frame.activeColor,
            true,
          );
        }
      }
    }

    // 3. Draw active falling piece
    if (frame.activeCells) {
      for (const [ac, ar] of frame.activeCells) {
        if (ar >= 0 && ar < ROWS && ac >= 0 && ac < COLS) {
          drawChipBlock(
            ctx,
            boardX + ac * cell,
            boardY + ar * cell,
            cell,
            frame.activeColor,
            false,
          );
        }
      }
    }

    // 4. Right MediaTek Telemetry Sidebar
    const sideX = boardX + boardW + Math.max(10, Math.floor(s * 0.035));
    const sideW = s - sideX - Math.max(8, Math.floor(s * 0.032));

    if (sideW >= 54) {
      // Brand chip badge
      ctx.fillStyle = 'rgba(243, 152, 0, 0.16)';
      ctx.strokeStyle = 'rgba(243, 152, 0, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(sideX, boardY, sideW, Math.max(26, s * 0.11), 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f39800';
      ctx.font = `900 ${Math.max(9, Math.floor(sideW * 0.14))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MEDIATEK', sideX + sideW / 2, boardY + Math.max(10, s * 0.04));
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 ${Math.max(8, Math.floor(sideW * 0.11))}px system-ui, sans-serif`;
      ctx.fillText('2nm SoC FAB', sideX + sideW / 2, boardY + Math.max(19, s * 0.08));

      // NEXT Piece Box
      const nextTop = boardY + Math.max(34, s * 0.14);
      const nextH = Math.max(62, s * 0.25);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(sideX, nextTop, sideW, nextH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = `800 ${Math.max(9, Math.floor(sideW * 0.12))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('NEXT MODULE', sideX + sideW / 2, nextTop + 6);

      const nextSpec = TETRIS_COLORS[frame.nextPiece] || TETRIS_COLORS[1];
      const nextCells = NEXT_SHAPES[frame.nextPiece] || NEXT_SHAPES[1];
      const miniCell = Math.max(8, Math.floor(Math.min(sideW * 0.2, nextH * 0.24)));
      const minC = Math.min(...nextCells.map(([c]) => c));
      const maxC = Math.max(...nextCells.map(([c]) => c));
      const minR = Math.min(...nextCells.map(([, r]) => r));
      const maxR = Math.max(...nextCells.map(([, r]) => r));
      const shapeW = (maxC - minC + 1) * miniCell;
      const shapeH = (maxR - minR + 1) * miniCell;
      const ox = sideX + (sideW - shapeW) / 2;
      const oy = nextTop + (nextH + 14 - shapeH) / 2;
      for (const [nc, nr] of nextCells) {
        drawChipBlock(
          ctx,
          ox + (nc - minC) * miniCell,
          oy + (nr - minR) * miniCell,
          miniCell,
          frame.nextPiece,
          false,
        );
      }

      ctx.fillStyle = nextSpec.fill;
      ctx.font = `800 ${Math.max(8, Math.floor(sideW * 0.11))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(nextSpec.label, sideX + sideW / 2, nextTop + nextH - 4);

      // Stats cards (LINES & COMBO)
      const statTop = nextTop + nextH + Math.max(10, s * 0.035);
      const statH = Math.max(40, s * 0.16);

      const drawStatCard = (y: number, label: string, val: string, valColor: string) => {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(sideX, y, sideW, statH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.font = `700 ${Math.max(8, Math.floor(sideW * 0.115))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(label, sideX + sideW / 2, y + 6);

        ctx.fillStyle = valColor;
        ctx.font = `900 ${Math.max(13, Math.floor(sideW * 0.24))}px system-ui, sans-serif`;
        ctx.textBaseline = 'bottom';
        ctx.fillText(val, sideX + sideW / 2, y + statH - 6);
      };

      drawStatCard(statTop, 'LINES 消除', `${frame.lines}`, '#38bdf8');
      drawStatCard(
        statTop + statH + Math.max(8, s * 0.03),
        'COMBO 連消',
        frame.combo > 1 ? `🔥 x${frame.combo}` : `x${Math.max(1, frame.combo)}`,
        frame.combo > 1 ? '#fb7185' : color,
      );

      // Bottom Tape-Out legend
      const tipY = boardY + boardH - 6;
      if (tipY > statTop + statH * 2 + 24) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
        ctx.font = `800 ${Math.max(8, Math.floor(sideW * 0.11))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('4-LINE', sideX + sideW / 2, tipY - 12);
        ctx.fillText('TAPE-OUT!', sideX + sideW / 2, tipY);
      }
    }

    // 5. Line Clear Celebration Flash Banner
    if (frame.clearText && frame.alive) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      const bw = boardW * 0.94;
      const bh = Math.max(28, s * 0.11);
      const bx = boardX + (boardW - bw) / 2;
      const by = boardY + boardH * 0.38;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.font = `900 ${Math.max(11, Math.floor(bw * 0.12))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(frame.clearText, bx + bw / 2, by + bh / 2);
      ctx.restore();
    }

    // 6. Game Over Overlay
    if (!frame.alive) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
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
