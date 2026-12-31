import { useMemo, useState } from 'react';
import { GLOSSARY, type GlossaryTerm } from '../../content/glossary';
import { Card, EmptyState, PageHeader } from '../../components/ui';

/** Case-insensitive match on term, definition or where-used text. */
export function filterGlossary(items: GlossaryTerm[], query: string): GlossaryTerm[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((t) => `${t.term} ${t.definition} ${t.where}`.toLowerCase().includes(q));
}

export function GlossaryPage() {
  const [query, setQuery] = useState('');
  const shown = useMemo(
    () => filterGlossary(GLOSSARY, query).sort((a, b) => a.term.localeCompare(b.term)),
    [query],
  );

  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Term glossary"
        subtitle={`${GLOSSARY.length} terms from this project, each with the place it appears in the code.`}
      />
      <div className="search-box" style={{ marginBottom: 12 }}>
        <label htmlFor="glossary-search" className="sr-only">Search terms</label>
        <input id="glossary-search" type="search" placeholder="Search terms, definitions or files" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p className="small muted" aria-live="polite">{shown.length} term(s) shown</p>
      {shown.length === 0 ? (
        <EmptyState title="No matching terms" text="Try a shorter word or clear the search." icon="glossary" />
      ) : (
        <div className="glossary-grid">
          {shown.map((t) => (
            <Card key={t.term} title={t.term}>
              <p>{t.definition}</p>
              <p className="small muted"><strong>Where in code:</strong> <code>{t.where}</code></p>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
