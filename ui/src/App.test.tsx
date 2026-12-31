import { fireEvent, screen, within } from '@testing-library/react';

import { describe, expect, it } from 'vitest';
import App from './App';
import openapi from './test/fixtures/openapi.json';
import { mockFetch } from './test/fetchMock';
import { renderAt } from './test/render';
import { LEARN_LINK, NAV_GROUPS } from './components/AppShell';

const READY = { status: 'ok', store: 'memory', secrets_provider: 'env' };

function setup(path: string) {
  mockFetch({
    'GET /health/ready': () => ({ body: READY }),
    'GET /v1/connectors': () => ({ body: [] }),
    'GET /v1/documents': () => ({ body: [] }),
    'GET /openapi.json': () => ({ body: openapi }),
  });
  return renderAt(<App />, path);
}

/** The page heading each left-menu item must open. */
const EXPECTED_HEADING: Record<string, string> = {
  '/': 'HTTP JSON Connectors',
  '/api': 'API reference',
  '/knowledge/glossary': 'Term glossary',
  '/knowledge/about': 'About this Project',
  '/knowledge/tools': 'Tools & Frameworks',
  '/learn': 'Check My Understanding',
};

describe('routing', () => {
  it('lists the left menu in the required order, with Check My Understanding at the bottom', () => {
    setup('/');
    const sidebar = screen.getByRole('complementary', { name: 'Primary' });
    const labels = within(sidebar).getAllByRole('link').map((a) => a.textContent?.trim());
    expect(labels).toEqual([
      'Overview',
      'API reference',
      'Term glossary',
      'About this Project',
      'Tools & Frameworks',
      'Check My Understanding',
    ]);
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(['Project', 'Knowledge Base']);
    expect(LEARN_LINK.to).toBe('/learn');
  });

  it('opens a page for every left-menu item when the item is clicked', () => {
    setup('/');
    const sidebar = screen.getByRole('complementary', { name: 'Primary' });
    for (const [path, heading] of Object.entries(EXPECTED_HEADING)) {
      const link = within(sidebar).getAllByRole('link').find((a) => a.getAttribute('href') === path);
      expect(link, `menu link for ${path}`).toBeTruthy();
      fireEvent.click(link!);
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeTruthy();
    }
  });

  it('renders the Code explainer as a tab inside Knowledge Base', () => {
    setup('/knowledge/code');
    const tabs = screen.getByRole('navigation', { name: 'Knowledge Base sections' });
    expect(within(tabs).getByRole('link', { name: 'Code explainer' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Code explainer' })).toBeTruthy();
  });

  it('redirects /knowledge to the glossary', () => {
    setup('/knowledge');
    expect(screen.getByRole('heading', { level: 1, name: 'Term glossary' })).toBeTruthy();
  });

  it('shows the not-found page for an unknown route', () => {
    setup('/no-such-page');
    expect(screen.getByRole('heading', { level: 3, name: 'Page not found' })).toBeTruthy();
  });

  it('switches between the two code explainer views', () => {
    setup('/knowledge/code');
    expect(screen.getByText(/Excerpts are copied from the repository files/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Request flow' }));
    expect(screen.getByRole('heading', { level: 3, name: '1. Create' })).toBeTruthy();
  });
});
