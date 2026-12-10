import { fieldById, MODULE_LABEL } from '../data/catalog';
import type {
  AccessGrant,
  AgentDef,
  Automation,
  AutomationEvent,
  DeliveryFormat,
  Integration,
  IntegrationId,
  QueryDef,
  Report,
  Trigger,
  User,
  Weekday,
} from '../data/types';
import { computeClosing, describePeriod, formatDay, periodFromText, percentChange, todayIso } from './dataQueries';
import { formatMoney, plural } from './format';
import { canExportPersonalData, canSeeField, canSeePersonalData, canViewReport } from './permissions';
import { TODAY } from './sampleRows';

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  0: 'domingo',
  1: 'segunda',
  2: 'terça',
  3: 'quarta',
  4: 'quinta',
  5: 'sexta',
  6: 'sábado',
};

export const EVENT_LABEL: Record<AutomationEvent, string> = {
  titulos_vencidos: 'Quando houver títulos vencidos',
  estoque_parado: 'Quando um material passar de 90 dias parado',
  pedido_atrasado: 'Quando um pedido atrasar a entrega',
};

export const FORMAT_LABEL: Record<DeliveryFormat, string> = {
  resumo: 'Resumo escrito pelo agente',
  resumo_planilha: 'Resumo e planilha anexa',
};

export interface AutomationDraft {
  id?: string;
  name: string;
  reportId: string;
  trigger: Trigger;
  agentId: string;
  integrationId: IntegrationId;
  recipientIds: string[];
  format: DeliveryFormat;
  instructions: string;
  origin: 'manual' | 'agente';
}

export function draftFromAutomation(item: Automation): AutomationDraft {
  return {
    id: item.id,
    name: item.name,
    reportId: item.reportId,
    trigger: item.trigger,
    agentId: item.agentId,
    integrationId: item.integrationId,
    recipientIds: [...item.recipientIds],
    format: item.format,
    instructions: item.instructions,
    origin: item.origin,
  };
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

const isFeminineDay = (weekday: Weekday) => weekday >= 1 && weekday <= 5;

export function describeTrigger(trigger: Trigger): string {
  switch (trigger.kind) {
    case 'diaria':
      return `Todo dia, ${formatTime(trigger.time)}`;
    case 'semanal':
      return `${isFeminineDay(trigger.weekday) ? 'Toda' : 'Todo'} ${WEEKDAY_LABEL[trigger.weekday]}, ${formatTime(trigger.time)}`;
    case 'mensal':
      return `Todo dia ${trigger.day}, ${formatTime(trigger.time)}`;
    case 'evento':
      return EVENT_LABEL[trigger.event];
  }
}

const atTime = (day: Date, time: string) => {
  const [h, m] = time.split(':').map(Number);
  const result = new Date(day);
  result.setHours(h, m, 0, 0);
  return result;
};

export function nextRun(trigger: Trigger, now = TODAY): Date | null {
  if (trigger.kind === 'evento') return null;
  for (let offset = 0; offset <= 62; offset++) {
    const day = new Date(now);
    day.setDate(now.getDate() + offset);
    const candidate = atTime(day, trigger.time);
    if (candidate <= now) continue;
    if (trigger.kind === 'diaria') return candidate;
    if (trigger.kind === 'semanal' && day.getDay() === trigger.weekday) return candidate;
    if (trigger.kind === 'mensal' && day.getDate() === trigger.day) return candidate;
  }
  return null;
}

const shortDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

export function describeNextRun(trigger: Trigger, now = TODAY): string {
  const next = nextRun(trigger, now);
  if (!next) return 'Quando o evento acontecer';
  const time = formatTime(`${next.getHours()}:${String(next.getMinutes()).padStart(2, '0')}`);
  return `${shortDate.format(next).replace('.', '')}, ${time}`;
}

export function isValidTime(time: string): boolean {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60;
}

export type IssueLevel = 'erro' | 'aviso' | 'info';

export interface Issue {
  level: IssueLevel;
  text: string;
}

export interface AutomationContext {
  owner: User;
  people: User[];
  agents: AgentDef[];
  integrations: Integration[];
  reports: Report[];
  queries: QueryDef[];
}

const firstName = (user: User) => user.name.split(' ')[0];

export function checkAutomation(draft: AutomationDraft, ctx: AutomationContext): Issue[] {
  const issues: Issue[] = [];
  const error = (text: string) => issues.push({ level: 'erro', text });
  const warn = (text: string) => issues.push({ level: 'aviso', text });
  const info = (text: string) => issues.push({ level: 'info', text });

  if (!draft.name.trim()) error('Dê um nome à automação.');

  if (draft.trigger.kind !== 'evento' && !isValidTime(draft.trigger.time)) error('Informe um horário válido, como 07:30.');
  if (draft.trigger.kind === 'mensal' && (draft.trigger.day < 1 || draft.trigger.day > 28)) error('Use um dia entre 1 e 28, para valer em todos os meses.');

  const report = ctx.reports.find((r) => r.id === draft.reportId);
  if (!report || report.status !== 'publicado') {
    error('Escolha um relatório publicado.');
    return issues;
  }
  if (!canViewReport(ctx.owner, report)) error('Você não vê este relatório. Uma automação só envia o que quem a criou pode ver.');
  if (!report.official) warn('Este relatório não é oficial. Para números que vão circular, prefira um relatório oficial.');

  const agent = ctx.agents.find((a) => a.id === draft.agentId);
  if (!agent || agent.builtin) error('Escolha um agente de automação.');
  else {
    if (agent.status === 'pausado') error(`O "${agent.name}" está pausado${agent.pausedReason ? `: ${agent.pausedReason.charAt(0).toLowerCase()}${agent.pausedReason.slice(1)}` : '.'}`);
    if (!agent.modules.includes(report.module)) {
      error(`O "${agent.name}" não lê dados do ${MODULE_LABEL[report.module]}. Libere o módulo na configuração do agente ou escolha outro.`);
    }
  }

  const integration = ctx.integrations.find((i) => i.id === draft.integrationId);
  if (!integration) error('Escolha por onde enviar.');
  else {
    if (integration.status === 'desconectada') error(`${integration.name} não está conectado. Conecte em Integrações.`);
    if (integration.status === 'erro') error(`${integration.name} está com erro: ${integration.error ?? 'reconecte em Integrações.'}`);
    if (agent && !agent.builtin && !agent.integrationIds.includes(integration.id)) {
      error(`O "${agent.name}" não está autorizado a usar ${integration.name}. Libere na configuração do agente.`);
    }
  }

  const recipients = draft.recipientIds.map((id) => ctx.people.find((p) => p.id === id)).filter((p): p is User => !!p);
  if (recipients.length === 0) error('Escolha quem recebe.');
  for (const person of recipients) {
    if (!canViewReport(person, report)) {
      error(`${person.name} não vê "${report.title}". Enviar daria acesso por fora da permissão: tire a pessoa ou libere o relatório para o grupo dela.`);
    }
  }

  const query = ctx.queries.find((q) => q.id === report.queryId);
  const fields = (query?.fieldIds ?? []).map((id) => fieldById(id)).filter((f) => !!f);
  const personal = fields.some((f) => f.personal);
  const restricted = fields.filter((f) => f.restrictedTo);

  if (personal && agent && !agent.builtin) {
    if (!agent.personalData) {
      info(`O relatório tem contatos de clientes. O "${agent.name}" não lê dados pessoais, então eles vão mascarados.`);
    } else if (draft.format === 'resumo_planilha') {
      if (integration && !integration.personalDataAllowed) error(`${integration.name} não pode receber dados pessoais. Envie só o resumo ou use o e-mail corporativo.`);
      const exportDecision = canExportPersonalData(ctx.owner);
      if (!exportDecision.allowed) error(exportDecision.reason ?? 'Você não pode exportar dados pessoais.');
      for (const person of recipients) {
        if (!canSeePersonalData(person).allowed) error(`${firstName(person)} vê contatos mascarados: a planilha não pode ir com dados pessoais para essa pessoa.`);
      }
      warn('A planilha terá dados pessoais (LGPD). Cada envio fica registrado na automação.');
    }
  }

  if (restricted.length > 0) {
    const blind = recipients.filter((person) => restricted.some((f) => !canSeeField(person, f).allowed));
    if (blind.length > 0) {
      const labels = restricted.map((f) => f.label.toLowerCase()).join(', ');
      info(`${blind.map(firstName).join(', ')} não ${blind.length > 1 ? 'veem' : 'vê'} ${labels}. Esses campos saem do envio para ${blind.length > 1 ? 'essas pessoas' : 'essa pessoa'}.`);
    }
  }

  if (agent && !agent.builtin) {
    if (agent.approval === 'sempre') info(`Cada envio espera a aprovação de quem criou a automação. Nada sai sem revisão.`);
    if (agent.approval === 'primeira_vez' && !draft.id) info('O primeiro envio espera a sua aprovação. Depois, segue sozinho.');
  }

  return issues;
}

export const hasBlockingIssue = (issues: Issue[]) => issues.some((i) => i.level === 'erro');

export function suggestAgent(report: Report | undefined, agents: AgentDef[], integrationId?: IntegrationId): AgentDef | undefined {
  if (!report) return undefined;
  const candidates = agents.filter((a) => !a.builtin && a.status === 'ativo' && a.modules.includes(report.module));
  return candidates.find((a) => !integrationId || a.integrationIds.includes(integrationId)) ?? candidates[0];
}

export function suggestName(report: Report | undefined, trigger: Trigger): string {
  if (!report) return '';
  const when: Record<Trigger['kind'], string> = { diaria: 'diário', semanal: 'semanal', mensal: 'mensal', evento: 'automático' };
  return `${report.title} · envio ${when[trigger.kind]}`;
}

export interface RunPreview {
  summary: string;
  message: string;
  rows: number;
}

export function previewRun(item: Pick<Automation, 'reportId' | 'recipientIds' | 'format'>, report: Report, integration: Integration): RunPreview {
  const recipients = plural(item.recipientIds.length, 'pessoa', 'pessoas');
  if (report.id === 'r41200') {
    const period = periodFromText('mes passado').period;
    const closing = computeClosing(period);
    const change = percentChange(closing.totals.resultado, closing.previousTotals.resultado);
    const changeText = change === null ? '' : ` (${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1).replace('.', ',')}% sobre o mês anterior)`;
    return {
      rows: closing.count,
      summary: `Fechamento de ${describePeriod(period)} pronto para ${recipients} por ${integration.name}.`,
      message:
        `Fechamento de ${describePeriod(period)}: receitas de ${formatMoney(closing.totals.receitas)}, despesas de ${formatMoney(closing.totals.despesas)} ` +
        `e resultado de ${formatMoney(closing.totals.resultado)}${changeText}. Fonte: "${report.title}" (${report.code}).`,
    };
  }
  const rows = 6 + (report.code % 19);
  return {
    rows,
    summary: `Resumo de "${report.title}" pronto para ${recipients} por ${integration.name}.`,
    message: `"${report.title}" em ${formatDay(todayIso())}: ${plural(rows, 'linha lida', 'linhas lidas')} em modo somente leitura. ${item.format === 'resumo_planilha' ? 'Planilha anexa.' : 'Sem anexo.'}`,
  };
}

export const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

export const isGrantActive = (grant: AccessGrant, today: string) => !grant.revokedAt && grant.expiresAt >= today;
