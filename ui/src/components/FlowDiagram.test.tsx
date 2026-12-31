import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FlowDiagram } from './FlowDiagram';

describe('FlowDiagram', () => {
  it('draws every node with an accessible label', () => {
    render(<FlowDiagram />);
    for (const label of ['Caller', 'REST /v1', 'MCP tools', 'Egress check', 'Approved host', 'PostgreSQL', 'EGRESS_DENIED']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByRole('img', { name: /Diagram:/ })).toBeTruthy();
  });

  it('does not start dot animations when reduced motion is requested', () => {
    const { container } = render(<FlowDiagram />);
    expect(container.querySelectorAll('animateMotion')).toHaveLength(0);
  });

  it('starts dot animations when reduced motion is not requested', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }));
    const { container } = render(<FlowDiagram />);
    expect(container.querySelectorAll('animateMotion').length).toBeGreaterThan(0);
  });
});
