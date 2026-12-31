import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { api, DEMO_ACCOUNT_ID } from '../api/client';
import type { ReadyStatus } from '../api/types';
import { useLoad } from '../hooks/useLoad';
import { Icon, type IconName } from './icons';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Left menu. Order matters: it is the order users see on screen. Check My Understanding sits at the bottom. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Project',
    items: [
      { to: '/', label: 'Overview', icon: 'dashboard', end: true },
      { to: '/api', label: 'API reference', icon: 'api' },
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge Base',
    items: [
      { to: '/knowledge/glossary', label: 'Term glossary', icon: 'glossary' },
      { to: '/knowledge/about', label: 'About this Project', icon: 'about' },
      { to: '/knowledge/tools', label: 'Tools & Frameworks', icon: 'tools' },
    ],
  },
];

export const LEARN_LINK = { to: '/learn', label: 'Check My Understanding', icon: 'learn' as IconName };

export function AppShell() {
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const ready = useLoad(() => api<ReadyStatus>('/health/ready', { account: false }), 'ready');
  const close = () => setNavOpen(false);

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" id="primary-nav" aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="external" size={20} />
          </span>
          <div>
            <strong>HTTP JSON Connectors</strong>
            <span className="brand-sub">Allowlisted sync, ch21</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.id}>
              <p className="nav-label" id={`nav-${group.id}`}>{group.label}</p>
              <ul aria-labelledby={`nav-${group.id}`}>
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                      onClick={close}
                    >
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="nav-footer">
          <hr className="nav-divider" />
          <NavLink to={LEARN_LINK.to} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`} onClick={close}>
            <Icon name={LEARN_LINK.icon} />
            <span>{LEARN_LINK.label}</span>
          </NavLink>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-ghost btn-icon nav-toggle"
            aria-expanded={navOpen}
            aria-controls="primary-nav"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-meta">
            <span className="chip" title="Account scope sent as X-Account-Id">
              <span className="chip-label">Account</span> {DEMO_ACCOUNT_ID} (synthetic)
            </span>
            {ready.data && (
              <span className="chip chip-muted" title="Readiness probe">
                store {ready.data.store} · secrets {ready.data.secrets_provider}
              </span>
            )}
            {ready.error !== null && <span className="chip chip-muted">API not reachable</span>}
          </div>
        </header>
        <main id="main" className="content" key={location.pathname.split('/')[1] ?? 'root'} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
