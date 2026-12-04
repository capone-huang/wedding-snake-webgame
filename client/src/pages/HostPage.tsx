import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { Socket } from 'socket.io-client';
import { createGameSocket } from '../socket';
import { LiveBoardCanvas } from '../components/LiveBoardCanvas';
import { DodgeCanvas } from '../components/DodgeCanvas';
import { GalaxianCanvas } from '../components/GalaxianCanvas';
import { ViceCityCanvas } from '../components/ViceCityCanvas';
import { FlappyCanvas } from '../components/FlappyCanvas';
import { TetrisCanvas } from '../components/TetrisCanvas';
import { HostRaceView } from '../components/HostRaceView';
import { soundFX } from '../game/sound';
import {
  GAME_CATALOG,
  getGameMeta,
  type DodgeLiveFrame,
  type FlappyLiveFrame,
  type GalaxianLiveFrame,
  type GameType,
  type HostCreateRoomAck,
  type LiveBoardFrame,
  type RoomStateSnapshot,
  type ServerInfoResponse,
  type SnakeLiveFrame,
  type TetrisLiveFrame,
  type ViceCityLiveFrame,
} from '../../../shared/types';

const MEDALS = ['🥇 第 1 名', '🥈 第 2 名', '🥉 第 3 名'];

export const HostPage: React.FC = () => {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomStateSnapshot | null>(null);
  const [liveFrames, setLiveFrames] = useState<Record<string, LiveBoardFrame>>({});
  const [baseUrl, setBaseUrl] = useState<string>(window.location.origin);
  const [durationSec, setDurationSec] = useState<number>(60);
  const [muted, setMuted] = useState<boolean>(false);
  const [showGrandPodium, setShowGrandPodium] = useState<boolean>(false);
  const prevPhaseRef = useRef<string>('LOBBY');
  const prevSecRef = useRef<number>(-1);

  useEffect(() => {
    soundFX.muted = muted;
  }, [muted]);

  // Unlock browser Web Audio on first user click on the Host screen
  useEffect(() => {
    const unlock = () => soundFX.unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
    };
  }, []);

  // Play festive Host sound cues on phase / countdown / final 5s transitions
  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.phase === 'COUNTDOWN' && snapshot.countdownSec !== prevSecRef.current) {
      prevSecRef.current = snapshot.countdownSec;
      soundFX.countdown(false);
    } else if (snapshot.phase === 'PLAYING' && prevPhaseRef.current !== 'PLAYING') {
      soundFX.countdown(true);
    } else if (
      snapshot.phase === 'PLAYING' &&
      snapshot.remainingSec <= 5 &&
      snapshot.remainingSec > 0 &&
      snapshot.remainingSec !== prevSecRef.current
    ) {
      prevSecRef.current = snapshot.remainingSec;
      soundFX.tick();
    } else if (snapshot.phase === 'FINISHED' && prevPhaseRef.current !== 'FINISHED') {
      soundFX.finish();
    }
    prevPhaseRef.current = snapshot.phase;
  }, [snapshot]);

  // Auto-detect LAN IP only when running locally; on public domains (e.g. Render), use window.location.origin
  useEffect(() => {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      setBaseUrl(window.location.origin);
      return;
    }
    fetch('/api/server-info')
      .then((r) => r.json())
      .then((info: ServerInfoResponse) => {
        if (info.suggestedBaseUrl) {
          setBaseUrl(info.suggestedBaseUrl);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const socket = createGameSocket();
    socketRef.current = socket;

    const createOrReclaim = () => {
      const savedRoomId = sessionStorage.getItem('host_room_id') || undefined;
      socket.emit('host:create_room', { roomId: savedRoomId }, (res: HostCreateRoomAck) => {
        if (res.ok && res.snapshot && res.roomId) {
          sessionStorage.setItem('host_room_id', res.roomId);
          setSnapshot(res.snapshot);
          setDurationSec(res.snapshot.durationSec);
        }
      });
    };

    socket.on('connect', () => {
      setConnected(true);
      createOrReclaim();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('host:room_state', (next: RoomStateSnapshot) => {
      setSnapshot(next);
    });

    socket.on('host:live_frame', (frame: LiveBoardFrame) => {
      setLiveFrames((prev) => ({
        ...prev,
        [frame.playerId]: frame,
      }));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const joinUrl = useMemo(() => {
    if (!snapshot) return '';
    const trimmed = baseUrl.replace(/\/+$/, '');
    return `${trimmed}/play/${snapshot.roomId}`;
  }, [baseUrl, snapshot]);

  const top3Players = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.leaderboard.slice(0, 3);
  }, [snapshot]);

  const grandTop3 = useMemo(() => {
    if (!snapshot?.grandLeaderboard) return [];
    return snapshot.grandLeaderboard.slice(0, 3);
  }, [snapshot]);

  const currentMeta = snapshot ? getGameMeta(snapshot.gameType) : GAME_CATALOG[0];

  const handleSelectGame = (gameType: GameType) => {
    const meta = getGameMeta(gameType);
    setDurationSec(meta.defaultDurationSec);
    setLiveFrames({});
    socketRef.current?.emit('host:select_game', { gameType });
  };

  const handleStart = () => {
    setShowGrandPodium(false);
    setLiveFrames({});
    socketRef.current?.emit('host:start_game', { durationSec });
  };

  const handleEnd = () => {
    socketRef.current?.emit('host:end_game');
  };

  const handleReset = () => {
    setShowGrandPodium(false);
    setLiveFrames({});
    socketRef.current?.emit('host:reset_room');
  };

  const handleClearPlayers = () => {
    setShowGrandPodium(false);
    setLiveFrames({});
    socketRef.current?.emit('host:clear_players');
  };

  const handleResetTotals = () => {
    socketRef.current?.emit('host:reset_totals');
  };

  const handleOpenGrandPodium = () => {
    soundFX.unlockAudio();
    soundFX.finish();
    setShowGrandPodium(true);
  };

  const handleNewRoom = () => {
    setLiveFrames({});
    sessionStorage.removeItem('host_room_id');
    socketRef.current?.emit('host:create_room', {}, (res: HostCreateRoomAck) => {
      if (res.ok && res.snapshot && res.roomId) {
        sessionStorage.setItem('host_room_id', res.roomId);
        setSnapshot(res.snapshot);
      }
    });
  };

  const handleOpenTestClient = () => {
    if (!snapshot) return;
    window.open(`/play/${snapshot.roomId}`, '_blank', 'width=420,height=780');
  };

  if (!snapshot) {
    return (
      <div className="host-page" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <h2>正在連線到遊戲伺服器...</h2>
      </div>
    );
  }

  return (
    <div className={`host-page ${snapshot.phase === 'PLAYING' ? 'host-page-playing' : ''}`}>
      {/* Header Bar */}
      <header className="host-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div>
            <h1 className="brand-title">
              🔥 MediaTek 聯發科尾牙大派對 · {currentMeta.emoji} {currentMeta.name}
            </h1>
            {snapshot.phase === 'LOBBY' && (
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                Everyday Genius · 天璣全開 · 500 人掃碼同步開戰
              </div>
            )}
          </div>
          {snapshot.phase === 'PLAYING' && (
            <div className="controls-row">
              <button
                className="btn btn-danger"
                style={{ padding: '6px 12px', fontSize: '0.85rem' }}
                onClick={handleEnd}
              >
                ⏹ 提前結算
              </button>
              <button
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.85rem' }}
                onClick={handleReset}
              >
                🔄 回大廳換遊戲
              </button>
            </div>
          )}
        </div>

        <div className="host-stats">
          <div className="stat-pill">
            <span>房號</span>
            <strong>{snapshot.roomId}</strong>
          </div>
          <div className="stat-pill">
            <span>在線玩家</span>
            <strong>
              {snapshot.playerCount} / {snapshot.maxPlayers}
            </strong>
          </div>
          {snapshot.phase === 'PLAYING' && (
            <div className="stat-pill">
              <span>剩餘時間</span>
              <strong>{snapshot.remainingSec}s</strong>
            </div>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              soundFX.unlockAudio();
              setMuted((m) => !m);
            }}
            title={muted ? '開啟音效' : '靜音'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <div className="stat-pill">
            <span
              className="color-dot"
              style={{ background: connected ? 'var(--success)' : 'var(--danger)' }}
            />
            <span>{connected ? '已連線' : '重連中'}</span>
          </div>
        </div>
      </header>

      {/* Countdown Overlay */}
      {snapshot.phase === 'COUNTDOWN' && (
        <div className="countdown-overlay">
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: 8 }}>
            {currentMeta.emoji} {currentMeta.name}
          </div>
          <div style={{ fontSize: '1.2rem', color: 'var(--muted)', marginBottom: 14 }}>
            全員準備！遊戲即將開始
          </div>
          <div className="countdown-num">{snapshot.countdownSec}</div>
        </div>
      )}

      {/* LOBBY PHASE — Multi-Game Selector + QR Code + Joiner Wall */}
      {snapshot.phase === 'LOBBY' && !showGrandPodium && (
        <div className="lobby-grid">
          <section className="panel qr-card">
            <h2 style={{ margin: 0 }}>📱 手機掃碼一次暢玩全部遊戲</h2>
            <div className="qr-box">
              <QRCodeSVG value={joinUrl} size={230} level="M" />
            </div>
            <div className="room-code-big">{snapshot.roomId}</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)', wordBreak: 'break-all' }}>
              {joinUrl}
            </div>

            <div className="url-input-row">
              <label htmlFor="base-url">QR Code 網域</label>
              <input
                id="base-url"
                className="text-input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </div>

            <button
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={handleOpenTestClient}
            >
              🧪 在本機開新視窗模擬手機玩家
            </button>
          </section>

          <section className="panel" style={{ justifyContent: 'space-between', gap: 18 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Game Selector Grid */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <h2 style={{ margin: 0 }}>🎮 選擇本局遊戲（共 {GAME_CATALOG.length} 款）</h2>
                  <div className="controls-row">
                    <select
                      className="select-input"
                      value={durationSec}
                      onChange={(e) => setDurationSec(Number(e.target.value))}
                    >
                      <option value={30}>30 秒</option>
                      <option value={45}>45 秒</option>
                      <option value={60}>1 分鐘 (60s)</option>
                      <option value={90}>1.5 分鐘 (90s)</option>
                      <option value={120}>2 分鐘 (120s)</option>
                      <option value={180}>3 分鐘 (180s)</option>
                      <option value={240}>4 分鐘 (240s)</option>
                      <option value={300}>5 分鐘 (300s)</option>
                    </select>
                    <button
                      className="btn btn-primary"
                      onClick={handleStart}
                      disabled={snapshot.playerCount === 0}
                    >
                      🚀 開始「{currentMeta.name}」（{snapshot.playerCount} 人）
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={handleOpenGrandPodium}
                      style={{
                        borderColor: 'rgba(251, 191, 36, 0.65)',
                        color: 'var(--gold)',
                      }}
                      title="顯示全場累計總積分頒獎台"
                    >
                      🏆 頒獎台（已賽 {snapshot.roundsPlayed || 0} 場）
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={handleClearPlayers}
                      disabled={snapshot.playerCount === 0}
                      title="保留目前房號，清空所有玩家"
                    >
                      🧹 清空玩家
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={handleNewRoom}
                      title="建立全新房號與 QR Code"
                    >
                      🆕 開新房間
                    </button>
                  </div>
                </div>

                <div className="game-selector-grid">
                  {GAME_CATALOG.map((g) => {
                    const active = snapshot.gameType === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className={`game-select-card ${active ? 'active' : ''}`}
                        onClick={() => handleSelectGame(g.id)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                          <span style={{ fontSize: '1.5rem' }}>{g.emoji}</span>
                          {g.supportsTop3Live && (
                            <span className="live-tag-mini">Top3 實況</span>
                          )}
                        </div>
                        <strong style={{ fontSize: '1rem' }}>{g.name}</strong>
                        <span style={{ fontSize: '0.78rem', color: 'var(--muted)', lineHeight: 1.35 }}>
                          {g.shortDesc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recent Joiners */}
              <div>
                <h3 style={{ margin: '0 0 10px 0', fontSize: '1rem', color: 'var(--muted)' }}>
                  🎉 已進場賓客（最新加入）
                </h3>
                {snapshot.recentJoiners.length === 0 ? (
                  <div style={{ padding: '22px 0', textAlign: 'center', color: 'var(--muted)' }}>
                    請賓客用手機掃描左側 QR Code，或點擊「模擬手機玩家」測試連線！
                  </div>
                ) : (
                  <div className="joiner-chips">
                    {snapshot.recentJoiners.map((p) => (
                      <div key={p.id} className="joiner-chip">
                        <span className="color-dot" style={{ background: p.color }} />
                        <span>{p.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* PLAYING PHASE — Dynamic Stage per Game Type */}
      {snapshot.phase === 'PLAYING' && (
        <div className="playing-stage">
          {/* 1. Top-3 Live View Games (Snake, Neon Dodge, Galaxian) */}
          {currentMeta.supportsTop3Live && (
            <div className="top3-grid-full">
              {[0, 1, 2].map((idx) => {
                const player = top3Players[idx];
                const frame = player ? liveFrames[player.id] : undefined;
                const snakeFrame =
                  snapshot.gameType === 'snake' && frame && (!frame.gameType || frame.gameType === 'snake')
                    ? (frame as SnakeLiveFrame)
                    : undefined;
                const dodgeFrame =
                  snapshot.gameType === 'dodge' && frame?.gameType === 'dodge'
                    ? (frame as DodgeLiveFrame)
                    : undefined;
                const galaxianFrame =
                  snapshot.gameType === 'galaxian' && frame?.gameType === 'galaxian'
                    ? (frame as GalaxianLiveFrame)
                    : undefined;
                const viceCityFrame =
                  snapshot.gameType === 'vicecity' && frame?.gameType === 'vicecity'
                    ? (frame as ViceCityLiveFrame)
                    : undefined;
                const flappyFrame =
                  snapshot.gameType === 'flappy' && frame?.gameType === 'flappy'
                    ? (frame as FlappyLiveFrame)
                    : undefined;
                const tetrisFrame =
                  snapshot.gameType === 'tetris' && frame?.gameType === 'tetris'
                    ? (frame as TetrisLiveFrame)
                    : undefined;

                return (
                  <div key={idx} className={`live-card-full rank-${idx + 1}`}>
                    <div className="live-card-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span style={{ fontWeight: 900, fontSize: '1.35rem', whiteSpace: 'nowrap' }}>
                          {MEDALS[idx]}
                        </span>
                        <span
                          className="color-dot"
                          style={{
                            width: 14,
                            height: 14,
                            flexShrink: 0,
                            background: player?.color || '#475569',
                          }}
                        />
                        <strong
                          style={{
                            fontSize: '1.25rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {player ? player.name : '虛位以待'}
                        </strong>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {snakeFrame && (snakeFrame.combo || 1) > 1 && (
                          <span className="combo-pill">🔥 x{snakeFrame.combo}</span>
                        )}
                        {tetrisFrame && tetrisFrame.combo > 1 && (
                          <span className="combo-pill">🔥 x{tetrisFrame.combo}</span>
                        )}
                        <strong style={{ color: 'var(--gold)', fontSize: '1.55rem' }}>
                          {player ? `${player.score}` : '0'}
                        </strong>
                        {player && <span className="live-badge">LIVE</span>}
                      </div>
                    </div>

                    {snapshot.gameType === 'snake' && (
                      <LiveBoardCanvas
                        frame={snakeFrame}
                        color={player?.color || '#22c55e'}
                        responsive
                        placeholderText={player ? '連線串流中...' : '尚無玩家'}
                      />
                    )}
                    {snapshot.gameType === 'dodge' && (
                      <DodgeCanvas
                        frame={dodgeFrame}
                        color={player?.color || '#38bdf8'}
                        responsive
                        placeholderText={player ? '連線串流中...' : '尚無玩家'}
                      />
                    )}
                    {snapshot.gameType === 'galaxian' && (
                      <GalaxianCanvas
                        frame={galaxianFrame}
                        color={player?.color || '#38bdf8'}
                        responsive
                        placeholderText={player ? '連線串流中...' : '尚無玩家'}
                      />
                    )}
                    {snapshot.gameType === 'vicecity' && (
                      <ViceCityCanvas
                        frame={viceCityFrame}
                        color={player?.color || '#f472b6'}
                        responsive
                        placeholderText={player ? '連線串流中...' : '尚無玩家'}
                      />
                    )}
                    {snapshot.gameType === 'flappy' && (
                      <FlappyCanvas
                        frame={flappyFrame}
                        color={player?.color || '#f39800'}
                        responsive
                        placeholderText={player ? '連線串流中...' : '尚無玩家'}
                      />
                    )}
                    {snapshot.gameType === 'tetris' && (
                      <TetrisCanvas
                        frame={tetrisFrame}
                        color={player?.color || '#f39800'}
                        responsive
                        placeholderText={player ? '連線串流中...' : '尚無玩家'}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. Race Track View (Red Packet Rain) */}
          {snapshot.gameType === 'redpacket' && (
            <HostRaceView gameType={snapshot.gameType} leaderboard={snapshot.leaderboard} />
          )}

          {/* Slim Bottom Bar: Rank #4-#10 Ticker + Mini QR */}
          <div className="playing-bottom-bar">
            <div className="ticker-list">
              <span
                style={{
                  fontWeight: 800,
                  color: 'var(--muted)',
                  whiteSpace: 'nowrap',
                  fontSize: '0.9rem',
                }}
              >
                🏆 追趕榜：
              </span>
              {snapshot.leaderboard.slice(3, 10).length === 0 ? (
                <span style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>
                  目前前 3 名正在大螢幕激戰中！
                </span>
              ) : (
                snapshot.leaderboard.slice(3, 10).map((p, i) => (
                  <div key={p.id} className="ticker-pill">
                    <span style={{ color: 'var(--muted)', fontWeight: 800 }}>#{i + 4}</span>
                    <span className="color-dot" style={{ background: p.color }} />
                    <span style={{ fontWeight: 700 }}>{p.name}</span>
                    <strong style={{ color: 'var(--gold)' }}>{p.score}</strong>
                  </div>
                ))
              )}
            </div>

            <div className="mini-qr-strip">
              <div style={{ background: 'white', padding: 4, borderRadius: 8 }}>
                <QRCodeSVG value={joinUrl} size={46} level="L" />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', lineHeight: 1.3 }}>
                掃碼中途加入
                <br />
                <strong style={{ color: 'var(--gold)', fontSize: '0.95rem' }}>{snapshot.roomId}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GRAND PODIUM VIEW — Cumulative Total Score across all rounds */}
      {showGrandPodium && snapshot.phase !== 'PLAYING' && snapshot.phase !== 'COUNTDOWN' && (
        <section className="panel" style={{ alignItems: 'center', textAlign: 'center', gap: 22 }}>
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#f39800', letterSpacing: '0.1em' }}>
              MEDIATEK YEAR-END PARTY · GRAND CHAMPIONSHIP
            </div>
            <h2 style={{ margin: '6px 0 0 0', fontSize: '2.3rem', color: 'var(--gold)' }}>
              🏆 全場累計總積分頒獎台（共 {snapshot.roundsPlayed || 0} 場）
            </h2>
          </div>

          {grandTop3.length === 0 ? (
            <div style={{ padding: '40px 0', color: 'var(--muted)' }}>
              尚未有累計積分，請先進行至少一場遊戲！
            </div>
          ) : (
            <>
              <div className="podium-grid">
                {[1, 0, 2].map((rankIdx) => {
                  const p = grandTop3[rankIdx];
                  if (!p) return <div key={rankIdx} />;
                  return (
                    <div key={p.id} className={`podium-card ${rankIdx === 0 ? 'first' : ''}`}>
                      <div style={{ fontSize: rankIdx === 0 ? '2.8rem' : '2rem' }}>
                        {['🥇', '🥈', '🥉'][rankIdx]}
                      </div>
                      <span className="color-dot" style={{ width: 18, height: 18, background: p.color }} />
                      <strong style={{ fontSize: rankIdx === 0 ? '1.45rem' : '1.1rem' }}>{p.name}</strong>
                      <strong style={{ color: 'var(--gold)', fontSize: rankIdx === 0 ? '1.85rem' : '1.3rem' }}>
                        {p.totalScore} 總分
                      </strong>
                    </div>
                  );
                })}
              </div>

              <div style={{ width: '100%', maxWidth: 600 }} className="leaderboard-list">
                {(snapshot.grandLeaderboard || []).slice(3).map((p, i) => (
                  <div key={p.id} className="lb-row" style={{ padding: '12px 16px' }}>
                    <div className="lb-left">
                      <span className="lb-rank" style={{ width: 36 }}>
                        #{i + 4}
                      </span>
                      <span className="color-dot" style={{ background: p.color }} />
                      <span className="lb-name">{p.name}</span>
                    </div>
                    <span className="lb-score">{p.totalScore} 總分</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="controls-row">
            <button className="btn btn-primary" onClick={() => setShowGrandPodium(false)}>
              🔙 返回大廳／繼續下一場
            </button>
            <button
              className="btn btn-danger"
              onClick={handleResetTotals}
              disabled={(snapshot.roundsPlayed || 0) === 0}
            >
              🧹 歸零累計總分
            </button>
          </div>
        </section>
      )}

      {/* FINISHED PHASE */}
      {snapshot.phase === 'FINISHED' && !showGrandPodium && (
        <section className="panel" style={{ alignItems: 'center', textAlign: 'center', gap: 22 }}>
          <h2 style={{ margin: 0, fontSize: '2.1rem', color: 'var(--gold)' }}>
            🏆 {currentMeta.emoji} {currentMeta.name} 結束！本局前三名
          </h2>

          {top3Players.length > 0 && (
            <div className="podium-grid">
              {[1, 0, 2].map((rankIdx) => {
                const p = top3Players[rankIdx];
                if (!p) return <div key={rankIdx} />;
                return (
                  <div key={p.id} className={`podium-card ${rankIdx === 0 ? 'first' : ''}`}>
                    <div style={{ fontSize: rankIdx === 0 ? '2.4rem' : '1.8rem' }}>
                      {['🥇', '🥈', '🥉'][rankIdx]}
                    </div>
                    <span className="color-dot" style={{ width: 16, height: 16, background: p.color }} />
                    <strong style={{ fontSize: rankIdx === 0 ? '1.3rem' : '1.05rem' }}>{p.name}</strong>
                    <strong style={{ color: 'var(--gold)', fontSize: rankIdx === 0 ? '1.6rem' : '1.2rem' }}>
                      {p.score} 分
                    </strong>
                    <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                      累計總分：{p.totalScore}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ width: '100%', maxWidth: 560 }} className="leaderboard-list">
            {snapshot.leaderboard.slice(3).map((p, i) => (
              <div key={p.id} className="lb-row" style={{ padding: '12px 16px' }}>
                <div className="lb-left">
                  <span className="lb-rank" style={{ width: 36 }}>
                    #{i + 4}
                  </span>
                  <span className="color-dot" style={{ background: p.color }} />
                  <span className="lb-name">{p.name}</span>
                </div>
                <span className="lb-score">
                  {p.score} 分{' '}
                  <span style={{ fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 600 }}>
                    (總 {p.totalScore})
                  </span>
                </span>
              </div>
            ))}
          </div>

          <div className="controls-row">
            <button className="btn btn-primary" onClick={handleReset}>
              🔄 回到大廳（換下一款遊戲）
            </button>
            <button
              className="btn btn-secondary"
              style={{ borderColor: 'rgba(251, 191, 36, 0.7)', color: 'var(--gold)' }}
              onClick={handleOpenGrandPodium}
            >
              🏆 查看全場總積分頒獎台
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
