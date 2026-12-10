import { Bot, Lock, Plus, Settings2, Sparkles } from 'lucide-react';
import { Badge, Button, Card } from '../../design-system';
import { MODULE_LABEL } from '../../data/catalog';
import { userById } from '../../data/seed';
import type { AgentDef } from '../../data/types';
import { plural } from '../../lib/format';
import { canCreateAutomation, canManageAgent } from '../../lib/permissions';
import { useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { APPROVAL_LABEL, AgentStatusBadge, Detail, Page, PageHeader, joinList } from '../platform/shared';
import { Avatar, PermissionLock } from '../shared/domain';

export function AgentsView() {
  const { agents, user } = useStore();
  const { go } = useNav();
  const create = canCreateAutomation(user);
  const ordered = [...agents].sort((a, b) => Number(!!b.builtin) - Number(!!a.builtin) || a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <Page>
      <PageHeader
        title="Agentes"
        description="Cada agente tem um responsável, lê só os módulos liberados e envia só pelos canais autorizados. Nenhum agente grava, altera ou apaga dados do ERP."
        actions={
          create.allowed ? (
            <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => go({ name: 'agent', id: 'novo' })}>
              Novo agente
            </Button>
          ) : (
            <PermissionLock>{create.reason}</PermissionLock>
          )
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {ordered.map((agent) => (
          <AgentCard key={agent.id} agent={agent} />
        ))}
      </div>
    </Page>
  );
}

function AgentCard({ agent }: { agent: AgentDef }) {
  const { automations, integrations, user } = useStore();
  const { go } = useNav();
  const manage = canManageAgent(user, agent);
  const owner = userById(agent.ownerId);
  const used = automations.filter((a) => a.agentId === agent.id);
  const channels = agent.integrationIds.map((id) => integrations.find((i) => i.id === id)!).filter(Boolean);
  const offline = channels.filter((c) => c.status !== 'conectada');

  return (
    <Card className="flex flex-col">
      <div className="flex items-start gap-3 border-b border-border px-5 py-4">
        <span className={agent.builtin ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ai-soft text-ai' : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary'}>
          {agent.builtin ? <Sparkles className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-text">{agent.name}</h2>
            <AgentStatusBadge agent={agent} />
            {agent.builtin && <Badge tone="ai">Conversa</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-text-muted">{agent.purpose}</p>
          {agent.status === 'pausado' && agent.pausedReason && <p className="mt-1 text-sm text-warning">Pausado: {agent.pausedReason}</p>}
        </div>
      </div>
      <dl className="flex-1 px-5 py-3">
        <Detail label="Lê dados de">{agent.builtin ? 'O que a pessoa que conversa pode ver' : joinList(agent.modules.map((m) => MODULE_LABEL[m]))}</Detail>
        <Detail label="Dados pessoais">
          {agent.builtin ? 'Conforme o perfil da pessoa' : agent.personalData ? <Badge tone="warning">Liberados</Badge> : 'Chegam mascarados'}
        </Detail>
        <Detail label="Envia por">
          {agent.builtin ? (
            'Não envia nada: só responde na conversa'
          ) : channels.length === 0 ? (
            'Nenhum canal liberado'
          ) : (
            <span>
              {joinList(channels.map((c) => c.name))}
              {offline.length > 0 && <span className="text-warning"> · {joinList(offline.map((c) => c.name))} sem conexão</span>}
            </span>
          )}
        </Detail>
        {!agent.builtin && <Detail label="Aprovação humana">{APPROVAL_LABEL[agent.approval].label}</Detail>}
        <Detail label="Responsável">
          <span className="inline-flex items-center gap-1.5">
            <Avatar userId={agent.ownerId} />
            {owner?.name}
          </span>
        </Detail>
        {!agent.builtin && <Detail label="Automações">{used.length ? plural(used.length, 'automação', 'automações') : 'Nenhuma ainda'}</Detail>}
      </dl>
      <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
        {manage.allowed ? (
          <span className="text-sm text-text-muted">Você pode configurar este agente.</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-sm text-text-muted">
            <Lock className="h-3.5 w-3.5 text-text-subtle" aria-hidden />
            {agent.builtin ? 'Herda as permissões de quem conversa.' : 'Só o responsável ou um consultor altera.'}
          </span>
        )}
        <Button size="sm" icon={<Settings2 className="h-3.5 w-3.5" />} onClick={() => go({ name: 'agent', id: agent.id })}>
          {manage.allowed ? 'Configurar' : 'Ver configuração'}
        </Button>
      </div>
    </Card>
  );
}
