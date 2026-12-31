import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '../content/glossary';
import { QUIZ } from '../content/quizzes';
import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PROJECT } from '../content/project';
import { TOOLS } from '../content/tools';
import { CODE_FILES, REQUEST_FLOW } from '../content/codeExplainer';

describe('glossary', () => {
  it('has at least 12 terms, each with a term, a definition and a location', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    for (const t of GLOSSARY) {
      expect(t.term.trim()).not.toBe('');
      expect(t.definition.trim()).not.toBe('');
      expect(t.where.trim()).not.toBe('');
    }
  });

  it('has no duplicate terms', () => {
    const names = GLOSSARY.map((t) => t.term);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('check my understanding', () => {
  it('has at least 7 questions', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(7);
  });

  it('gives each question exactly 4 options and exactly one correct index inside them', () => {
    for (const q of QUIZ) {
      expect(q.options).toHaveLength(4);
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThanOrEqual(3);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options.filter((_, i) => i === q.correct)).toHaveLength(1);
    }
  });

  it('gives every question an explanation and a unique id', () => {
    const ids = QUIZ.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of QUIZ) expect(q.explanation.length).toBeGreaterThan(20);
  });
});

describe('about this project', () => {
  it('quotes the README not-exercised list and the PRD acceptance criteria with a status each', () => {
    expect(NOT_EXERCISED).toHaveLength(7);
    expect(PROJECT.prdId).toBe('PRD-CH21-CONNECTORS');
    expect(IMPLEMENTED.length).toBeGreaterThan(5);
    for (const c of ACCEPTANCE) expect(['Met offline', 'Not done']).toContain(c.status);
  });
});

describe('tools and frameworks', () => {
  it('lists versions and has no Azure, Redis, OpenTelemetry or LangChain entries', () => {
    for (const t of TOOLS) expect(t.version.trim()).not.toBe('');
    const text = TOOLS.map((t) => `${t.name} ${t.role}`).join(' ').toLowerCase();
    for (const banned of ['azure', 'redis', 'opentelemetry', 'langchain']) expect(text).not.toContain(banned);
  });
});

describe('code explainer', () => {
  it('covers the app files and the request flow', () => {
    const files = CODE_FILES.map((f) => f.file).join(' ');
    for (const name of ['app/config.py', 'app/tools.py', 'app/agent.py', 'app/main.py', 'app/mcp_server.py']) {
      expect(files).toContain(name);
    }
    expect(REQUEST_FLOW.length).toBeGreaterThanOrEqual(5);
  });
});
