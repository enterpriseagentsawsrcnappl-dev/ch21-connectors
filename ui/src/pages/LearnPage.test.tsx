import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QUIZ } from '../content/quizzes';
import { renderAt } from '../test/render';
import { LearnPage, scoreAnswers } from './LearnPage';

function optionButton(questionIndex: number, optionIndex: number): HTMLElement {
  const q = QUIZ[questionIndex];
  const group = screen.getByRole('group', { name: `Options for question ${questionIndex + 1}` });
  return within(group).getByRole('button', { name: q.options[optionIndex] });
}

describe('Check My Understanding', () => {
  it('shows at least seven questions with four options each', () => {
    renderAt(<LearnPage />, '/learn');
    expect(screen.getByText(`${QUIZ.length} multiple-choice questions on this project's code and README. Pick one answer per question to see the explanation.`)).toBeTruthy();
    expect(screen.getAllByRole('group', { name: /Options for question/ })).toHaveLength(QUIZ.length);
    expect(QUIZ.length).toBeGreaterThanOrEqual(7);
    for (const q of QUIZ) expect(q.options).toHaveLength(4);
  });

  it('shows the explanation after an answer and locks the question', () => {
    renderAt(<LearnPage />, '/learn');
    fireEvent.click(optionButton(0, QUIZ[0].correct));
    expect(screen.getByText('Correct.')).toBeTruthy();
    expect(screen.getByText(QUIZ[0].explanation, { exact: false })).toBeTruthy();
    expect(optionButton(0, 0).hasAttribute('disabled')).toBe(true);
  });

  it('marks a wrong choice and reveals the right one', () => {
    renderAt(<LearnPage />, '/learn');
    const wrong = (QUIZ[0].correct + 1) % 4;
    fireEvent.click(optionButton(0, wrong));
    expect(screen.getByText('Not quite.')).toBeTruthy();
    expect(optionButton(0, wrong).className).toContain('option-wrong');
    expect(optionButton(0, QUIZ[0].correct).className).toContain('option-correct');
  });

  it('scores all answers at the end and lets the learner try again', () => {
    renderAt(<LearnPage />, '/learn');
    QUIZ.forEach((_, i) => fireEvent.click(optionButton(i, QUIZ[i].correct)));
    expect(screen.getByText(`${QUIZ.length} of ${QUIZ.length} correct`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.queryByText(/correct$/)).toBeNull();
    expect(screen.getByText(`0 of ${QUIZ.length} answered`)).toBeTruthy();
  });

  it('scoreAnswers counts only correct choices', () => {
    const answers = { [QUIZ[0].id]: QUIZ[0].correct, [QUIZ[1].id]: (QUIZ[1].correct + 1) % 4 };
    expect(scoreAnswers(QUIZ, answers)).toBe(1);
  });
});
