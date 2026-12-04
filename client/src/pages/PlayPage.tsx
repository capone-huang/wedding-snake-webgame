import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { RedPacketMobile } from '../games/RedPacketMobile';
import { DodgeMobile } from '../games/DodgeMobile';
import { GalaxianMobile } from '../games/GalaxianMobile';
import { ViceCityMobile } from '../games/ViceCityMobile';
import { FlappyMobile } from '../games/FlappyMobile';
import { TetrisMobile } from '../games/TetrisMobile';
import {
  getGameMeta,
  type Direction,
  type GamePhase,
  type GameType,
  type OutboundLiveFrame,
  type PlayerJoinAck,
  type QuizAnswerAck,
  type QuizPublicState,
  type SnakeLiveFrame,
} from '../../../shared/types';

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

  const [gameType, setGameType] = useState<GameType>('snake');
  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [countdownSec, setCountdownSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState(60);
  const [isStreaming, setIsStreaming] = useState(false);
  const [quizState, setQuizState] = useState<QuizPublicState | null>(null);
  const [finalRank, setFinalRank] = useState<{
    rank: number;
    totalPlayers: number;
    score: number;
    totalScore?: number;
    grandRank?: number;
  } | null>(null);

  // Snake engine ref + React snapshot
  const snakeRef = useRef<SnakeState>(createInitialSnakeState());
  const [snakeFrame, setSnakeFrame] = useState<SnakeLiveFrame>(() =>
    toLiveFrame(snakeRef.current, ''),
  );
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

  // Unlock mobile Web Audio on first tap (required by iOS Safari / Android Chrome)
  useEffect(() => {
    const unlock = () => soundFX.unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    const socket = createGameSocket();
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('room:game_changed', (data: { gameType: GameType }) => {
      if (data?.gameType) setGameType(data.gameType);
    });

    socket.on('game:countdown', (data: { countdownSec: number; gameType?: GameType }) => {
      if (data.gameType) setGameType(data.gameType);
      setPhase('COUNTDOWN');
      setCountdownSec(data.countdownSec);
      setFinalRank(null);
      snakeRef.current = createInitialSnakeState();
      lastSentScoreRef.current = { score: -1, alive: true };
      setSnakeFrame(toLiveFrame(snakeRef.current, playerIdRef.current));
      soundFX.countdown(false);
    });

    socket.on(
      'game:start',
      (data: { remainingSec: number; gameType?: GameType; quizState?: QuizPublicState | null }) => {
        if (data.gameType) setGameType(data.gameType);
        if (data.quizState !== undefined) setQuizState(data.quizState);
        setPhase('PLAYING');
        setRemainingSec(data.remainingSec);
        setFinalRank(null);
        snakeRef.current = createInitialSnakeState();
        lastSentScoreRef.current = { score: 0, alive: true };
        setSnakeFrame(toLiveFrame(snakeRef.current, playerIdRef.current));
        soundFX.countdown(true);
      },
    );

    socket.on('quiz:state', (qState: QuizPublicState) => {
      setQuizState(qState);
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

    socket.on(
      'player:final_rank',
      (data: {
        rank: number;
        totalPlayers: number;
        score: number;
        totalScore?: number;
        grandRank?: number;
      }) => {
        setFinalRank(data);
      },
    );

    socket.on('game:reset', (data?: { gameType?: GameType }) => {
      if (data?.gameType) setGameType(data.gameType);
      setPhase('LOBBY');
      setIsStreaming(false);
      setFinalRank(null);
      setQuizState(null);
      snakeRef.current = createInitialSnakeState();
      setSnakeFrame(toLiveFrame(snakeRef.current, playerIdRef.current));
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

  const emitScore = useCallback((score: number, alive: boolean) => {
    socketRef.current?.emit('player:score', { score, alive });
  }, []);

  const emitFrame = useCallback((frame: OutboundLiveFrame) => {
    socketRef.current?.emit('player:frame', frame);
  }, []);

  const submitQuizAnswer = useCallback(
    (questionIndex: number, choiceIndex: number, cb: (ack: QuizAnswerAck) => void) => {
      socketRef.current?.emit('player:quiz_answer', { questionIndex, choiceIndex }, cb);
    },
    [],
  );

  const useQuizNeuroPilot = useCallback(
    (questionIndex: number, cb: (res: { ok: boolean; eliminatedIndices?: number[] }) => void) => {
      socketRef.current?.emit('player:quiz_neuropilot', { questionIndex }, cb);
    },
    [],
  );

  // Snake auto-move loop (only active when gameType === 'snake' && phase === 'PLAYING')
  useEffect(() => {
    if (phase !== 'PLAYING' || gameType !== 'snake') return;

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

      if (
        state.score !== lastSentScoreRef.current.score ||
        state.alive !== lastSentScoreRef.current.alive
      ) {
        lastSentScoreRef.current = { score: state.score, alive: state.alive };
        emitScore(state.score, state.alive);
      }

      setSnakeFrame(toLiveFrame(state, playerIdRef.current, now));
      timerId = window.setTimeout(loop, getTickIntervalMs(state.score));
    };

    timerId = window.setTimeout(loop, getTickIntervalMs(snakeRef.current.score));
    return () => window.clearTimeout(timerId);
  }, [phase, gameType, emitScore]);

  // Snake Top-3 live stream
  useEffect(() => {
    if (phase !== 'PLAYING' || gameType !== 'snake' || !isStreaming) return;

    const sendFrame = () => {
      const f = toLiveFrame(snakeRef.current, playerIdRef.current);
      emitFrame({
        gameType: 'snake',
        gridSize: f.gridSize,
        snake: f.snake,
        food: f.food,
        bonusFood: f.bonusFood,
        portals: f.portals,
        overclock: f.overclock,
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
  }, [phase, gameType, isStreaming, emitFrame]);

  const applySnakeDirection = (dir: Direction) => {
    if (phase !== 'PLAYING' || gameType !== 'snake') return;
    queueDirection(snakeRef.current, dir);
    setSwipeHint(dir);
    if (swipeHintTimerRef.current) window.clearTimeout(swipeHintTimerRef.current);
    swipeHintTimerRef.current = window.setTimeout(() => setSwipeHint(null), 220);
  };

  // Keyboard support for Snake desktop testing
  useEffect(() => {
    if (phase !== 'PLAYING' || gameType !== 'snake') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        applySnakeDirection('UP');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        applySnakeDirection('DOWN');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        applySnakeDirection('LEFT');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        applySnakeDirection('RIGHT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, gameType]);

  const handleSnakeTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchAnchorRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleSnakeTouchMove = (e: React.TouchEvent) => {
    if (!touchAnchorRef.current || phase !== 'PLAYING' || gameType !== 'snake') return;
    const t = e.touches[0];
    const dx = t.clientX - touchAnchorRef.current.x;
    const dy = t.clientY - touchAnchorRef.current.y;

    if (Math.abs(dx) < SWIPE_THRESHOLD_PX && Math.abs(dy) < SWIPE_THRESHOLD_PX) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      applySnakeDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      applySnakeDirection(dy > 0 ? 'DOWN' : 'UP');
    }
    touchAnchorRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleSnakeTouchEnd = () => {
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
        playerId: playerIdRef.current || undefined,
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
        if (res.gameType) setGameType(res.gameType);
        if (res.phase) setPhase(res.phase);
        if (typeof res.remainingSec === 'number') setRemainingSec(res.remainingSec);
        if (res.quizState) setQuizState(res.quizState);
      },
    );
  };

  const meta = getGameMeta(gameType);
  const lockViewport = joined && phase === 'PLAYING';

  return (
    <div
      className={`mobile-page ${lockViewport ? 'mobile-playing-lock' : ''}`}
      onTouchStart={joined && phase === 'PLAYING' && gameType === 'snake' ? handleSnakeTouchStart : undefined}
      onTouchMove={joined && phase === 'PLAYING' && gameType === 'snake' ? handleSnakeTouchMove : undefined}
      onTouchEnd={joined && phase === 'PLAYING' && gameType === 'snake' ? handleSnakeTouchEnd : undefined}
    >
      {/* Top Status */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: '1.05rem' }}>
          {meta.emoji} {meta.name}
        </strong>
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
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f39800', letterSpacing: '0.08em' }}>
              MEDIATEK YEAR-END PARTY
            </div>
            <h2 style={{ margin: '4px 0 0 0' }}>加入聯發科尾牙派對大廳</h2>
          </div>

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
            <label htmlFor="name-input">你的暱稱 / 部門（會顯示在大螢幕排行榜）</label>
            <input
              id="name-input"
              className="text-input"
              placeholder="例如：天璣阿明、WCT 小美"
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
          style={{ alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}
        >
          <span className="color-dot" style={{ width: 28, height: 28, background: color }} />
          <h2 style={{ margin: 0 }}>{name || '已加入玩家'}</h2>
          <div style={{ color: 'var(--muted)' }}>房間代碼：{roomId}</div>

          <div
            style={{
              marginTop: 8,
              padding: '14px 18px',
              borderRadius: 14,
              background: 'rgba(99, 102, 241, 0.16)',
              border: '1px solid rgba(99, 102, 241, 0.35)',
              width: '100%',
            }}
          >
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 4 }}>
              下一局準備遊玩
            </div>
            <div style={{ fontSize: '1.3rem', fontWeight: 900 }}>
              {meta.emoji} {meta.name}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text)', marginTop: 6 }}>
              {meta.controlHint}
            </div>
          </div>

          <div style={{ fontSize: '0.85rem', color: '#86efac', fontWeight: 700, marginTop: 4 }}>
            ✅ 已就緒！等待大螢幕主持人按下開始...
          </div>
        </div>
      )}

      {/* COUNTDOWN */}
      {joined && phase === 'COUNTDOWN' && (
        <div
          className="mobile-card"
          style={{ alignItems: 'center', textAlign: 'center', padding: '44px 20px' }}
        >
          <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>
            {meta.emoji} {meta.name}
          </div>
          <div style={{ color: 'var(--muted)' }}>{meta.controlHint}</div>
          <div style={{ fontSize: '5.5rem', fontWeight: 900, color: 'var(--gold)' }}>
            {countdownSec}
          </div>
        </div>
      )}

      {/* PLAYING — Mount Active Game Component */}
      {joined && phase === 'PLAYING' && gameType === 'snake' && (
        <div className="mobile-play-area">
          <div className="mobile-hud">
            <div className="hud-item">
              <span className="hud-label">分數</span>
              <strong className="hud-value" style={{ color: 'var(--gold)' }}>
                {snakeFrame.score}
              </strong>
            </div>

            <div className="hud-item">
              <span className="hud-label">連擊</span>
              <strong
                className="hud-value"
                style={{ color: (snakeFrame.combo || 1) > 1 ? '#fb7185' : 'var(--muted)' }}
              >
                {(snakeFrame.combo || 1) > 1 ? `🔥 x${snakeFrame.combo}` : 'x1'}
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
            <div className="stream-banner">🔴 你目前是前三名！畫面正在大螢幕實況中</div>
          )}

          <div style={{ position: 'relative', display: 'flex', justifyContent: 'center' }}>
            <LiveBoardCanvas frame={snakeFrame} color={color} size={boardSize} />
            {swipeHint && <div className="swipe-flash">{DIR_ARROW[swipeHint]}</div>}
          </div>

          {snakeFrame.alive ? (
            <div className="swipe-pad">
              <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>
                👆 在畫面任意處滑動控制方向
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                🟠 AI Token +10 · 🔶 Custom ASIC +50 (224G 穿牆) · 🔵 CPO 光學傳送門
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
                最終分數：<strong style={{ color: 'var(--gold)' }}>{snakeFrame.score} 分</strong>
              </div>
            </div>
          )}
        </div>
      )}

      {joined && phase === 'PLAYING' && gameType === 'redpacket' && (
        <RedPacketMobile remainingSec={remainingSec} onScoreChange={emitScore} />
      )}

      {joined && phase === 'PLAYING' && gameType === 'dodge' && (
        <DodgeMobile
          playerId={playerId}
          color={color}
          remainingSec={remainingSec}
          isStreaming={isStreaming}
          boardSize={boardSize}
          onScoreChange={emitScore}
          onEmitFrame={emitFrame}
        />
      )}

      {joined && phase === 'PLAYING' && gameType === 'galaxian' && (
        <GalaxianMobile
          playerId={playerId}
          color={color}
          remainingSec={remainingSec}
          isStreaming={isStreaming}
          boardSize={boardSize}
          onScoreChange={emitScore}
          onEmitFrame={emitFrame}
        />
      )}

      {joined && phase === 'PLAYING' && gameType === 'vicecity' && (
        <ViceCityMobile
          playerId={playerId}
          color={color}
          remainingSec={remainingSec}
          isStreaming={isStreaming}
          boardSize={boardSize}
          onScoreChange={emitScore}
          onEmitFrame={emitFrame}
        />
      )}

      {joined && phase === 'PLAYING' && gameType === 'flappy' && (
        <FlappyMobile
          playerId={playerId}
          color={color}
          remainingSec={remainingSec}
          isStreaming={isStreaming}
          boardSize={boardSize}
          onScoreChange={emitScore}
          onEmitFrame={emitFrame}
        />
      )}

      {joined && phase === 'PLAYING' && gameType === 'tetris' && (
        <TetrisMobile
          playerId={playerId}
          color={color}
          remainingSec={remainingSec}
          isStreaming={isStreaming}
          boardSize={boardSize}
          onScoreChange={emitScore}
          onEmitFrame={emitFrame}
        />
      )}

      {/* FINISHED */}
      {joined && phase === 'FINISHED' && (
        <div
          className="mobile-card"
          style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}
        >
          <h2 style={{ margin: 0, color: 'var(--gold)' }}>
            🏁 {meta.emoji} {meta.name} 結束！
          </h2>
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
                本局共 {finalRank.totalPlayers} 人 · 本局分數：{finalRank.score} 分
              </div>
              {typeof finalRank.totalScore === 'number' && (
                <div
                  style={{
                    marginTop: 6,
                    padding: '10px 16px',
                    borderRadius: 12,
                    background: 'rgba(251, 191, 36, 0.14)',
                    border: '1px solid rgba(251, 191, 36, 0.45)',
                    fontWeight: 800,
                    color: 'var(--gold)',
                  }}
                >
                  🏆 全場累計總分：{finalRank.totalScore} 分（總排名第 {finalRank.grandRank || finalRank.rank} 名）
                </div>
              )}
            </>
          ) : (
            <div style={{ color: 'var(--muted)' }}>正在統計最終名次...</div>
          )}
          <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: 8 }}>
            免重新掃碼！等待主持人選擇下一款遊戲即可繼續玩
          </div>
        </div>
      )}
    </div>
  );
};
