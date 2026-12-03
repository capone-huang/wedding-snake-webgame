import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { Socket } from 'socket.io-client';
import { createGameSocket } from '../socket';
import { LiveBoardCanvas } from '../components/LiveBoardCanvas';
import { soundFX } from '../game/sound';
import type {
  HostCreateRoomAck,
  LiveBoardFrame,
  RoomStateSnapshot,
  ServerInfoResponse,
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
  const prevPhaseRef = useRef<string>('LOBBY');
  const prevSecRef = useRef<number>(-1);

  useEffect(() => {
    soundFX.muted = muted;
  }, [muted]);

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
      .catch(() => {
        // Fallback to window.location.origin
      });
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

  const handleStart = () => {
    setLiveFrames({});
    socketRef.current?.emit('host:start_game', { durationSec });
  };

  const handleEnd = () => {
    socketRef.current?.emit('host:end_game');
  };

  const handleReset = () => {
    setLiveFrames({});
    socketRef.current?.emit('host:reset_room');
  };

  const handleClearPlayers = () => {
    setLiveFrames({});
    socketRef.current?.emit('host:clear_players');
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <h1 className="brand-title">🐍 婚禮／尾牙 500人貪食蛇大賽</h1>
          {snapshot.phase === 'PLAYING' && (
            <div className="controls-row">
              <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: '0.85rem' }} onClick={handleEnd}>
                ⏹ 提前結算
              </button>
              <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.85rem' }} onClick={handleReset}>
                🔄 回大廳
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
            onClick={() => setMuted((m) => !m)}
            title={muted ? '開啟音效' : '靜音'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <div className="stat-pill">
            <span
              className="color-dot"
              style={{ background: connected ? 'var(--success)' : 'var(--danger)' }}
            />
            <span>{connected ? '伺服器已連線' : '重新連線中'}</span>
          </div>
        </div>
      </header>

      {/* Countdown Overlay */}
      {snapshot.phase === 'COUNTDOWN' && (
        <div className="countdown-overlay">
          <div style={{ fontSize: '1.6rem', color: 'var(--muted)', marginBottom: 12 }}>
            全員準備！遊戲即將開始
          </div>
          <div className="countdown-num">{snapshot.countdownSec}</div>
        </div>
      )}

      {/* LOBBY PHASE */}
      {snapshot.phase === 'LOBBY' && (
        <div className="lobby-grid">
          <section className="panel qr-card">
            <h2 style={{ margin: 0 }}>📱 手機掃碼立即加入</h2>
            <div className="qr-box">
              <QRCodeSVG value={joinUrl} size={250} level="M" />
            </div>
            <div className="room-code-big">{snapshot.roomId}</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--muted)', wordBreak: 'break-all' }}>
              {joinUrl}
            </div>

            <div className="url-input-row">
              <label htmlFor="base-url">
                QR Code 網域（同 Wi-Fi 自動帶入區網 IP，若用 ngrok 可直接修改）
              </label>
              <input
                id="base-url"
                className="text-input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </div>

            <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleOpenTestClient}>
              🧪 在本機開新視窗模擬手機玩家
            </button>
          </section>

          <section className="panel" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <h2 style={{ margin: 0 }}>🎉 進場大廳（最新加入玩家）</h2>
                <div className="controls-row">
                  <select
                    className="select-input"
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                  >
                    <option value={30}>30 秒（快速測試）</option>
                    <option value={60}>60 秒（標準）</option>
                    <option value={90}>90 秒</option>
                    <option value={120}>120 秒</option>
                  </select>
                  <button
                    className="btn btn-primary"
                    onClick={handleStart}
                    disabled={snapshot.playerCount === 0}
                  >
                    🚀 開始遊戲（{snapshot.playerCount} 人）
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

              {snapshot.recentJoiners.length === 0 ? (
                <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--muted)' }}>
                  尚未有玩家加入，請賓客用手機掃描左側 QR Code，或點擊「模擬手機玩家」測試連線！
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

            <div style={{ fontSize: '0.85rem', color: 'var(--muted)', borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
              💡 500 人高併發架構：只有目前排名前三名的手機會自動開啟畫面串流（On-Demand Streaming），其餘玩家僅上傳輕量分數，確保現場 Wi-Fi 與伺服器流暢不卡頓。
            </div>
          </section>
        </div>
      )}

      {/* PLAYING PHASE — Full-Screen Maximized Top-3 Live Maps */}
      {snapshot.phase === 'PLAYING' && (
        <div className="playing-stage">
          <div className="top3-grid-full">
            {[0, 1, 2].map((idx) => {
              const player = top3Players[idx];
              const frame = player ? liveFrames[player.id] : undefined;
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
                      {frame && (frame.combo || 1) > 1 && (
                        <span className="combo-pill">🔥 x{frame.combo}</span>
                      )}
                      <strong style={{ color: 'var(--gold)', fontSize: '1.55rem' }}>
                        {player ? `${player.score}` : '0'}
                      </strong>
                      {player && <span className="live-badge">LIVE</span>}
                    </div>
                  </div>

                  <LiveBoardCanvas
                    frame={frame}
                    color={player?.color || '#22c55e'}
                    responsive
                    placeholderText={player ? '連線串流中...' : '尚無玩家'}
                  />
                </div>
              );
            })}
          </div>

          {/* Slim Bottom Bar: Rank #4-#10 Ticker + Mini QR */}
          <div className="playing-bottom-bar">
            <div className="ticker-list">
              <span style={{ fontWeight: 800, color: 'var(--muted)', whiteSpace: 'nowrap', fontSize: '0.9rem' }}>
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

      {/* FINISHED PHASE */}
      {snapshot.phase === 'FINISHED' && (
        <section className="panel" style={{ alignItems: 'center', textAlign: 'center', gap: 22 }}>
          <h2 style={{ margin: 0, fontSize: '2.1rem', color: 'var(--gold)' }}>🏆 比賽結束！恭喜得獎者</h2>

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
                <span className="lb-score">{p.score} 分</span>
              </div>
            ))}
          </div>

          <div className="controls-row">
            <button className="btn btn-primary" onClick={handleReset}>
              🔄 回到大廳，準備下一場
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
