import { useState } from 'react';
import { ArrowRight, Clock3, Plus, Sparkles, Workflow } from 'lucide-react';
import { Button, Callout, Card, EmptyState, Segmented } from '../../design-system';
import type { Automation } from '../../data/types';
import { describeNextRun } from '../../lib/automation';
import { relativeTime } from '../../lib/format';
import { canCreateAutomation, canEditAutomation, canViewReport } from '../../lib/permissions';
import { nextAutomationKey, useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { useAgent } from '../agent/AgentContext';
import { RequestAccessButton } from '../permissions/RequestAccessDialog';
import { AutomationStatusBadge, Page, PageHeader, RunStatusBadge } from '../platform/shared';
import { AiMark, Avatar, PermissionLock } from '../shared/domain';
import { newAutomationDraft } from './draft';

type Scope = 'todas' | 'minhas' | 'problema';

export function AutomationsView() {
  const store = useStore();
  const { go } = useNav();
  const agent = useAgent();
  const [scope, setScope] = useState<Scope>('todas');
  const [ask, setAsk] = useState('');
  const create = canCreateAutomation(store.user);

  const visible = store.automations.filter((a) => {
    const report = store.reportById(a.reportId);
    return a.ownerId === store.user.id || (!!report && canViewReport(store.user, report));
  });
  const hidden = store.automations.length - visible.length;
  const rows = visible
    .filter((a) => scope !== 'minhas' || a.ownerId === store.user.id)
    .filter((a) => scope !== 'problema' || a.status !== 'ativa')
    .sort((a, b) => Number(b.ownerId === store.user.id) - Number(a.ownerId === store.user.id) || a.name.localeCompare(b.name, 'pt-BR'));

  const waiting = store.runs.filter((run) => {
    if (run.status !== 'aguardando') return false;
    const item = store.automations.find((a) => a.id === run.automationId);
    return !!item && canEditAutomation(store.user, item).allowed;
  });

  const startNew = () => go({ name: 'automation-edit', session: { key: nextAutomationKey(), draft: newAutomationDraft(store.user.id), aiKeys: [], assumptions: [] } });

  return (
    <Page>
      <PageHeader
        title="Automações"
        description="Um agente lê um relatório em modo somente leitura e envia o resultado por um canal conectado, no horário ou quando algo acontece. Toda automação tem dono, regras de aprovação e histórico."
        actions={
          create.allowed ? (
            <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={startNew}>
              Nova automação
            </Button>
          ) : (
            <div className="flex items-center gap-3">
              <PermissionLock>{create.reason}</PermissionLock>
              <RequestAccessButton capability="criar_automacoes" />
            </div>
          )
        }
      />

      {create.allowed && (
        <form
          className="mb-4 flex items-center gap-2 rounded-lg border border-ai-border bg-ai-soft/60 p-1.5 pl-3 focus-within:border-ai focus-within:ring-2 focus-within:ring-ai/15"
          onSubmit={(e) => {
            e.preventDefault();
            agent.send(ask);
            setAsk('');
          }}
        >
          <Sparkles className="h-4 w-4 shrink-0 text-ai" aria-hidden />
          <label htmlFor="ask-automation" className="sr-only">
            Descreva a automação
          </label>
          <input
            id="ask-automation"
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            placeholder="Descreva a automação. Ex.: toda segunda às 8h, mande a carteira de pedidos por e-mail para mim e para o Rafael"
            className="h-9 min-w-0 flex-1 bg-transparent text-base text-text placeholder:text-text-subtle focus:outline-none"
          />
          <Button type="submit" variant="ai" disabled={!ask.trim()} icon={<ArrowRight className="h-4 w-4" />}>
            Rascunhar
          </Button>
        </form>
      )}

      {waiting.length > 0 && (
        <Callout
          tone="warning"
          className="mb-4"
          title={waiting.length === 1 ? 'Um envio está esperando a sua aprovação' : `${waiting.length} envios estão esperando a sua aprovação`}
          action={
            <button className="text-sm font-medium text-warning underline-offset-2 hover:underline" onClick={() => go({ name: 'automation', id: waiting[0].automationId })}>
              Revisar agora
            </button>
          }
        >
          Nada sai antes de você ler e aprovar.
        </Callout>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Scope>
          label="Mostrar"
          value={scope}
          onChange={setScope}
          options={[
            { id: 'todas', label: 'Todas' },
            { id: 'minhas', label: 'Minhas' },
            { id: 'problema', label: 'Pausadas ou com erro' },
          ]}
        />
        {hidden > 0 && <p className="text-sm text-text-subtle">{hidden === 1 ? 'Uma automação usa' : `${hidden} automações usam`} relatórios que você não vê e não aparece{hidden === 1 ? '' : 'm'} aqui.</p>}
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={<Workflow className="h-5 w-5" />}
            title={scope === 'problema' ? 'Nenhuma automação com problema' : 'Nenhuma automação aqui'}
            description={scope === 'minhas' ? 'Você ainda não criou automações. Descreva uma acima ou use "Nova automação".' : undefined}
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-xs uppercase tracking-wide text-text-subtle">
              <tr>
                <th className="px-4 py-2 font-semibold">Automação</th>
                <th className="px-4 py-2 font-semibold">Quando</th>
                <th className="px-4 py-2 font-semibold">Agente e canal</th>
                <th className="px-4 py-2 font-semibold">Última execução</th>
                <th className="px-4 py-2 font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((item) => (
                <AutomationRow key={item.id} item={item} />
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </Page>
  );
}

function AutomationRow({ item }: { item: Automation }) {
  const store = useStore();
  const { go } = useNav();
  const report = store.reportById(item.reportId);
  const agentDef = store.agents.find((a) => a.id === item.agentId);
  const integration = store.integrations.find((i) => i.id === item.integrationId);
  const last = store.runs.find((r) => r.automationId === item.id);

  return (
    <tr className="cursor-pointer hover:bg-surface-muted" onClick={() => go({ name: 'automation', id: item.id })}>
      <td className="px-4 py-3">
        <button className="text-left font-semibold text-text hover:text-primary" onClick={() => go({ name: 'automation', id: item.id })}>
          {item.name}
        </button>
        {item.origin === 'agente' && <AiMark label="Rascunhada pelo agente e revisada pela pessoa" />}
        <span className="mt-0.5 flex items-center gap-1.5 text-text-muted">
          <Avatar userId={item.ownerId} />
          {report ? `${report.title} · ${report.code}` : 'Relatório indisponível'}
        </span>
      </td>
      <td className="px-4 py-3">
        <span className="block text-text">{item.schedule}</span>
        {item.status === 'ativa' && (
          <span className="flex items-center gap-1 text-text-subtle">
            <Clock3 className="h-3 w-3" aria-hidden /> Próxima: {describeNextRun(item.trigger)}
          </span>
        )}
      </td>
      <td className="px-4 py-3 text-text">
        <span className="block">{agentDef?.name ?? 'Sem agente'}</span>
        <span className="text-text-muted">{integration?.name}</span>
      </td>
      <td className="px-4 py-3">
        {last ? (
          <span className="flex flex-col items-start gap-1">
            <RunStatusBadge status={last.status} />
            <span className="text-text-subtle">{relativeTime(last.at)}</span>
          </span>
        ) : (
          <span className="text-text-subtle">Nunca executou</span>
        )}
      </td>
      <td className="px-4 py-3">
        <AutomationStatusBadge status={item.status} />
      </td>
    </tr>
  );
}
