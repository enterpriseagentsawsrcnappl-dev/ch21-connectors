import { useState } from 'react';
import { QUIZ, type QuizQuestion } from '../content/quizzes';
import { Card, PageHeader } from '../components/ui';

const LETTERS = ['A', 'B', 'C', 'D'];

/** Answers keyed by question id, holding the chosen option index. */
export type Answers = Record<string, number>;

export function scoreAnswers(questions: QuizQuestion[], answers: Answers): number {
  return questions.reduce((n, q) => n + (answers[q.id] === q.correct ? 1 : 0), 0);
}

export function LearnPage() {
  const [answers, setAnswers] = useState<Answers>({});
  const answered = Object.keys(answers).length;
  const done = answered === QUIZ.length;
  const score = scoreAnswers(QUIZ, answers);

  const choose = (id: string, index: number) => {
    if (answers[id] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [id]: index }));
  };

  return (
    <>
      <PageHeader
        eyebrow="Check My Understanding"
        title="Check My Understanding"
        subtitle={`${QUIZ.length} multiple-choice questions on this project's code and README. Pick one answer per question to see the explanation.`}
      />
      <div className="quiz-progress" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={QUIZ.length} aria-valuenow={answered}>
        <div className="quiz-progress-fill" style={{ width: `${(answered / QUIZ.length) * 100}%` }} />
      </div>
      <p className="small muted" aria-live="polite">{answered} of {QUIZ.length} answered</p>

      {done && (
        <Card title="Your score">
          <p className="score-line">{score} of {QUIZ.length} correct</p>
          <button type="button" className="btn btn-ghost" onClick={() => setAnswers({})}>Try again</button>
        </Card>
      )}

      {QUIZ.map((q, n) => (
        <Card key={q.id} title={`Question ${n + 1} of ${QUIZ.length}`}>
          <p className="question">{q.question}</p>
          <div className="options" role="group" aria-label={`Options for question ${n + 1}`}>
            {q.options.map((opt, i) => {
              const chosen = answers[q.id];
              const cls = chosen === undefined ? '' : i === q.correct ? 'option-correct' : i === chosen ? 'option-wrong' : '';
              return (
                <button
                  key={opt}
                  type="button"
                  className={`option ${cls}`}
                  disabled={chosen !== undefined}
                  onClick={() => choose(q.id, i)}
                >
                  <span className="option-letter" aria-hidden="true">{LETTERS[i]}</span> {opt}
                </button>
              );
            })}
          </div>
          {answers[q.id] !== undefined && (
            <p className="explain" role="status">
              <strong>{answers[q.id] === q.correct ? 'Correct.' : 'Not quite.'}</strong> {q.explanation}
            </p>
          )}
        </Card>
      ))}
    </>
  );
}
