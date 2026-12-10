import type { ReactNode } from 'react';
import { Bot, Boxes, Calculator, Factory, FileBarChart, LayoutGrid, Plug, ShieldCheck, ShoppingCart, Wallet, Workflow } from 'lucide-react';
import { MODULE_LABEL } from '../../data/catalog';
import type { ModuleId } from '../../data/types';
import { cn } from '../../lib/cn';
import { canApproveAccess, canEditAutomation } from '../../lib/permissions';
import { useNav, type View } from '../../state/nav';
import { useStore } from '../../state/store';

const OUT_OF_SCOPE = 'Fora do recorte deste protótipo';

type Section = 'relatorios' | 'agentes' | 'automacoes' | 'integracoes' | 'permissoes';

const SECTION_OF: Record<View['name'], Section> = {
  catalog: 'relatorios',
  report: 'relatorios',
  draft: 'relatorios',
  data: 'relatorios',
  agents: 'agentes',
  agent: 'agentes',
  automations: 'automacoes',
  automation: 'automacoes',
  'automation-edit': 'automacoes',
  integrations: 'integracoes',
  permissions: 'permissoes',
};

export function Sidebar() {
  const { view, go } = useNav();
  const store = useStore();
  const currentModule = view.name === 'catalog' ? view.module ?? 'todos' : undefined;
  const section = SECTION_OF[view.name];

  const pendingApprovals = store.requests.filter((r) => {
    if (r.status !== 'pendente') return false;
    const target = store.people.find((p) => p.id === r.userId);
    return !!target && canApproveAccess(store.user, r.capability, target).allowed;
  }).length;
  const runsWaiting = store.runs.filter((run) => {
    if (run.status !== 'aguardando') return false;
    const item = store.automations.find((a) => a.id === run.automationId);
    return !!item && canEditAutomation(store.user, item).allowed;
  }).length;
  const brokenIntegrations = store.integrations.filter((i) => i.status === 'erro').length;

  return (
    <nav aria-label="Menu principal" className="flex h-full shrink-0 flex-col overflow-y-auto border-r border-border bg-surface" style={{ width: 'var(--sidebar-width)' }}>
      <Group title="Módulos">
        <Item icon={<ShoppingCart className="h-4 w-4" />} label="Comercial" />
        <Item icon={<Wallet className="h-4 w-4" />} label="Financeiro" />
        <Item icon={<Boxes className="h-4 w-4" />} label="Estoque" />
        <Item icon={<Factory className="h-4 w-4" />} label="Produção" />
        <Item icon={<Calculator className="h-4 w-4" />} label="Contabilidade" />
      </Group>

      <Group title="Plataforma">
        <Item icon={<FileBarChart className="h-4 w-4" />} label="Relatórios" active={section === 'relatorios'} onClick={() => go({ name: 'catalog' })} />
        <ul className="mb-1 ml-[30px] border-l border-border">
          {(['todos', 'comercial', 'financeiro', 'estoque'] as const).map((m) => (
            <li key={m}>
              <button
                onClick={() => go({ name: 'catalog', module: m === 'todos' ? undefined : (m as ModuleId) })}
                className={cn(
                  '-ml-px w-full border-l-2 py-1 pl-3 text-left text-sm transition-colors',
                  currentModule === m ? 'border-primary font-semibold text-primary' : 'border-transparent text-text-muted hover:text-text',
                )}
              >
                {m === 'todos' ? 'Todos' : MODULE_LABEL[m as ModuleId]}
              </button>
            </li>
          ))}
        </ul>
        <Item icon={<LayoutGrid className="h-4 w-4" />} label="Telas e campos" />
        <Item icon={<Bot className="h-4 w-4" />} label="Agentes" active={section === 'agentes'} onClick={() => go({ name: 'agents' })} />
        <Item
          icon={<Workflow className="h-4 w-4" />}
          label="Automações"
          active={section === 'automacoes'}
          onClick={() => go({ name: 'automations' })}
          count={runsWaiting}
          countLabel={`${runsWaiting} envio(s) esperando sua aprovação`}
        />
        <Item
          icon={<Plug className="h-4 w-4" />}
          label="Integrações"
          active={section === 'integracoes'}
          onClick={() => go({ name: 'integrations' })}
          count={brokenIntegrations}
          countLabel={`${brokenIntegrations} integração(ões) com erro`}
          countTone="danger"
        />
        <Item
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Permissões"
          active={section === 'permissoes'}
          onClick={() => go({ name: 'permissions', tab: pendingApprovals ? 'pedidos' : undefined })}
          count={pendingApprovals}
          countLabel={`${pendingApprovals} pedido(s) de acesso para você responder`}
        />
      </Group>

      <p className="mt-auto border-t border-border px-4 py-3 text-xs text-text-subtle">Versão de demonstração · dados fictícios</p>
    </nav>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-2 pb-2 pt-3">
      <p className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-text-subtle">{title}</p>
      <div className="space-y-px">{children}</div>
    </div>
  );
}

function Item({
  icon,
  label,
  active,
  onClick,
  count = 0,
  countLabel,
  countTone = 'primary',
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  onClick?: () => void;
  count?: number;
  countLabel?: string;
  countTone?: 'primary' | 'danger';
}) {
  const inert = !onClick;
  return (
    <button
      onClick={onClick}
      aria-disabled={inert || undefined}
      title={inert ? OUT_OF_SCOPE : undefined}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-base',
        active && 'bg-primary-soft font-semibold text-primary',
        !active && !inert && 'text-text hover:bg-surface-muted',
        inert && 'cursor-default text-text-subtle',
      )}
    >
      <span className={cn(active ? 'text-primary' : 'text-text-subtle')}>{icon}</span>
      <span className="flex-1">{label}</span>
      {count > 0 && (
        <span
          title={countLabel}
          className={cn('rounded-sm px-1.5 text-xs font-semibold text-text-inverse', countTone === 'danger' ? 'bg-danger' : 'bg-primary')}
        >
          <span aria-hidden>{count}</span>
          <span className="sr-only">{countLabel}</span>
        </span>
      )}
    </button>
  );
}
