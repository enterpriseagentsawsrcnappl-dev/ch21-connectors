import { NavLink, Outlet } from 'react-router-dom';

/** Tabs shared by every Knowledge Base page. The Code explainer is one of the tabs. */
export const KNOWLEDGE_TABS = [
  { to: '/knowledge/glossary', label: 'Term glossary' },
  { to: '/knowledge/about', label: 'About this Project' },
  { to: '/knowledge/tools', label: 'Tools & Frameworks' },
  { to: '/knowledge/code', label: 'Code explainer' },
];

export function KnowledgeLayout() {
  return (
    <>
      <nav className="tabbar knowledge-tabs" aria-label="Knowledge Base sections">
        {KNOWLEDGE_TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} className={({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
