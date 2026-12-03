import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Socket } from 'socket.io-client';
import { createGameSocket } from '../socket';
import { LiveBoardCanvas } from '../components/LiveBoardCanvas';
import {
  createInitialSnakeState,
  getTickIntervalMs,
  queueDirection,
  stepSnake,
  toLiveFrame,
  type SnakeState,
} from '../game/snakeEngine';
import { soundFX } from '../game/sound';
import type { Direction, GamePhase, LiveBoardFrame, PlayerJoinAck } from '../../../shared/types';

const COLORS = [
  '#22c55e',
  '#38bdf8',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#f97316',
];

const DIR_ARROW: Record<Direction, string> = {
  UP: '⬆️',
  DOWN: '⬇️',
  LEFT: '⬅️',
  RIGHT: '➡️',
};

const SWIPE_THRESHOLD_PX = 18;

export const PlayPage: React.FC = () => {
  const { roomId: paramRoomId } = useParams<{ roomId?: string }>();
  const socketRef = useRef<Socket | null>(null);

  const [roomId, setRoomId] = useState((paramRoomId || '').toUpperCase());
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[Math.floor(Math.random() * COLORS.length)]);
  const [joined, setJoined] = useState(false);
  const [playerId, setPlayerId] = useState<string>('');
  const playerIdRef = useRef<string>('');
  const [error, setError] = useState<string>('');
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);

  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [countdownSec, setCountdownSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState(60);
  const [isStreaming, setIsStreaming] = useState(false);
  const [finalRank, setFinalRank] = useState<{
    rank: number;
    totalPlayers: number;
    score: number;
  } | null>(null);

  // Snake engine ref + React snapshot for rendering
  const snakeRef = useRef<SnakeState>(createInitialSnakeState());
  const [frame, setFrame] = useState<LiveBoardFrame>(() => toLiveFrame(snakeRef.current, ''));
  const [swipeHint, setSwipeHint] = useState<Direction | null>(null);
  const [boardSize, setBoardSize] = useState<number>(() =>
    Math.min(360, Math.max(260, (typeof window !== 'undefined' ? window.innerWidth : 360) - 44)),
  );

  const touchAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const lastSentScoreRef = useRef<{ score: number; alive: boolean }>({ score: -1, alive: true });
  const swipeHintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => {
      setBoardSize(Math.min(380, Math.max(260, window.innerWidth - 44)));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    soundFX.muted = muted;
  }, [muted]);

  useEffect(() => {
    const socket = createGameSocket();
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('game:countdown', (data: { countdownSec: number }) => {
      setPhase('COUNTDOWN');
      setCountdownSec(data.countdownSec);
      setFinalRank(null);
      snakeRef.current = createInitialSnakeState();
      lastSentScoreRef.current = { score: -1, alive: true };
      setFrame(toLiveFrame(snakeRef.current, playerIdRef.current));
      soundFX.countdown(false);
    });

    socket.on('game:start', (data: { remainingSec: number }) => {
      setPhase('PLAYING');
      setRemainingSec(data.remainingSec);
      setFinalRank(null);
      snakeRef.current = createInitialSnakeState();
      lastSentScoreRef.current = { score: 0, alive: true };
      setFrame(toLiveFrame(snakeRef.current, playerIdRef.current));
      soundFX.countdown(true);
    });

    socket.on('game:timer', (data: { remainingSec: number }) => {
      setRemainingSec(data.remainingSec);
      if (data.remainingSec <= 5 && data.remainingSec > 0) {
        soundFX.tick();
      }
    });

    socket.on('game:finish', () => {
      setPhase('FINISHED');
      setIsStreaming(false);
      soundFX.finish();
    });

    socket.on('player:final_rank', (data: { rank: number; totalPlayers: number; score: number }) => {
      setFinalRank(data);
    });

    socket.on('game:reset', () => {
      setPhase('LOBBY');
      setIsStreaming(false);
      setFinalRank(null);
      snakeRef.current = createInitialSnakeState();
      setFrame(toLiveFrame(snakeRef.current, playerIdRef.current));
    });

    socket.on('stream:toggle', (data: { enabled: boolean }) => {
      setIsStreaming(Boolean(data.enabled));
    });

    socket.on('room:kicked', (data: { reason?: string }) => {
      setJoined(false);
      setPhase('LOBBY');
      setIsStreaming(false);
      setFinalRank(null);
      playerIdRef.current = '';
      setPlayerId('');
      setError(data?.reason || '已被移出房間，請重新加入');
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Main Snake auto-move game loop (runs locally at dynamic tick speed)
  useEffect(() => {
    if (phase !== 'PLAYING') return;

    let timerId: number;
    const loop = () => {
      const state = snakeRef.current;
      const now = Date.now();
      const ev = stepSnake(state, now);

      if (ev === 'eat') {
        soundFX.eat(state.combo);
        navigator.vibrate?.(12);
      } else if (ev === 'eat_bonus') {
        soundFX.bonus();
        navigator.vibrate?.([20, 30, 20]);
      } else if (ev === 'crash') {
        soundFX.crash();
        navigator.vibrate?.(80);
      }

      // Sync score/alive only when changed
      if (
        state.score !== lastSentScoreRef.current.score ||
        state.alive !== lastSentScoreRef.current.alive
      ) {
        lastSentScoreRef.current = { score: state.score, alive: state.alive };
        socketRef.current?.emit('player:score', { score: state.score, alive: state.alive });
      }

      setFrame(toLiveFrame(state, playerId, now));
      timerId = window.setTimeout(loop, getTickIntervalMs(state.score));
    };

    timerId = window.setTimeout(loop, getTickIntervalMs(snakeRef.current.score));
    return () => window.clearTimeout(timerId);
  }, [phase, playerId]);

  // Push live frame at ~12 FPS ONLY when server enables Top-3 streaming
  useEffect(() => {
    if (phase !== 'PLAYING' || !isStreaming) return;

    const sendFrame = () => {
      const f = toLiveFrame(snakeRef.current, playerId);
      socketRef.current?.emit('player:frame', {
        gridSize: f.gridSize,
        snake: f.snake,
        food: f.food,
        bonusFood: f.bonusFood,
        direction: f.direction,
        score: f.score,
        combo: f.combo,
        alive: f.alive,
        invincible: f.invincible,
      });
    };

    sendFrame();
    const interval = setInterval(sendFrame, 85);
    return () => clearInterval(interval);
  }, [phase, isStreaming, playerId]);

  const applyDirection = (dir: Direction) => {
    if (phase !== 'PLAYING') return;
    queueDirection(snakeRef.current, dir);
    setSwipeHint(dir);
    if (swipeHintTimerRef.current) window.clearTimeout(swipeHintTimerRef.current);
    swipeHintTimerRef.current = window.setTimeout(() => setSwipeHint(null), 220);
  };

  // Keyboard support for desktop testing
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        applyDirection('UP');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        applyDirection('DOWN');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        applyDirection('LEFT');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        applyDirection('RIGHT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  // Continuous, instant-response swipe handler (triggers during touchmove, no need to lift finger!)
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchAnchorRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchAnchorRef.current || phase !== 'PLAYING') return;
    const t = e.touches[0];
    const dx = t.clientX - touchAnchorRef.current.x;
    const dy = t.clientY - touchAnchorRef.current.y;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX && Math.abs(dy) < SWIPE_THRESHOLD_PX) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      applyDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      applyDirection(dy > 0 ? 'DOWN' : 'UP');
    }
    // Reset anchor so user can chain swipes fluidly without lifting their thumb
    touchAnchorRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = () => {
    touchAnchorRef.current = null;
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = roomId.trim().toUpperCase();
    if (!code) {
      setError('請輸入房間代碼');
      return;
    }

    socketRef.current?.emit(
      'player:join',
      {
        roomId: code,
        name: name.trim() || `賓客${Math.floor(100 + Math.random() * 900)}`,
        color,
        playerId: playerId || undefined,
      },
      (res: PlayerJoinAck) => {
        if (!res.ok) {
          setError(res.error || '加入失敗');
          return;
        }
        setJoined(true);
        const newId = res.playerId || '';
        playerIdRef.current = newId;
        setPlayerId(newId);
        if (res.roomId) setRoomId(res.roomId);
        if (res.phase) setPhase(res.phase);
        if (typeof res.remainingSec === 'number') setRemainingSec(res.remainingSec);
      },
    );
  };

  return (
    <div
      className={`mobile-page ${joined && phase === 'PLAYING' ? 'mobile-playing-lock' : ''}`}
      onTouchStart={joined && phase === 'PLAYING' ? handleTouchStart : undefined}
      onTouchMove={joined && phase === 'PLAYING' ? handleTouchMove : undefined}
      onTouchEnd={joined && phase === 'PLAYING' ? handleTouchEnd : undefined}
    >
      {/* Top Status */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: '1.08rem' }}>🐍 貪食蛇大賽</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? '開啟音效' : '靜音'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <span style={{ fontSize: '0.82rem', color: connected ? '#86efac' : '#fca5a5' }}>
            ● {connected ? '已連線' : '連線中...'}
          </span>
        </div>
      </div>

      {/* JOIN FORM */}
      {!joined && (
        <form className="mobile-card" onSubmit={handleJoin}>
          <h2 style={{ margin: 0, textAlign: 'center' }}>加入遊戲大廳</h2>

          <div className="url-input-row">
            <label htmlFor="room-input">房間代碼</label>
            <input
              id="room-input"
              className="text-input"
              placeholder="例如 A1B2"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value.toUpperCase())}
              maxLength={6}
              required
            />
          </div>

          <div className="url-input-row">
            <label htmlFor="name-input">你的暱稱（會顯示在大螢幕排行榜）</label>
            <input
              id="name-input"
              className="text-input"
              placeholder="輸入暱稱，例如：新郎好友阿明"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
            />
          </div>

          <div className="url-input-row">
            <label>選擇你的代表顏色</label>
            <div className="color-grid">
              {COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`color-swatch ${color === c ? 'selected' : ''}`}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                  aria-label={`選擇顏色 ${c}`}
                />
              ))}
            </div>
          </div>

          {error && <div style={{ color: '#fca5a5', fontSize: '0.9rem' }}>{error}</div>}

          <button type="submit" className="btn btn-primary" disabled={!connected}>
            立即加入房間
          </button>
        </form>
      )}

      {/* WAITING LOBBY */}
      {joined && phase === 'LOBBY' && (
        <div
          className="mobile-card"
          style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}
        >
          <span className="color-dot" style={{ width: 28, height: 28, background: color }} />
          <h2 style={{ margin: 0 }}>{name || '已加入玩家'}</h2>
          <div style={{ color: 'var(--muted)' }}>房間代碼：{roomId}</div>
          <div
            style={{
              marginTop: 12,
              padding: '12px 18px',
              borderRadius: 14,
              background: 'rgba(99, 102, 241, 0.16)',
              border: '1px solid rgba(99, 102, 241, 0.35)',
              fontWeight: 700,
            }}
          >
            ✅ 連線成功！等待大螢幕主持人開始遊戲...
          </div>
          <div style={{ fontSize: '0.86rem', color: 'var(--muted)', lineHeight: 1.6, marginTop: 8 }}>
            👆 玩法提示：直接用手指在螢幕上<strong>上下左右滑動</strong>控制方向！
            <br />
            🍎 紅果 +10 分 · 🔶 金元寶 +50 分 · ⚠️ 撞牆或撞身體即 Game Over！
          </div>
        </div>
      )}

      {/* COUNTDOWN */}
      {joined && phase === 'COUNTDOWN' && (
        <div
          className="mobile-card"
          style={{ alignItems: 'center', textAlign: 'center', padding: '48px 20px' }}
        >
          <div style={{ color: 'var(--muted)' }}>手指準備滑動！</div>
          <div style={{ fontSize: '5.5rem', fontWeight: 900, color: 'var(--gold)' }}>
            {countdownSec}
          </div>
        </div>
      )}

      {/* PLAYING (Full Snake + Pure Swipe Control, No Buttons) */}
      {joined && phase === 'PLAYING' && (
        <div className="mobile-play-area">
          <div className="mobile-hud">
            <div className="hud-item">
              <span className="hud-label">分數</span>
              <strong className="hud-value" style={{ color: 'var(--gold)' }}>
                {frame.score}
              </strong>
            </div>

            <div className="hud-item">
              <span className="hud-label">連擊</span>
              <strong
                className="hud-value"
                style={{ color: (frame.combo || 1) > 1 ? '#fb7185' : 'var(--muted)' }}
              >
                {(frame.combo || 1) > 1 ? `🔥 x${frame.combo}` : 'x1'}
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

          {isStreaming && (
            <div className="stream-banner">
              🔴 你目前是前三名！畫面正在大螢幕實況中
            </div>
          )}

          <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
            <LiveBoardCanvas frame={frame} color={color} size={boardSize} />
            {swipeHint && <div className="swipe-flash">{DIR_ARROW[swipeHint]}</div>}
          </div>

          {frame.alive ? (
            <div className="swipe-pad">
              <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>
                👆 在畫面任意處滑動控制方向
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                🍎 紅果 +10 · 🔶 金元寶 +50 · ⚠️ 撞牆或撞自己即 Game Over
              </div>
            </div>
          ) : (
            <div
              className="swipe-pad"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.5)',
                background: 'rgba(239, 68, 68, 0.12)',
              }}
            >
              <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fca5a5' }}>
                💀 GAME OVER
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--text)' }}>
                你的最終分數：<strong style={{ color: 'var(--gold)' }}>{frame.score} 分</strong>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                請看大螢幕，等待本局時間結束結算排名！
              </div>
            </div>
          )}
        </div>
      )}

      {/* FINISHED */}
      {joined && phase === 'FINISHED' && (
        <div
          className="mobile-card"
          style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}
        >
          <h2 style={{ margin: 0, color: 'var(--gold)' }}>🏁 比賽結束！</h2>
          {finalRank ? (
            <>
              <div style={{ fontSize: '2.6rem', fontWeight: 900 }}>
                {finalRank.rank === 1
                  ? '🥇 第 1 名'
                  : finalRank.rank === 2
                    ? '🥈 第 2 名'
                    : finalRank.rank === 3
                      ? '🥉 第 3 名'
                      : `第 ${finalRank.rank} 名`}
              </div>
              <div style={{ color: 'var(--muted)' }}>
                共 {finalRank.totalPlayers} 位玩家 · 最終分數：{finalRank.score} 分
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--muted)' }}>你的分數：{frame.score} 分（正在統計名次...）</div>
          )}
          <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: 8 }}>
            請看大螢幕頒獎！等待主持人開啟下一場
          </div>
        </div>
      )}
    </div>
  );
};
