import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { MODULE_LABEL } from '../../data/catalog';
import { useNav, type View } from '../../state/nav';
import { DATA_INTENTS } from '../agent/parse';
import { useStore } from '../../state/store';

const PLATFORM_CRUMB: Partial<Record<View['name'], { label: string; view: View }>> = {
  agents: { label: 'Agentes', view: { name: 'agents' } },
  agent: { label: 'Agentes', view: { name: 'agents' } },
  automations: { label: 'Automações', view: { name: 'automations' } },
  automation: { label: 'Automações', view: { name: 'automations' } },
  'automation-edit': { label: 'Automações', view: { name: 'automations' } },
  integrations: { label: 'Integrações', view: { name: 'integrations' } },
  permissions: { label: 'Permissões', view: { name: 'permissions' } },
};

/** Trilha de navegação: diz sempre onde a pessoa está dentro do sistema. */
export function Breadcrumb() {
  const { view, go } = useNav();
  const store = useStore();

  const crumbs: Array<{ label: string; onClick?: () => void }> = [{ label: 'Plataforma' }];
  const platformCrumb = PLATFORM_CRUMB[view.name];
  if (platformCrumb) crumbs.push({ label: platformCrumb.label, onClick: () => go(platformCrumb.view) });
  else crumbs.push({ label: 'Relatórios', onClick: () => go({ name: 'catalog' }) });
  if (view.name === 'catalog' && view.module) crumbs.push({ label: MODULE_LABEL[view.module] });
  if (view.name === 'report') {
    const r = store.reportById(view.id);
    if (r) crumbs.push({ label: MODULE_LABEL[r.module], onClick: () => go({ name: 'catalog', module: r.module }) }, { label: r.title });
  }
  if (view.name === 'draft') {
    const source = view.draft.sourceReportId ? store.reportById(view.draft.sourceReportId) : undefined;
    if (source) crumbs.push({ label: source.title, onClick: () => go({ name: 'report', id: source.id }) }, { label: 'Ajustar' });
    else crumbs.push({ label: 'Novo relatório' });
  }
  if (view.name === 'data') crumbs.push({ label: `Consulta · ${DATA_INTENTS[view.query.kind].topic}` });
  if (view.name === 'agent') crumbs.push({ label: store.agents.find((a) => a.id === view.id)?.name ?? 'Novo agente' });
  if (view.name === 'automation') crumbs.push({ label: store.automations.find((a) => a.id === view.id)?.name ?? 'Automação' });
  if (view.name === 'automation-edit') {
    const editing = view.session.draft.id ? store.automations.find((a) => a.id === view.session.draft.id) : undefined;
    if (editing) crumbs.push({ label: editing.name, onClick: () => go({ name: 'automation', id: editing.id }) }, { label: 'Editar' });
    else crumbs.push({ label: 'Nova automação' });
  }

  return (
    <nav aria-label="Você está em" className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border bg-surface px-6 text-sm text-text-muted">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <Fragment key={`${c.label}-${i}`}>
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-text-subtle" aria-hidden />}
            {c.onClick && !last ? (
              <button onClick={c.onClick} className="hover:text-primary hover:underline">
                {c.label}
              </button>
            ) : (
              <span className={last ? 'font-semibold text-text' : undefined} aria-current={last ? 'page' : undefined}>
                {c.label}
              </span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
