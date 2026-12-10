import { useCallback, useMemo, useRef, useState } from 'react';
import { MODULE_LABEL } from '../data/catalog';
import { AGENTS, AUTOMATIONS, CAPABILITY, INTEGRATIONS, SEED_EVENTS, SEED_GRANTS, SEED_REQUESTS, SEED_RUNS } from '../data/platform';
import { USERS, userById } from '../data/seed';
import type {
  AccessGrant,
  AccessRequest,
  AgentDef,
  Automation,
  AutomationRun,
  Capability,
  Integration,
  IntegrationId,
  PlatformArea,
  PlatformEvent,
  QueryDef,
  Report,
  User,
} from '../data/types';
import { addDays, checkAutomation, describeTrigger, hasBlockingIssue, isGrantActive, previewRun, type AutomationDraft } from '../lib/automation';
import { formatDay, todayIso } from '../lib/dataQueries';
import {
  CAPABILITY_REQUIRES,
  canApproveAccess,
  canCreateAutomation,
  canEditAutomation,
  canGiveAgentModule,
  canManageAgent,
  canManagePlatform,
  canSeePersonalData,
  hasAccess,
  type Decision,
} from '../lib/permissions';

export class PlatformError extends Error {}

interface PlatformData {
  agents: AgentDef[];
  automations: Automation[];
  runs: AutomationRun[];
  integrations: Integration[];
  grants: AccessGrant[];
  requests: AccessRequest[];
  events: PlatformEvent[];
}

const initialPlatform = (): PlatformData => ({
  agents: structuredClone(AGENTS),
  automations: structuredClone(AUTOMATIONS),
  runs: structuredClone(SEED_RUNS),
  integrations: structuredClone(INTEGRATIONS),
  grants: structuredClone(SEED_GRANTS),
  requests: structuredClone(SEED_REQUESTS),
  events: structuredClone(SEED_EVENTS),
});

export function withGrants(base: User, grants: AccessGrant[], today = todayIso()): User {
  const active = grants.filter((g) => g.userId === base.id && isGrantActive(g, today)).map((g) => g.capability);
  return { ...base, grants: [...new Set(active)] };
}

export interface PlatformActions {
  saveAgent: (agent: AgentDef) => Promise<AgentDef>;
  setAgentStatus: (agentId: string, status: AgentDef['status'], reason?: string) => Promise<void>;
  saveAutomation: (draft: AutomationDraft) => Promise<Automation>;
  setAutomationStatus: (automationId: string, status: 'ativa' | 'pausada') => Promise<void>;
  deleteAutomation: (automationId: string) => void;
  runAutomation: (automationId: string) => Promise<AutomationRun>;
  decideRun: (runId: string, approve: boolean) => Promise<void>;
  connectIntegration: (integrationId: IntegrationId, account: string) => Promise<void>;
  disconnectIntegration: (integrationId: IntegrationId) => Promise<number>;
  testIntegration: (integrationId: IntegrationId) => Promise<void>;
  requestAccess: (capability: Capability, reason: string) => Promise<void>;
  decideRequest: (requestId: string, approve: boolean, options: { days: number; note: string }) => Promise<void>;
  grantAccess: (userId: string, capability: Capability, days: number, reason: string) => Promise<void>;
  revokeGrant: (grantId: string) => Promise<void>;
}

export interface PlatformState extends PlatformData, PlatformActions {
  user: User;
  people: User[];
  resetPlatform: () => void;
}

interface Options {
  userId: string;
  saveFails: () => boolean;
  agentFails: () => boolean;
  reports: () => Report[];
  queries: () => QueryDef[];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let seq = 0;
const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;
const now = () => new Date().toISOString();
const ensure = (decision: Decision) => {
  if (!decision.allowed) throw new PlatformError(decision.reason ?? 'Você não tem permissão para isso.');
};
const nameOf = (userId: string) => userById(userId)?.name ?? 'Alguém';

export function usePlatformState({ userId, saveFails, agentFails, reports, queries }: Options): PlatformState {
  const [data, setData] = useState<PlatformData>(initialPlatform);
  const dataRef = useRef(data);
  dataRef.current = data;

  const update = useCallback((change: (d: PlatformData) => PlatformData) => {
    const next = change(dataRef.current);
    dataRef.current = next;
    setData(next);
  }, []);

  const people = useMemo(() => USERS.map((u) => withGrants(u, data.grants)), [data.grants]);
  const user = people.find((p) => p.id === userId)!;
  const userRef = useRef(user);
  userRef.current = user;

  const effectivePeople = () => USERS.map((u) => withGrants(u, dataRef.current.grants));
  const effectiveUser = (id: string) => effectivePeople().find((p) => p.id === id)!;

  const log = (actor: User, area: PlatformArea, text: string, subjectId?: string): PlatformEvent => ({ id: uid('e'), at: now(), actorId: actor.id, area, text, subjectId });

  const guard = useCallback(
    async (ms = 700) => {
      await wait(ms);
      if (saveFails()) throw new PlatformError('Não foi possível salvar agora. Nada foi alterado.');
    },
    [saveFails],
  );

  const contextFor = (owner: User) => ({
    owner,
    people: effectivePeople(),
    agents: dataRef.current.agents,
    integrations: dataRef.current.integrations,
    reports: reports(),
    queries: queries(),
  });

  const saveAgent: PlatformActions['saveAgent'] = async (agent) => {
    const actor = userRef.current;
    await guard();
    const existing = dataRef.current.agents.find((a) => a.id === agent.id);
    if (existing) ensure(canManageAgent(actor, existing));
    else ensure(canCreateAutomation(actor));
    const addedModules = agent.modules.filter((m) => !existing?.modules.includes(m));
    for (const module of addedModules) ensure(canGiveAgentModule(actor, module));
    if (agent.personalData && !existing?.personalData) ensure(canSeePersonalData(actor));
    if (!agent.name.trim()) throw new PlatformError('Dê um nome ao agente.');
    if (agent.modules.length === 0) throw new PlatformError('Escolha pelo menos um módulo que o agente pode ler.');
    if (agent.personalData && agent.approval === 'nunca') throw new PlatformError('Um agente que lê dados pessoais precisa pedir aprovação antes de enviar.');

    const saved: AgentDef = existing ? { ...agent } : { ...agent, id: uid('ag'), ownerId: actor.id };
    const changes: string[] = [];
    if (!existing) changes.push(`com acesso a ${saved.modules.map((m) => MODULE_LABEL[m]).join(', ')}`);
    else {
      if (addedModules.length) changes.push(`liberou ${addedModules.map((m) => MODULE_LABEL[m]).join(', ')}`);
      const removed = existing.modules.filter((m) => !agent.modules.includes(m));
      if (removed.length) changes.push(`tirou ${removed.map((m) => MODULE_LABEL[m]).join(', ')}`);
      if (existing.personalData !== agent.personalData) changes.push(agent.personalData ? 'liberou dados pessoais' : 'tirou dados pessoais');
      if (existing.approval !== agent.approval) changes.push('mudou a regra de aprovação');
      if (existing.integrationIds.join() !== agent.integrationIds.join()) changes.push('mudou os canais de envio');
      if (existing.instructions !== agent.instructions) changes.push('ajustou as instruções');
    }
    const text = existing
      ? `Alterou o "${saved.name}"${changes.length ? `: ${changes.join(', ')}` : ''}.`
      : `Criou o "${saved.name}" ${changes.join('')}.`;
    update((d) => ({
      ...d,
      agents: existing ? d.agents.map((a) => (a.id === saved.id ? saved : a)) : [...d.agents, saved],
      events: [...d.events, log(actor, 'agentes', text, saved.id)],
    }));
    return saved;
  };

  const setAgentStatus: PlatformActions['setAgentStatus'] = async (agentId, status, reason) => {
    const actor = userRef.current;
    await guard(400);
    const agent = dataRef.current.agents.find((a) => a.id === agentId)!;
    ensure(canManageAgent(actor, agent));
    const next: AgentDef = { ...agent, status, pausedReason: status === 'pausado' ? reason?.trim() || undefined : undefined };
    const text = status === 'pausado' ? `Pausou o "${agent.name}"${next.pausedReason ? `: ${next.pausedReason}` : '.'}` : `Reativou o "${agent.name}".`;
    update((d) => ({ ...d, agents: d.agents.map((a) => (a.id === agentId ? next : a)), events: [...d.events, log(actor, 'agentes', text, agentId)] }));
  };

  const saveAutomation: PlatformActions['saveAutomation'] = async (draft) => {
    const actor = userRef.current;
    await guard();
    const existing = draft.id ? dataRef.current.automations.find((a) => a.id === draft.id) : undefined;
    if (existing) ensure(canEditAutomation(actor, existing));
    else ensure(canCreateAutomation(actor));
    const owner = existing ? effectiveUser(existing.ownerId) : actor;
    const issues = checkAutomation(draft, contextFor(owner));
    if (hasBlockingIssue(issues)) throw new PlatformError(issues.find((i) => i.level === 'erro')!.text);
    const report = reports().find((r) => r.id === draft.reportId)!;
    const saved: Automation = {
      id: existing?.id ?? uid('a_'),
      name: draft.name.trim(),
      reportId: draft.reportId,
      queryId: report.queryId,
      trigger: draft.trigger,
      schedule: describeTrigger(draft.trigger),
      agentId: draft.agentId,
      integrationId: draft.integrationId,
      recipientIds: draft.recipientIds,
      format: draft.format,
      instructions: draft.instructions.trim(),
      ownerId: existing?.ownerId ?? actor.id,
      status: 'ativa',
      origin: existing?.origin ?? draft.origin,
      createdAt: existing?.createdAt ?? now(),
      updatedAt: now(),
    };
    const text = existing
      ? `Alterou a automação "${saved.name}".`
      : `Criou a automação "${saved.name}" (${saved.schedule.toLowerCase()})${draft.origin === 'agente' ? ', a partir de um rascunho do agente' : ''}.`;
    update((d) => ({
      ...d,
      automations: existing ? d.automations.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...d.automations],
      events: [...d.events, log(actor, 'automacoes', text, saved.id)],
    }));
    return saved;
  };

  const setAutomationStatus: PlatformActions['setAutomationStatus'] = async (automationId, status) => {
    const actor = userRef.current;
    await guard(400);
    const item = dataRef.current.automations.find((a) => a.id === automationId)!;
    ensure(canEditAutomation(actor, item));
    if (status === 'ativa') {
      const issues = checkAutomation(item, contextFor(effectiveUser(item.ownerId)));
      if (hasBlockingIssue(issues)) throw new PlatformError(`Não dá para reativar: ${issues.find((i) => i.level === 'erro')!.text}`);
    }
    update((d) => ({
      ...d,
      automations: d.automations.map((a) => (a.id === automationId ? { ...a, status, updatedAt: now() } : a)),
      events: [...d.events, log(actor, 'automacoes', `${status === 'ativa' ? 'Reativou' : 'Pausou'} a automação "${item.name}".`, automationId)],
    }));
  };

  const deleteAutomation: PlatformActions['deleteAutomation'] = (automationId) => {
    const actor = userRef.current;
    const item = dataRef.current.automations.find((a) => a.id === automationId);
    if (!item) return;
    ensure(canEditAutomation(actor, item));
    update((d) => ({
      ...d,
      automations: d.automations.filter((a) => a.id !== automationId),
      events: [...d.events, log(actor, 'automacoes', `Excluiu a automação "${item.name}". O histórico de execuções foi mantido.`, automationId)],
    }));
  };

  const runAutomation: PlatformActions['runAutomation'] = async (automationId) => {
    const actor = userRef.current;
    await wait(1400);
    const item = dataRef.current.automations.find((a) => a.id === automationId)!;
    ensure(canEditAutomation(actor, item));
    const owner = effectiveUser(item.ownerId);
    const issues = checkAutomation(item, contextFor(owner));
    const report = reports().find((r) => r.id === item.reportId);
    const integration = dataRef.current.integrations.find((i) => i.id === item.integrationId)!;
    const agent = dataRef.current.agents.find((a) => a.id === item.agentId);
    const base = { id: uid('run'), automationId, at: now(), manual: true };

    let run: AutomationRun;
    if (agentFails()) {
      run = { ...base, status: 'falha', rows: 0, summary: 'O agente falhou no meio da execução. Nada foi enviado.', detail: 'Você pode executar de novo. Envios pela metade nunca saem.' };
    } else if (hasBlockingIssue(issues) || !report) {
      run = { ...base, status: 'falha', rows: 0, summary: 'Execução bloqueada antes de ler os dados.', detail: issues.find((i) => i.level === 'erro')?.text ?? 'Relatório indisponível.' };
    } else {
      const preview = previewRun(item, report, integration);
      const hadSuccess = dataRef.current.runs.some((r) => r.automationId === automationId && r.status === 'sucesso');
      const needsApproval = agent?.approval === 'sempre' || (agent?.approval === 'primeira_vez' && !hadSuccess);
      run = needsApproval
        ? { ...base, status: 'aguardando', rows: preview.rows, summary: `${preview.summary} Esperando aprovação.`, detail: preview.message }
        : { ...base, status: 'sucesso', rows: preview.rows, summary: preview.summary.replace('pronto para', 'enviado para'), detail: preview.message };
    }
    update((d) => ({ ...d, runs: [run, ...d.runs] }));
    return run;
  };

  const decideRun: PlatformActions['decideRun'] = async (runId, approve) => {
    const actor = userRef.current;
    await guard(500);
    const run = dataRef.current.runs.find((r) => r.id === runId)!;
    const item = dataRef.current.automations.find((a) => a.id === run.automationId);
    if (!item) throw new PlatformError('A automação não existe mais.');
    ensure(canEditAutomation(actor, item));
    if (run.status !== 'aguardando') throw new PlatformError('Esta execução já foi decidida.');
    const next: AutomationRun = {
      ...run,
      status: approve ? 'sucesso' : 'descartada',
      decidedBy: actor.id,
      summary: approve ? run.summary.replace('pronto para', 'enviado para').replace(' Esperando aprovação.', '') : 'Descartado na revisão. Nada foi enviado.',
    };
    update((d) => ({
      ...d,
      runs: d.runs.map((r) => (r.id === runId ? next : r)),
      events: [...d.events, log(actor, 'automacoes', `${approve ? 'Aprovou' : 'Descartou'} o envio de "${item.name}".`, item.id)],
    }));
  };

  const connectIntegration: PlatformActions['connectIntegration'] = async (integrationId, account) => {
    const actor = userRef.current;
    await guard(1100);
    ensure(canManagePlatform(actor));
    if (!account.trim()) throw new PlatformError('Informe a conta que será usada.');
    const integration = dataRef.current.integrations.find((i) => i.id === integrationId)!;
    const reconnect = integration.status === 'erro';
    const next: Integration = { ...integration, status: 'conectada', account: account.trim(), error: undefined, connectedBy: actor.id, connectedAt: now(), lastCheckAt: now() };
    update((d) => ({
      ...d,
      integrations: d.integrations.map((i) => (i.id === integrationId ? next : i)),
      automations: d.automations.map((a) => (a.integrationId === integrationId && a.status === 'erro' ? { ...a, status: 'ativa' } : a)),
      events: [...d.events, log(actor, 'integracoes', `${reconnect ? 'Reconectou' : 'Conectou'} ${integration.name} (${next.account}).`, integrationId)],
    }));
  };

  const disconnectIntegration: PlatformActions['disconnectIntegration'] = async (integrationId) => {
    const actor = userRef.current;
    await guard(600);
    ensure(canManagePlatform(actor));
    const integration = dataRef.current.integrations.find((i) => i.id === integrationId)!;
    const affected = dataRef.current.automations.filter((a) => a.integrationId === integrationId && a.status !== 'pausada');
    update((d) => ({
      ...d,
      integrations: d.integrations.map((i) => (i.id === integrationId ? { ...i, status: 'desconectada', error: undefined, account: undefined } : i)),
      automations: d.automations.map((a) => (affected.some((x) => x.id === a.id) ? { ...a, status: 'pausada', updatedAt: now() } : a)),
      events: [
        ...d.events,
        log(actor, 'integracoes', `Desconectou ${integration.name}${affected.length ? ` e pausou ${affected.length} automaç${affected.length > 1 ? 'ões' : 'ão'}` : ''}.`, integrationId),
      ],
    }));
    return affected.length;
  };

  const testIntegration: PlatformActions['testIntegration'] = async (integrationId) => {
    const actor = userRef.current;
    await wait(900);
    ensure(canManagePlatform(actor));
    const integration = dataRef.current.integrations.find((i) => i.id === integrationId)!;
    if (integration.status === 'erro') throw new PlatformError(integration.error ?? 'A conexão está com erro.');
    if (integration.status !== 'conectada') throw new PlatformError(`${integration.name} não está conectado.`);
    if (saveFails()) throw new PlatformError(`${integration.name} não respondeu. Tente de novo em alguns minutos.`);
    update((d) => ({ ...d, integrations: d.integrations.map((i) => (i.id === integrationId ? { ...i, lastCheckAt: now() } : i)) }));
  };

  const requestAccess: PlatformActions['requestAccess'] = async (capability, reason) => {
    const actor = userRef.current;
    await guard(600);
    if (hasAccess(actor, capability)) throw new PlatformError('Você já tem este acesso.');
    if (dataRef.current.requests.some((r) => r.userId === actor.id && r.capability === capability && r.status === 'pendente')) {
      throw new PlatformError('Você já pediu este acesso. O pedido está esperando resposta.');
    }
    if (reason.trim().length < 10) throw new PlatformError('Conte para que você precisa do acesso (pelo menos 10 caracteres).');
    const request: AccessRequest = { id: uid('req'), userId: actor.id, capability, reason: reason.trim(), at: now(), status: 'pendente' };
    update((d) => ({
      ...d,
      requests: [...d.requests, request],
      events: [...d.events, log(actor, 'permissoes', `Pediu acesso: "${CAPABILITY[capability].label}".`, actor.id)],
    }));
  };

  const grantsFor = (target: User, capability: Capability): Capability[] => {
    const required = CAPABILITY_REQUIRES[capability];
    return required && !hasAccess(target, required) ? [capability, required] : [capability];
  };

  const newGrant = (actor: User, userIdToGrant: string, capability: Capability, days: number, reason: string): AccessGrant => ({
    id: uid('g'),
    userId: userIdToGrant,
    capability,
    grantedBy: actor.id,
    at: now(),
    expiresAt: addDays(todayIso(), days),
    reason,
  });

  const decideRequest: PlatformActions['decideRequest'] = async (requestId, approve, { days, note }) => {
    const actor = userRef.current;
    await guard();
    const request = dataRef.current.requests.find((r) => r.id === requestId)!;
    if (request.status !== 'pendente') throw new PlatformError('Este pedido já foi respondido.');
    const target = effectiveUser(request.userId);
    ensure(canApproveAccess(actor, request.capability, target));
    if (!approve && !note.trim()) throw new PlatformError('Explique o motivo da recusa: a pessoa vai ler.');
    const grants = approve ? grantsFor(target, request.capability).map((cap) => newGrant(actor, target.id, cap, days, request.reason)) : [];
    const label = CAPABILITY[request.capability].label;
    const text = approve
      ? `Liberou "${label}" para ${target.name} até ${formatDay(grants[0].expiresAt)}.`
      : `Recusou o pedido de ${target.name}: "${label}".`;
    update((d) => ({
      ...d,
      grants: [...d.grants, ...grants],
      requests: d.requests.map((r) =>
        r.id === requestId ? { ...r, status: approve ? 'aprovado' : 'recusado', decidedBy: actor.id, decidedAt: now(), note: note.trim() || undefined } : r,
      ),
      events: [...d.events, log(actor, 'permissoes', text, target.id)],
    }));
  };

  const grantAccess: PlatformActions['grantAccess'] = async (targetId, capability, days, reason) => {
    const actor = userRef.current;
    await guard();
    const target = effectiveUser(targetId);
    ensure(canApproveAccess(actor, capability, target));
    if (hasAccess(target, capability)) throw new PlatformError(`${target.name} já tem este acesso.`);
    if (reason.trim().length < 10) throw new PlatformError('Registre o motivo da liberação (pelo menos 10 caracteres).');
    const grants = grantsFor(target, capability).map((cap) => newGrant(actor, target.id, cap, days, reason.trim()));
    update((d) => ({
      ...d,
      grants: [...d.grants, ...grants],
      requests: d.requests.map((r) =>
        r.userId === targetId && r.capability === capability && r.status === 'pendente'
          ? { ...r, status: 'aprovado', decidedBy: actor.id, decidedAt: now() }
          : r,
      ),
      events: [...d.events, log(actor, 'permissoes', `Liberou "${CAPABILITY[capability].label}" para ${target.name} até ${formatDay(grants[0].expiresAt)}.`, target.id)],
    }));
  };

  const revokeGrant: PlatformActions['revokeGrant'] = async (grantId) => {
    const actor = userRef.current;
    await guard(500);
    const grant = dataRef.current.grants.find((g) => g.id === grantId)!;
    const target = effectiveUser(grant.userId);
    ensure(canApproveAccess(actor, grant.capability, target));
    update((d) => ({
      ...d,
      grants: d.grants.map((g) => (g.id === grantId ? { ...g, revokedAt: now(), revokedBy: actor.id } : g)),
      events: [...d.events, log(actor, 'permissoes', `Revogou "${CAPABILITY[grant.capability].label}" de ${nameOf(grant.userId)}.`, grant.userId)],
    }));
  };

  return {
    ...data,
    user,
    people,
    saveAgent,
    setAgentStatus,
    saveAutomation,
    setAutomationStatus,
    deleteAutomation,
    runAutomation,
    decideRun,
    connectIntegration,
    disconnectIntegration,
    testIntegration,
    requestAccess,
    decideRequest,
    grantAccess,
    revokeGrant,
    resetPlatform: () => update(() => initialPlatform()),
  };
}
