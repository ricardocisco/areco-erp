/*
 * Conversa com o agente. O agente só tem ferramentas de leitura:
 * buscar relatórios, explicar um relatório e montar um rascunho na tela.
 * Ele não tem nenhuma função para salvar, publicar ou mudar permissões.
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { fieldById } from '../../data/catalog';
import type { DraftSpec } from '../../data/types';
import { explainReport } from '../../lib/explain';
import { othersAffected } from '../../lib/impact';
import { suggestAgent, suggestName, type AutomationDraft } from '../../lib/automation';
import { canCreateAutomation, canCreateReport, canSeeField, canViewReport } from '../../lib/permissions';
import { scoreQueryAgainstDraft } from '../../lib/similarity';
import { nextAutomationKey, nextDataKey, nextDraftKey, useNav } from '../../state/nav';
import { useStore, type StoreReader } from '../../state/store';
import { DATA_INTENTS, EXAMPLE_PROMPTS, parsePrompt, summarizeDataQuery, type AutomationHint, type DataQuery } from './parse';
import type { AgentMessage, AgentReply, PendingWork } from './types';

interface Agent {
  open: boolean;
  setOpen: (open: boolean) => void;
  messages: AgentMessage[];
  pending: PendingWork | null;
  draftText: string;
  setDraftText: (text: string) => void;
  send: (prompt: string) => void;
  explain: (reportId: string) => void;
  buildDraft: (spec: DraftSpec, prompt: string) => void;
  clear: () => void;
}

const AgentContext = createContext<Agent | null>(null);
const STEP_MS = 480;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let mid = 0;
const msgId = () => `m${mid++}`;

type StepOutcome = 'ok' | 'failed' | 'cancelled';

export function AgentProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const storeRef = useRef<StoreReader>(store);
  storeRef.current = store;
  const sessionRef = useRef(0);
  const { view, go } = useNav();
  const viewRef = useRef(view);
  viewRef.current = view;

  const [open, setOpen] = useState(true);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [pending, setPending] = useState<PendingWork | null>(null);
  const [draftText, setDraftText] = useState('');

  const push = (m: Omit<AgentMessage, 'id'>) => setMessages((list) => [...list, { ...m, id: msgId() }]);
  const reply = (r: AgentReply) => push({ from: 'agent', reply: r });

  /** Mostra as etapas uma a uma. Se a demonstração pedir falha, falha no meio. */
  const runSteps = useCallback(async (steps: string[]): Promise<StepOutcome> => {
    const session = sessionRef.current;
    for (let i = 0; i < steps.length; i++) {
      setPending({ steps, current: i });
      await wait(STEP_MS);
      if (sessionRef.current !== session) return 'cancelled';
      if (storeRef.current.demo.agentFails && i === steps.length - 2) {
        setPending(null);
        return 'failed';
      }
    }
    setPending(null);
    return 'ok';
  }, []);

  const explain = useCallback(
    async (reportId: string) => {
      setOpen(true);
      const s = storeRef.current;
      const report = s.reportById(reportId);
      if (!report) return;
      push({ from: 'person', text: `Explique o relatório "${report.title}"` });
      const outcome = await runSteps(['Lendo a definição do relatório', 'Traduzindo para linguagem de negócio', 'Verificando quem mais usa']);
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') return reply({ type: 'error', text: 'Não consegui ler este relatório agora. Nada foi alterado.', retry: () => explain(reportId) });
      const latest = storeRef.current;
      const query = latest.queryById(report.queryId)!;
      const others = othersAffected(query.id, report.id, latest.reports, latest.automations);
      reply({
        type: 'explain',
        reportId,
        explanation: explainReport(report, query, latest.user, { reports: others.reports.length, automations: others.automations }),
      });
    },
    [runSteps],
  );

  const runDataQuery = useCallback(
    async (query: DataQuery) => {
      const intent = DATA_INTENTS[query.kind];
      const outcome = await runSteps(['Entendendo o pedido', intent.finding, 'Conferindo suas permissões', 'Consultando em modo somente leitura']);
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') {
        return reply({
          type: 'error',
          text: 'Não consegui concluir a consulta agora. Nada foi alterado nem exportado. Você pode tentar de novo.',
          retry: () => runDataQuery(query),
        });
      }

      const s = storeRef.current;
      const access = intent.permission(s.user);
      if (!access.allowed) return reply({ type: 'denied', title: intent.deniedTitle, reason: access.reason ?? '', capability: intent.capability });

      const source = s.reportById(intent.sourceReportId);
      if (!source || source.status !== 'publicado') {
        return reply({
          type: 'info',
          text: 'O relatório oficial que responde a essa pergunta não está disponível agora. Não montei os números por outro caminho: fale com um consultor.',
        });
      }

      go({ name: 'data', key: nextDataKey(), query });
      reply({ type: 'data-ready', query, text: summarizeDataQuery(query, s.user, source) });
    },
    [go, runSteps],
  );

  const draftAutomation = useCallback(
    async (hint: AutomationHint) => {
      const outcome = await runSteps(['Entendendo o pedido', 'Escolhendo o relatório oficial', 'Escolhendo o agente e o canal', 'Conferindo permissões']);
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') {
        return reply({ type: 'error', text: 'Não consegui montar o rascunho da automação agora. Nada foi criado.', retry: () => draftAutomation(hint) });
      }

      const s = storeRef.current;
      const allowed = canCreateAutomation(s.user);
      if (!allowed.allowed) {
        return reply({ type: 'denied', title: 'Você não pode criar automações', reason: allowed.reason ?? '', capability: 'criar_automacoes' });
      }

      const report = hint.reportId ? s.reportById(hint.reportId) : undefined;
      if (report && !canViewReport(s.user, report)) {
        const capability = report.id === 'r41200' ? 'fechamento' : report.id === 'r10050' ? 'clientes' : undefined;
        return reply({
          type: 'denied',
          title: `Você não vê "${report.title}"`,
          reason: 'Uma automação só pode enviar o que quem a cria consegue ver. Peça acesso ao relatório antes de agendar o envio.',
          capability,
        });
      }

      const agentChoice = suggestAgent(report, s.agents, hint.integrationId);
      const recipientIds = [...new Set([s.user.id, ...hint.recipientIds])];
      const draft: AutomationDraft = {
        name: suggestName(report, hint.trigger),
        reportId: report?.id ?? '',
        trigger: hint.trigger,
        agentId: agentChoice?.id ?? '',
        integrationId: hint.integrationId,
        recipientIds,
        format: hint.format,
        instructions: '',
        origin: 'agente',
      };
      const assumptions = [...hint.assumptions];
      if (agentChoice) assumptions.push(`Escolhi o "${agentChoice.name}", que lê dados do módulo do relatório e pode usar o canal pedido.`);
      else if (report) assumptions.push('Nenhum agente ativo lê esse módulo pelo canal pedido. Escolha um agente na revisão ou peça a um consultor.');
      const aiKeys: Array<keyof AutomationDraft> = ['name', 'trigger', 'integrationId', 'recipientIds', 'format'];
      if (report) aiKeys.push('reportId');
      if (agentChoice) aiKeys.push('agentId');

      const session = { key: nextAutomationKey(), draft, aiKeys, prompt: hint.prompt, assumptions };
      go({ name: 'automation-edit', session });
      reply({
        type: 'automation-draft',
        session,
        text: report
          ? `Montei ao lado o rascunho "${draft.name}". Nada foi ativado: confira o agente, o horário e quem recebe, e clique em "Ativar automação".`
          : 'Montei ao lado um rascunho de automação, mas falta escolher o relatório. Nada foi ativado.',
      });
    },
    [go, runSteps],
  );

  const send = useCallback(
    async (prompt: string) => {
      const text = prompt.trim();
      if (!text) return;
      setOpen(true);
      setDraftText('');
      push({ from: 'person', text });

      const session = sessionRef.current;
      const parsed = parsePrompt(text);
      const current = viewRef.current;

      if (parsed.kind === 'data') return runDataQuery(parsed.query);
      if (parsed.kind === 'automation') return draftAutomation(parsed.hint);

      if (parsed.kind === 'explain') {
        if (current.name === 'report') return explain(current.id);
        await wait(STEP_MS);
        if (sessionRef.current !== session) return;
        return reply({
          type: 'clarify',
          text: 'Qual relatório você quer entender? Abra um relatório no catálogo e me peça de novo, ou use o botão "Explicar" na página dele.',
          suggestions: [],
        });
      }

      if (parsed.kind === 'unclear') {
        await wait(STEP_MS);
        if (sessionRef.current !== session) return;
        return reply({
          type: 'clarify',
          text: 'Não entendi de quais dados você precisa. Me diga o assunto (pedidos, títulos a receber, estoque, fechamento financeiro ou clientes) e o recorte, ou peça um envio recorrente. Por exemplo:',
          suggestions: EXAMPLE_PROMPTS.slice(0, 3),
        });
      }

      const outcome = await runSteps(['Entendendo o pedido', 'Procurando relatórios parecidos', 'Conferindo suas permissões']);
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') {
        return reply({
          type: 'error',
          text: 'Não consegui concluir a busca agora. Nada foi alterado. Você pode tentar de novo ou procurar pelo catálogo.',
          retry: () => send(text),
        });
      }

      const s = storeRef.current;
      const matches = s.reports
        .filter((r) => r.status === 'publicado' && canViewReport(s.user, r))
        .map((r) => {
          const q = s.queryById(r.queryId)!;
          return { reportId: r.id, ...scoreQueryAgainstDraft(q, parsed.spec) };
        })
        .filter((m) => m.score >= 0.4)
        .sort((a, b) => b.score - a.score || Number(s.reportById(b.reportId)!.official) - Number(s.reportById(a.reportId)!.official));

      // Relatórios que usam a mesma consulta mostram os mesmos dados: aparece um só, com a contagem das cópias.
      const byQuery = new Map<string, (typeof matches)[number] & { copies: number }>();
      for (const m of matches) {
        const qid = s.reportById(m.reportId)!.queryId;
        const seen = byQuery.get(qid);
        if (seen) seen.copies++;
        else byQuery.set(qid, { ...m, copies: 0 });
      }
      const unique = [...byQuery.values()].slice(0, 3);

      const lockedFieldIds = parsed.spec.fieldIds.filter((id) => !canSeeField(s.user, fieldById(id)!).allowed);

      reply({
        type: 'matches',
        spec: parsed.spec,
        prompt: text,
        matches: unique,
        lockedFieldIds,
        assumptions: parsed.assumptions,
        canCreate: canCreateReport(s.user),
      });
    },
    [draftAutomation, explain, runDataQuery, runSteps],
  );

  const buildDraft = useCallback(
    async (spec: DraftSpec, prompt: string) => {
      const outcome = await runSteps(['Escolhendo campos e filtros', 'Gerando prévia com dados de exemplo', 'Analisando impacto']);
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') {
        return reply({
          type: 'error',
          text: 'Não consegui montar o rascunho agora. Nada foi criado.',
          retry: () => buildDraft(spec, prompt),
        });
      }
      const s = storeRef.current;
      const lockedCount = spec.fieldIds.filter((id) => !canSeeField(s.user, fieldById(id)!).allowed).length;
      go({
        name: 'draft',
        draft: {
          key: nextDraftKey(),
          mode: 'new',
          spec,
          origin: 'agente',
          aiFieldIds: spec.fieldIds,
          aiFilterIds: spec.filterIds,
          prompt,
        },
      });
      reply({ type: 'draft-ready', title: spec.title, lockedCount });
    },
    [go, runSteps],
  );

  const value: Agent = {
    open,
    setOpen,
    messages,
    pending,
    draftText,
    setDraftText,
    send,
    explain,
    buildDraft,
    clear: () => {
      sessionRef.current++;
      setMessages([]);
      setPending(null);
      setDraftText('');
    },
  };

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgent(): Agent {
  const agent = useContext(AgentContext);
  if (!agent) throw new Error('useAgent precisa estar dentro de AgentProvider');
  return agent;
}
