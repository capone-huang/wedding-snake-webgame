import React from 'react';
import type { GameType, PlayerSummary } from '../../../shared/types';

interface HostRaceViewProps {
  gameType: GameType;
  leaderboard: PlayerSummary[];
}

export const HostRaceView: React.FC<HostRaceViewProps> = ({ gameType, leaderboard }) => {
  const top10 = leaderboard.slice(0, 10);
  const maxScore = Math.max(100, top10[0]?.score || 100);
  const unit = gameType === 'shake' ? 'm' : ' 分';
  const icon = gameType === 'shake' ? '🏃' : '🧧';

  return (
    <div className="race-stage">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: '1.5rem' }}>
          {gameType === 'shake' ? '🏁 即時搖晃衝刺賽道 Top 10' : '🧧 即時紅包搶分榜 Top 10'}
        </h2>
        <span style={{ color: 'var(--muted)', fontWeight: 700 }}>
          領先分數：{top10[0]?.score || 0}
          {unit}
        </span>
      </div>

      <div className="race-lanes">
        {top10.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)' }}>
            等待玩家衝刺得分中...
          </div>
        ) : (
          top10.map((p, idx) => {
            const pct = Math.max(6, Math.min(100, (p.score / maxScore) * 100));
            return (
              <div key={p.id} className="race-lane">
                <div className="race-rank">
                  {idx < 3 ? ['🥇', '🥈', '🥉'][idx] : `#${idx + 1}`}
                </div>
                <div className="race-name" title={p.name}>
                  {p.name}
                </div>
                <div className="race-track">
                  <div
                    className="race-bar"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${p.color}aa, ${p.color})`,
                    }}
                  >
                    <span className="race-runner">{icon}</span>
                  </div>
                </div>
                <div className="race-score">
                  {p.score}
                  {unit}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
