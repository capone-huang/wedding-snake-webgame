import React, { useEffect, useState } from 'react';
import { soundFX } from '../game/sound';
import type { QuizAnswerAck, QuizPublicState } from '../../../shared/types';

interface QuizMobileProps {
  quizState: QuizPublicState | null;
  onSubmitAnswer: (
    questionIndex: number,
    choiceIndex: number,
    cb: (ack: QuizAnswerAck) => void,
  ) => void;
  onUseNeuroPilot: (
    questionIndex: number,
    cb: (res: { ok: boolean; eliminatedIndices?: number[] }) => void,
  ) => void;
}

const OPTION_STYLES = [
  { label: 'A', bg: '#ef4444' },
  { label: 'B', bg: '#3b82f6' },
  { label: 'C', bg: '#eab308' },
  { label: 'D', bg: '#22c55e' },
];

export const QuizMobile: React.FC<QuizMobileProps> = ({
  quizState,
  onSubmitAnswer,
  onUseNeuroPilot,
}) => {
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [result, setResult] = useState<{ correct: boolean; points: number } | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const [neuroUsed, setNeuroUsed] = useState(false);
  const [eliminated, setEliminated] = useState<number[]>([]);

  useEffect(() => {
    setSelectedChoice(null);
    setResult(null);
    setEliminated([]);
  }, [quizState?.questionIndex]);

  if (!quizState) {
    return (
      <div className="mobile-card" style={{ textAlign: 'center', padding: 32 }}>
        <h3>正在載入題目...</h3>
      </div>
    );
  }

  const handleChoose = (idx: number) => {
    if (quizState.stage !== 'QUESTION' || selectedChoice !== null || eliminated.includes(idx)) return;
    setSelectedChoice(idx);
    navigator.vibrate?.(15);

    onSubmitAnswer(quizState.questionIndex, idx, (ack) => {
      if (ack.ok) {
        const correct = Boolean(ack.correct);
        setResult({ correct, points: ack.pointsAwarded || 0 });
        if (typeof ack.totalScore === 'number') setTotalScore(ack.totalScore);
        if (correct) soundFX.bonus();
        else soundFX.crash();
      }
    });
  };

  const handleNeuroPilot = () => {
    if (neuroUsed || quizState.stage !== 'QUESTION' || selectedChoice !== null) return;
    onUseNeuroPilot(quizState.questionIndex, (res) => {
      if (res.ok && res.eliminatedIndices) {
        setNeuroUsed(true);
        setEliminated(res.eliminatedIndices);
        soundFX.bonus();
        navigator.vibrate?.([15, 25, 15]);
      }
    });
  };

  return (
    <div className="mobile-play-area">
      <div className="mobile-hud">
        <div className="hud-item">
          <span className="hud-label">題號</span>
          <strong className="hud-value">
            {quizState.questionIndex + 1}/{quizState.totalQuestions}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">目前總分</span>
          <strong className="hud-value" style={{ color: 'var(--gold)' }}>
            {totalScore}
          </strong>
        </div>
        <div className="hud-item">
          <span className="hud-label">
            {quizState.stage === 'QUESTION' ? '作答倒數' : '公佈答案'}
          </span>
          <strong
            className="hud-value"
            style={{ color: quizState.stageRemainingSec <= 3 ? '#f87171' : 'var(--text)' }}
          >
            {quizState.stageRemainingSec}s
          </strong>
        </div>
      </div>

      <div className="mobile-card" style={{ padding: 14 }}>
        <div style={{ fontSize: '1.05rem', fontWeight: 800, lineHeight: 1.45 }}>
          {quizState.prompt}
        </div>
      </div>

      {/* MediaTek NeuroPilot AI 50/50 Lifeline */}
      <button
        type="button"
        className="btn btn-primary"
        disabled={neuroUsed || quizState.stage !== 'QUESTION' || selectedChoice !== null}
        onClick={handleNeuroPilot}
        style={{ padding: '10px 14px', fontSize: '0.92rem' }}
      >
        {neuroUsed
          ? '🧠 NeuroPilot AI 刪去法（已使用）'
          : '🧠 啟動 NeuroPilot AI 刪去 2 個錯誤選項（全場限 1 次）'}
      </button>

      <div className="quiz-btn-grid">
        {quizState.options.map((opt, idx) => {
          const style = OPTION_STYLES[idx];
          const isEliminated = eliminated.includes(idx);
          const isSelected = selectedChoice === idx;
          const isCorrectReveal = quizState.stage === 'REVEAL' && quizState.correctIndex === idx;
          const isDimmed =
            isEliminated ||
            (selectedChoice !== null && !isSelected && !isCorrectReveal) ||
            (quizState.stage === 'REVEAL' && !isCorrectReveal);

          return (
            <button
              key={idx}
              type="button"
              className="quiz-choice-btn"
              disabled={quizState.stage !== 'QUESTION' || selectedChoice !== null || isEliminated}
              style={{
                background: style.bg,
                opacity: isDimmed ? 0.25 : 1,
                textDecoration: isEliminated ? 'line-through' : undefined,
                border: isCorrectReveal
                  ? '4px solid #ffffff'
                  : isSelected
                    ? '4px solid #fef08a'
                    : '2px solid transparent',
              }}
              onClick={() => handleChoose(idx)}
            >
              <span className="quiz-choice-badge">{style.label}</span>
              <span style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                {isEliminated ? `${opt}（AI 已排除）` : opt}
              </span>
            </button>
          );
        })}
      </div>

      {result && (
        <div
          className="mobile-card"
          style={{
            textAlign: 'center',
            padding: 14,
            borderColor: result.correct ? '#22c55e' : '#ef4444',
            background: result.correct ? 'rgba(34,197,94,0.16)' : 'rgba(239,68,68,0.16)',
          }}
        >
          <strong style={{ fontSize: '1.15rem' }}>
            {result.correct ? `✅ 答對了！+${result.points} 分` : '❌ 答錯了，下一題加油！'}
          </strong>
        </div>
      )}
    </div>
  );
};
