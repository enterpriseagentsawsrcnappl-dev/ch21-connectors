import { TOOLS, type ToolGroup } from '../../content/tools';
import { Card, PageHeader } from '../../components/ui';

const GROUPS: ToolGroup[] = ['Backend (Python)', 'Data and containers', 'User interface (ui/)'];

export function ToolsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Tools & Frameworks"
        subtitle="Each tool, library or framework this project uses, with its version and role. Versions match pyproject.toml, ui/package.json and docker-compose.yml."
      />
      {GROUPS.map((group) => {
        const items = TOOLS.filter((t) => t.group === group);
        return (
          <section key={group} aria-labelledby={`tools-${group}`}>
            <h2 id={`tools-${group}`} className="group-title">{group}</h2>
            <div className="tool-cards">
              {items.map((t) => (
                <Card key={t.name} title={t.name} aside={<span className="pill pill-info">{t.version}</span>}>
                  <p>{t.role}</p>
                  <p className="small muted"><strong>Where:</strong> <code>{t.where}</code></p>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
