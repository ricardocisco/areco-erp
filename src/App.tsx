import { ToastProvider } from './design-system';
import { AgentPanel, AGENT_WIDTH } from './features/agent/AgentPanel';
import { AgentProvider, useAgent } from './features/agent/AgentContext';
import { CatalogView } from './features/catalog/CatalogView';
import { AgentEditor } from './features/agents/AgentEditor';
import { AgentsView } from './features/agents/AgentsView';
import { AutomationDetail } from './features/automations/AutomationDetail';
import { AutomationEditor } from './features/automations/AutomationEditor';
import { AutomationsView } from './features/automations/AutomationsView';
import { DataView } from './features/data/DataView';
import { IntegrationsView } from './features/integrations/IntegrationsView';
import { PermissionsView } from './features/permissions/PermissionsView';
import { DraftView } from './features/report/DraftView';
import { ReportView } from './features/report/ReportView';
import { Breadcrumb } from './features/shell/Breadcrumb';
import { Sidebar } from './features/shell/Sidebar';
import { TopBar } from './features/shell/TopBar';
import { NavProvider, useNav } from './state/nav';
import { StoreProvider } from './state/store';

export default function App() {
  return (
    <ToastProvider>
      <StoreProvider>
        <NavProvider>
          <AgentProvider>
            <Shell />
          </AgentProvider>
        </NavProvider>
      </StoreProvider>
    </ToastProvider>
  );
}

function Shell() {
  const { view } = useNav();
  const agent = useAgent();

  return (
    <div className="flex h-full flex-col" style={{ ['--agent-width' as string]: agent.open ? `${AGENT_WIDTH}px` : '0px' }}>
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Breadcrumb />
          <main className="min-h-0 flex-1 overflow-y-auto">
          {view.name === 'catalog' && <CatalogView key={view.module ?? 'todos'} initialModule={view.module} />}
          {view.name === 'report' && <ReportView key={view.id} id={view.id} tab={view.tab} />}
          {view.name === 'draft' && <DraftView key={view.draft.key} draft={view.draft} />}
          {view.name === 'data' && <DataView key={view.key} query={view.query} />}
          {view.name === 'agents' && <AgentsView />}
          {view.name === 'agent' && <AgentEditor key={view.id} id={view.id} />}
          {view.name === 'automations' && <AutomationsView />}
          {view.name === 'automation' && <AutomationDetail key={view.id} id={view.id} />}
          {view.name === 'automation-edit' && <AutomationEditor key={view.session.key} session={view.session} />}
          {view.name === 'integrations' && <IntegrationsView />}
          {view.name === 'permissions' && <PermissionsView key={view.tab ?? 'meus'} initialTab={view.tab} />}
          </main>
        </div>
        <AgentPanel />
      </div>
    </div>
  );
}
