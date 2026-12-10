import { useState } from 'react';
import { Check, History, Inbox, Settings2, ShieldCheck, UserRound, Users, Bot } from 'lucide-react';
import { Badge, Button, Callout, Card, CardHeader, Dialog, EmptyState, Input, Label, Segmented, Tabs, Textarea, useToast } from '../../design-system';
import { MODULE_LABEL } from '../../data/catalog';
import { CAPABILITY, GRANT_DURATIONS } from '../../data/platform';
import { userById } from '../../data/seed';
import type { AccessGrant, AccessRequest, Capability, ModuleId, PlatformArea, User } from '../../data/types';
import { addDays, isGrantActive } from '../../lib/automation';
import { formatDay, todayIso } from '../../lib/dataQueries';
import { formatDateTime } from '../../lib/format';
import { CAPABILITY_ORDER, CAPABILITY_REQUIRES, canApproveAccess, canReviewRequests, hasAccess, hasByProfile } from '../../lib/permissions';
import { useNav, type PermissionsTab } from '../../state/nav';
import { useStore } from '../../state/store';
import { APPROVAL_LABEL, AgentStatusBadge, Page, PageHeader, joinList } from '../platform/shared';
import { Avatar, PermissionLock } from '../shared/domain';
import { RequestAccessButton, approverNames } from './RequestAccessDialog';

const MODULES: ModuleId[] = ['comercial', 'financeiro', 'estoque'];

const AREA_LABEL: Record<PlatformArea, string> = {
  permissoes: 'Permissões',
  agentes: 'Agentes',
  automacoes: 'Automações',
  integracoes: 'Integrações',
};

const activeGrant = (grants: AccessGrant[], userId: string, capability: Capability) =>
  grants.find((g) => g.userId === userId && g.capability === capability && isGrantActive(g, todayIso()));

export function PermissionsView({ initialTab }: { initialTab?: PermissionsTab }) {
  const store = useStore();
  const reviewer = canReviewRequests(store.user);
  const allowedTabs: PermissionsTab[] = reviewer ? ['meus', 'pedidos', 'pessoas', 'agentes', 'historico'] : ['meus', 'agentes', 'historico'];
  const [tab, setTab] = useState<PermissionsTab>(initialTab && allowedTabs.includes(initialTab) ? initialTab : 'meus');
  const pending = store.requests.filter((r) => r.status === 'pendente');

  const tabs = [
    { id: 'meus' as const, label: 'Meus acessos', icon: <UserRound className="h-4 w-4" /> },
    ...(reviewer ? [{ id: 'pedidos' as const, label: 'Pedidos de acesso', count: pending.length, icon: <Inbox className="h-4 w-4" /> }] : []),
    ...(reviewer ? [{ id: 'pessoas' as const, label: 'Pessoas', icon: <Users className="h-4 w-4" /> }] : []),
    { id: 'agentes' as const, label: 'Agentes', icon: <Bot className="h-4 w-4" /> },
    { id: 'historico' as const, label: 'Histórico', icon: <History className="h-4 w-4" /> },
  ];

  return (
    <Page>
      <PageHeader
        title="Permissões"
        description="O que cada pessoa e cada agente pode ver e fazer. O perfil dá o acesso básico; o resto é liberado por pedido, com motivo, prazo e registro. Ninguém libera para si mesmo nem libera o que não tem."
      />
      <Tabs items={tabs} value={tab} onChange={setTab} />
      <div className="pt-4">
        {tab === 'meus' && <MyAccess />}
        {tab === 'pedidos' && <Requests />}
        {tab === 'pessoas' && <People />}
        {tab === 'agentes' && <AgentsMatrix />}
        {tab === 'historico' && <PlatformHistory />}
      </div>
    </Page>
  );
}

function MyAccess() {
  const { user, grants, requests } = useStore();
  return (
    <Card>
      <CardHeader title="O que você pode fazer" description={`Você está como ${user.name} (${user.roleLabel.toLowerCase()}).`} />
      <ul className="divide-y divide-border">
        {CAPABILITY_ORDER.map((capability) => {
          const info = CAPABILITY[capability];
          const grant = activeGrant(grants, user.id, capability);
          const mine = requests.filter((r) => r.userId === user.id && r.capability === capability);
          const pendingRequest = mine.find((r) => r.status === 'pendente');
          const refused = [...mine].reverse().find((r) => r.status === 'recusado');
          return (
            <li key={capability} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0 max-w-xl">
                <p className="text-base font-medium text-text">{info.label}</p>
                <p className="text-sm text-text-muted">{info.description}</p>
                {grant && (
                  <p className="mt-1 text-sm text-text-muted">
                    Liberado por {userById(grant.grantedBy)?.name} até {formatDay(grant.expiresAt)}. Motivo: {grant.reason}
                  </p>
                )}
                {!hasAccess(user, capability) && !pendingRequest && refused && (
                  <p className="mt-1 text-sm text-text-muted">
                    Pedido recusado por {userById(refused.decidedBy ?? '')?.name} em {formatDateTime(refused.decidedAt ?? refused.at)}: "{refused.note}"
                  </p>
                )}
                {pendingRequest && <p className="mt-1 text-sm text-text-muted">Você pediu em {formatDateTime(pendingRequest.at)}. Quem pode liberar: {approverNames(capability, user.id)}.</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {hasByProfile(user, capability) ? (
                  <Badge tone="success" icon={<Check className="h-3 w-3" />}>
                    Pelo seu perfil
                  </Badge>
                ) : grant ? (
                  <Badge tone="primary">Até {formatDay(grant.expiresAt)}</Badge>
                ) : pendingRequest ? (
                  <Badge tone="warning">Pedido em análise</Badge>
                ) : (
                  <>
                    <Badge>Sem acesso</Badge>
                    <RequestAccessButton capability={capability} />
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Requests() {
  const store = useStore();
  const pending = store.requests.filter((r) => r.status === 'pendente').sort((a, b) => b.at.localeCompare(a.at));
  const answered = store.requests.filter((r) => r.status !== 'pendente').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''));

  return (
    <div className="space-y-4">
      {pending.length === 0 ? (
        <Card>
          <EmptyState icon={<Inbox className="h-5 w-5" />} title="Nenhum pedido esperando" description="Quando alguém pedir acesso pelo agente ou por esta tela, o pedido aparece aqui." />
        </Card>
      ) : (
        pending.map((request) => <RequestCard key={request.id} request={request} />)
      )}
      {answered.length > 0 && (
        <Card>
          <CardHeader title="Respondidos" />
          <ul className="divide-y divide-border">
            {answered.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <Avatar userId={r.userId} />
                <div className="min-w-0 flex-1">
                  <p className="text-text">
                    <strong className="font-medium">{userById(r.userId)?.name}</strong> · {CAPABILITY[r.capability].label}
                  </p>
                  <p className="text-text-muted">
                    {r.status === 'aprovado' ? 'Aprovado' : 'Recusado'} por {userById(r.decidedBy ?? '')?.name} em {formatDateTime(r.decidedAt ?? r.at)}
                    {r.note && `: "${r.note}"`}
                  </p>
                </div>
                <Badge tone={r.status === 'aprovado' ? 'success' : 'neutral'}>{r.status === 'aprovado' ? 'Aprovado' : 'Recusado'}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function RequestCard({ request }: { request: AccessRequest }) {
  const store = useStore();
  const toast = useToast();
  const target = store.people.find((p) => p.id === request.userId)!;
  const decision = canApproveAccess(store.user, request.capability, target);
  const [days, setDays] = useState(30);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState<'aprovar' | 'recusar'>();
  const [error, setError] = useState<string>();
  const required = CAPABILITY_REQUIRES[request.capability];
  const bringsRequired = required && !hasAccess(target, required);

  const decide = async (approve: boolean) => {
    setSaving(approve ? 'aprovar' : 'recusar');
    setError(undefined);
    try {
      await store.decideRequest(request.id, approve, { days, note });
      toast({ message: approve ? `Acesso liberado para ${target.name} até ${formatDay(addDays(todayIso(), days))}.` : `Pedido de ${target.name} recusado.` });
    } catch (e) {
      setError((e as Error).message);
      setSaving(undefined);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3 px-5 py-4">
        <Avatar userId={target.id} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-base text-text">
            <strong className="font-semibold">{target.name}</strong> <span className="text-text-muted">· {target.roleLabel}</span>
          </p>
          <p className="text-base font-medium text-text">{CAPABILITY[request.capability].label}</p>
          <blockquote className="mt-1 border-l-2 border-border-strong pl-2 text-sm text-text-muted">"{request.reason}"</blockquote>
          <p className="mt-1 text-xs text-text-subtle">Pedido em {formatDateTime(request.at)}</p>
        </div>
      </div>
      {decision.allowed ? (
        <div className="space-y-3 border-t border-border px-5 py-3">
          {bringsRequired && (
            <Callout tone="info">
              Aprovar também libera "{CAPABILITY[required].label}", que é necessário para este acesso.
            </Callout>
          )}
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <Label>Vale por</Label>
              <Segmented<string> label="Prazo" value={String(days)} onChange={(v) => setDays(Number(v))} options={GRANT_DURATIONS.map((d) => ({ id: String(d), label: `${d} dias` }))} />
            </div>
            <div className="min-w-[240px] flex-1">
              <Label htmlFor={`note-${request.id}`} hint="(obrigatória para recusar)">
                Observação para {target.name.split(' ')[0]}
              </Label>
              <Input id={`note-${request.id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: liberado para a reunião de fechamento" />
            </div>
            <div className="flex gap-2">
              <Button variant="primary" loading={saving === 'aprovar'} disabled={!!saving} onClick={() => decide(true)}>
                Aprovar
              </Button>
              <Button loading={saving === 'recusar'} disabled={!!saving || !note.trim()} onClick={() => decide(false)}>
                Recusar
              </Button>
            </div>
          </div>
          <p className="text-xs text-text-subtle">O acesso expira sozinho em {formatDay(addDays(todayIso(), days))}. Você pode revogar antes, em Pessoas.</p>
          {error && <Callout tone="danger">{error}</Callout>}
        </div>
      ) : (
        <div className="border-t border-border px-5 py-3">
          <PermissionLock>
            {decision.reason} Quem pode: {approverNames(request.capability, target.id)}.
          </PermissionLock>
        </div>
      )}
    </Card>
  );
}

function People() {
  const store = useStore();
  const [granting, setGranting] = useState<{ person: User; capability: Capability }>();
  const [revoking, setRevoking] = useState<AccessGrant>();

  return (
    <Card className="overflow-x-auto">
      <CardHeader title="Quem pode o quê" description="✓ vem do perfil da pessoa. Datas são acessos liberados por pedido, com prazo. Clique para liberar ou revogar." />
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border bg-surface-muted text-xs uppercase tracking-wide text-text-subtle">
          <tr>
            <th className="px-4 py-2 font-semibold">Pessoa</th>
            {CAPABILITY_ORDER.map((c) => (
              <th key={c} className="px-3 py-2 text-center font-semibold" title={CAPABILITY[c].label}>
                {CAPABILITY[c].short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {store.people.map((person) => (
            <tr key={person.id}>
              <td className="px-4 py-2.5">
                <span className="flex items-center gap-2">
                  <Avatar userId={person.id} />
                  <span>
                    <span className="block font-medium text-text">
                      {person.name}
                      {person.id === store.user.id && <span className="font-normal text-text-muted"> (você)</span>}
                    </span>
                    <span className="block text-xs text-text-muted">{person.roleLabel}</span>
                  </span>
                </span>
              </td>
              {CAPABILITY_ORDER.map((capability) => {
                const label = `${CAPABILITY[capability].label} · ${person.name}`;
                if (hasByProfile(person, capability)) {
                  return (
                    <td key={capability} className="px-3 py-2.5 text-center">
                      <Check className="mx-auto h-4 w-4 text-success" aria-label={`${label}: pelo perfil`} />
                    </td>
                  );
                }
                const grant = activeGrant(store.grants, person.id, capability);
                const can = canApproveAccess(store.user, capability, person).allowed;
                if (grant) {
                  return (
                    <td key={capability} className="px-3 py-2.5 text-center">
                      {can ? (
                        <button
                          className="rounded-sm bg-primary-soft px-1.5 py-0.5 text-xs font-medium text-primary hover:underline"
                          aria-label={`${label}: liberado até ${formatDay(grant.expiresAt)}. Revogar`}
                          onClick={() => setRevoking(grant)}
                        >
                          até {formatDay(grant.expiresAt).slice(0, 5)}
                        </button>
                      ) : (
                        <span className="rounded-sm bg-primary-soft px-1.5 py-0.5 text-xs font-medium text-primary">até {formatDay(grant.expiresAt).slice(0, 5)}</span>
                      )}
                    </td>
                  );
                }
                return (
                  <td key={capability} className="px-3 py-2.5 text-center">
                    {can ? (
                      <button className="rounded-sm px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary-soft" aria-label={`Liberar ${label}`} onClick={() => setGranting({ person, capability })}>
                        Liberar
                      </button>
                    ) : (
                      <span className="text-text-subtle" aria-label={`${label}: sem acesso`}>
                        —
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {granting && <GrantDialog person={granting.person} capability={granting.capability} onClose={() => setGranting(undefined)} />}
      {revoking && <RevokeDialog grant={revoking} onClose={() => setRevoking(undefined)} />}
    </Card>
  );
}

function GrantDialog({ person, capability, onClose }: { person: User; capability: Capability; onClose: () => void }) {
  const { grantAccess } = useStore();
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const required = CAPABILITY_REQUIRES[capability];
  const bringsRequired = required && !hasAccess(person, required);

  const grant = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await grantAccess(person.id, capability, days, reason);
      toast({ message: `Acesso liberado para ${person.name} até ${formatDay(addDays(todayIso(), days))}.` });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Liberar para ${person.name}`}
      description={CAPABILITY[capability].label}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={saving} disabled={reason.trim().length < 10} onClick={grant}>
            Liberar acesso
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-text-muted">{CAPABILITY[capability].description}</p>
        {bringsRequired && <Callout tone="info">Também libera "{CAPABILITY[required].label}", necessário para este acesso.</Callout>}
        <div>
          <Label>Vale por</Label>
          <Segmented<string> label="Prazo" value={String(days)} onChange={(v) => setDays(Number(v))} options={GRANT_DURATIONS.map((d) => ({ id: String(d), label: `${d} dias` }))} />
        </div>
        <div>
          <Label htmlFor="grant-reason" hint="(obrigatório, vai para o histórico)">
            Motivo
          </Label>
          <Textarea id="grant-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: cobrir as férias do Paulo no fechamento de dezembro" />
        </div>
        {error && <Callout tone="danger">{error}</Callout>}
      </div>
    </Dialog>
  );
}

function RevokeDialog({ grant, onClose }: { grant: AccessGrant; onClose: () => void }) {
  const { revokeGrant } = useStore();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const person = userById(grant.userId);

  const revoke = async () => {
    setSaving(true);
    try {
      await revokeGrant(grant.id);
      toast({ message: `Acesso revogado. ${person?.name.split(' ')[0]} perde o acesso agora.` });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Revogar o acesso de ${person?.name}?`}
      description={CAPABILITY[grant.capability].label}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" loading={saving} onClick={revoke}>
            Revogar agora
          </Button>
        </>
      }
    >
      <p className="text-sm text-text-muted">
        Liberado por {userById(grant.grantedBy)?.name} em {formatDateTime(grant.at)}, até {formatDay(grant.expiresAt)}. Motivo: {grant.reason}
      </p>
      {error && <Callout tone="danger" className="mt-3">{error}</Callout>}
    </Dialog>
  );
}

function AgentsMatrix() {
  const { agents, integrations } = useStore();
  const { go } = useNav();
  return (
    <Card className="overflow-x-auto">
      <CardHeader
        title="O que cada agente pode fazer"
        description="Todos os agentes são somente leitura. O assistente da conversa não tem permissões próprias: herda as de quem conversa."
      />
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border bg-surface-muted text-xs uppercase tracking-wide text-text-subtle">
          <tr>
            <th className="px-4 py-2 font-semibold">Agente</th>
            {MODULES.map((m) => (
              <th key={m} className="px-3 py-2 text-center font-semibold">
                {MODULE_LABEL[m]}
              </th>
            ))}
            <th className="px-3 py-2 text-center font-semibold">Dados pessoais</th>
            <th className="px-3 py-2 font-semibold">Canais</th>
            <th className="px-3 py-2 font-semibold">Aprovação</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {agents.map((agent) => (
            <tr key={agent.id}>
              <td className="px-4 py-2.5">
                <span className="flex flex-wrap items-center gap-2 font-medium text-text">
                  {agent.name} <AgentStatusBadge agent={agent} />
                </span>
              </td>
              {agent.builtin ? (
                <td colSpan={4} className="px-3 py-2.5 text-center text-text-muted">
                  Igual ao de quem conversa
                </td>
              ) : (
                <>
                  {MODULES.map((m) => (
                    <td key={m} className="px-3 py-2.5 text-center">
                      {agent.modules.includes(m) ? <Check className="mx-auto h-4 w-4 text-success" aria-label="Pode ler" /> : <span className="text-text-subtle">—</span>}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-center">{agent.personalData ? <Badge tone="warning">Liberados</Badge> : <span className="text-text-muted">Mascarados</span>}</td>
                </>
              )}
              <td className="px-3 py-2.5 text-text">
                {agent.builtin ? 'Nenhum' : joinList(agent.integrationIds.map((id) => integrations.find((i) => i.id === id)?.name ?? id)) || 'Nenhum'}
              </td>
              <td className="px-3 py-2.5 text-text">{agent.builtin ? '—' : APPROVAL_LABEL[agent.approval].label}</td>
              <td className="px-3 py-2.5 text-right">
                <Button size="sm" variant="ghost" icon={<Settings2 className="h-3.5 w-3.5" />} onClick={() => go({ name: 'agent', id: agent.id })}>
                  Abrir
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function PlatformHistory() {
  const { events, user } = useStore();
  const everything = user.role === 'consultor';
  const visible = events.filter((e) => everything || e.actorId === user.id || e.subjectId === user.id).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Card>
      <CardHeader
        title="Histórico da plataforma"
        description={everything ? 'Toda liberação, conexão e mudança de agente ou automação. O registro só cresce.' : 'O que você fez e o que mudou nos seus acessos. Consultores veem o histórico completo.'}
      />
      {visible.length === 0 ? (
        <EmptyState icon={<ShieldCheck className="h-5 w-5" />} title="Nada registrado ainda" />
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((event) => (
            <li key={event.id} className="flex items-start gap-3 px-5 py-3 text-sm">
              <Avatar userId={event.actorId} />
              <div className="min-w-0 flex-1">
                <p className="text-text">
                  <strong className="font-medium">{event.actorId === user.id ? 'Você' : userById(event.actorId)?.name}</strong> · {event.text}
                </p>
                <p className="text-xs text-text-subtle">{formatDateTime(event.at)}</p>
              </div>
              <Badge>{AREA_LABEL[event.area]}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
