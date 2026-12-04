import React from 'react';
import type { PlayerSummary, QuizPublicState } from '../../../shared/types';

interface QuizHostViewProps {
  quizState: QuizPublicState | null | undefined;
  leaderboard: PlayerSummary[];
  playerCount: number;
}

const OPTION_COLORS = [
  { label: 'A', bg: '#ef4444' },
  { label: 'B', bg: '#3b82f6' },
  { label: 'C', bg: '#eab308' },
  { label: 'D', bg: '#22c55e' },
];

export const QuizHostView: React.FC<QuizHostViewProps> = ({
  quizState,
  leaderboard,
  playerCount,
}) => {
  if (!quizState) {
    return (
      <div className="panel" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <h2>準備題目中...</h2>
      </div>
    );
  }

  return (
    <div className="quiz-host-layout">
      <div className="quiz-host-main panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="stat-pill">
            第 <strong>{quizState.questionIndex + 1}</strong> / {quizState.totalQuestions} 題
          </span>
          <span className="stat-pill">
            已作答 <strong>{quizState.answeredPlayers}</strong> / {playerCount} 人
          </span>
          <span
            className="stat-pill"
            style={{
              borderColor: quizState.stageRemainingSec <= 3 ? '#ef4444' : undefined,
            }}
          >
            {quizState.stage === 'QUESTION' ? '⏳ 作答倒數' : '✨ 公佈正解'}{' '}
            <strong style={{ fontSize: '1.4rem' }}>{quizState.stageRemainingSec}s</strong>
          </span>
        </div>

        <div className="quiz-prompt-box">{quizState.prompt}</div>

        <div className="quiz-host-options">
          {quizState.options.map((opt, idx) => {
            const c = OPTION_COLORS[idx];
            const isCorrect =
              quizState.stage === 'REVEAL' && quizState.correctIndex === idx;
            const isDim = quizState.stage === 'REVEAL' && !isCorrect;
            return (
              <div
                key={idx}
                className="quiz-host-option"
                style={{
                  background: c.bg,
                  opacity: isDim ? 0.3 : 1,
                  border: isCorrect ? '5px solid #ffffff' : '2px solid transparent',
                  transform: isCorrect ? 'scale(1.02)' : undefined,
                }}
              >
                <span className="quiz-choice-badge">{c.label}</span>
                <span style={{ flex: 1, fontSize: '1.45rem', fontWeight: 800 }}>{opt}</span>
                {quizState.stage === 'REVEAL' && (
                  <span style={{ fontWeight: 900, fontSize: '1.25rem' }}>
                    {isCorrect ? '✅ ' : ''}
                    {quizState.answerCounts[idx]} 人
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <aside className="panel">
        <h3 style={{ margin: 0 }}>🏆 目前前 8 名</h3>
        <div className="leaderboard-list">
          {leaderboard.slice(0, 8).map((p, i) => (
            <div key={p.id} className="lb-row">
              <div className="lb-left">
                <span className="lb-rank">{i < 3 ? ['🥇', '🥈', '🥉'][i] : `#${i + 1}`}</span>
                <span className="color-dot" style={{ background: p.color }} />
                <span className="lb-name">{p.name}</span>
              </div>
              <span className="lb-score">{p.score}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
