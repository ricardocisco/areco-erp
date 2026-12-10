/*
 * Interpretação do pedido em linguagem natural.
 *
 * No produto real, esta etapa seria feita por um modelo de linguagem com o
 * catálogo de campos como contexto. No protótipo é um conjunto de regras
 * determinísticas: assim a demonstração é reproduzível e o restante do fluxo
 * (revisão, permissões, impacto) pode ser avaliado sem depender de rede.
 * A saída tem o mesmo formato que o modelo devolveria: uma especificação
 * estruturada + as suposições que o agente fez.
 */
import { fieldById } from '../../data/catalog';
import { USERS } from '../../data/seed';
import type { Capability, DeliveryFormat, DraftSpec, EntityId, IntegrationId, Report, Trigger, User, Weekday } from '../../data/types';
import { describePeriod, detectRamo, periodFromText, queryClients, type Period } from '../../lib/dataQueries';
import { plural } from '../../lib/format';
import { canQueryClients, canQueryClosing, canSeePersonalData, type Decision } from '../../lib/permissions';
import { normalize } from '../../lib/similarity';

export type DataQuery =
  | { kind: 'closing'; period: Period; prompt: string; assumptions: string[] }
  | { kind: 'clients'; ramo?: string; onlyActive: boolean; fieldIds: string[]; wantsExport: boolean; prompt: string; assumptions: string[] };

export type DataKind = DataQuery['kind'];
export type DataQueryOf<K extends DataKind> = Extract<DataQuery, { kind: K }>;

export type ParseResult =
  | { kind: 'spec'; spec: DraftSpec; assumptions: string[] }
  | { kind: 'data'; query: DataQuery }
  | { kind: 'automation'; hint: AutomationHint }
  | { kind: 'explain' }
  | { kind: 'unclear' };

const has = (text: string, pattern: RegExp) => pattern.test(text);

function detectEntity(t: string): EntityId | null {
  if (has(t, /titulo|receber|cobranc|inadimpl|vencid|boleto/)) return 'titulos';
  if (has(t, /estoque|materia(l|is)|deposito|saldo|giro|parad/)) return 'estoque';
  if (has(t, /pedido|venda|entrega|carteira|cliente|vendedor|faturament/)) return 'pedidos';
  return null;
}

const DEFAULT_FIELDS: Record<EntityId, string[]> = {
  pedidos: ['ped_numero', 'ped_cliente', 'ped_entrega', 'ped_situacao', 'ped_valor'],
  titulos: ['tit_numero', 'tit_cliente', 'tit_vencimento', 'tit_valor', 'tit_situacao'],
  estoque: ['est_material', 'est_deposito', 'est_saldo'],
  clientes: [],
  lancamentos: [],
};

const EXTRA_FIELDS: Record<EntityId, Array<[RegExp, string]>> = {
  pedidos: [
    [/vendedor/, 'ped_vendedor'],
    [/empresa|filia/, 'ped_empresa'],
    [/atras/, 'ped_atraso'],
    [/itens|quantidade/, 'ped_itens'],
    [/emiss|data do pedido/, 'ped_data'],
    [/margem|lucr/, 'ped_margem'],
    [/custo/, 'ped_custo'],
  ],
  titulos: [[/atras|vencid/, 'tit_atraso']],
  estoque: [
    [/giro/, 'est_giro'],
    [/moviment|parad/, 'est_ultima'],
    [/custo/, 'est_custo'],
  ],
  clientes: [],
  lancamentos: [],
};

const FILTER_RULES: Record<EntityId, Array<[RegExp, string]>> = {
  pedidos: [
    [/atras/, 'f_atrasados'],
    [/aberto|pendente|nao faturad/, 'f_abertos'],
    [/(este|neste|do|deste) mes/, 'f_mes'],
    [/semana|proximos (7 )?dias/, 'f_semana'],
  ],
  titulos: [
    [/vencid|atras/, 'f_vencidos'],
    [/aberto|nao pago|pendente/, 'f_tit_abertos'],
  ],
  estoque: [
    [/parad|sem moviment/, 'f_sem_mov'],
    [/com saldo|disponivel/, 'f_com_saldo'],
  ],
  clientes: [],
  lancamentos: [],
};

const GROUP_RULES: Record<EntityId, Array<[RegExp, string]>> = {
  pedidos: [
    [/por cliente/, 'ped_cliente'],
    [/por vendedor/, 'ped_vendedor'],
    [/por (empresa|filial)/, 'ped_empresa'],
    [/por (data|dia)/, 'ped_entrega'],
  ],
  titulos: [
    [/por cliente/, 'tit_cliente'],
    [/por (vencimento|data)/, 'tit_vencimento'],
  ],
  estoque: [
    [/por deposito/, 'est_deposito'],
    [/por material/, 'est_material'],
  ],
  clientes: [],
  lancamentos: [],
};

const NOUN: Record<EntityId, string> = { pedidos: 'Pedidos', titulos: 'Títulos', estoque: 'Materiais', clientes: 'Clientes', lancamentos: 'Lançamentos' };
const ADJECTIVE: Record<string, string> = {
  f_atrasados: 'atrasados',
  f_mes: 'com entrega neste mês',
  f_semana: 'com entrega nos próximos 7 dias',
  f_vencidos: 'vencidos',
  f_tit_abertos: 'em aberto',
  f_sem_mov: 'sem movimentação há 90 dias',
  f_com_saldo: 'com saldo',
};
const GROUP_WORD: Record<string, string> = {
  ped_cliente: 'por cliente',
  ped_vendedor: 'por vendedor',
  ped_empresa: 'por empresa',
  ped_entrega: 'por data de entrega',
  tit_cliente: 'por cliente',
  tit_vencimento: 'por vencimento',
  est_deposito: 'por depósito',
  est_material: 'por material',
};

export function parsePrompt(prompt: string): ParseResult {
  const t = normalize(prompt).trim();
  if (has(t, /explic|o que (e|faz|mostra)|entender|significa/)) return { kind: 'explain' };

  const hint = detectAutomation(t, prompt.trim());
  if (hint) return { kind: 'automation', hint };

  const query = detectDataQuery(t, prompt.trim());
  if (query) return { kind: 'data', query };

  const entity = detectEntity(t);
  if (!entity || t.split(/\s+/).length < 2) return { kind: 'unclear' };

  const assumptions: string[] = [];
  const fieldIds = [...DEFAULT_FIELDS[entity]];
  for (const [pattern, id] of EXTRA_FIELDS[entity]) if (has(t, pattern) && !fieldIds.includes(id)) fieldIds.push(id);

  const filterIds: string[] = [];
  for (const [pattern, id] of FILTER_RULES[entity]) if (has(t, pattern)) filterIds.push(id);

  // Suposição explícita: "atrasado" só faz sentido para o que ainda não foi faturado.
  if (filterIds.includes('f_atrasados') && !filterIds.includes('f_abertos')) {
    filterIds.push('f_abertos');
    assumptions.push('Considerei só pedidos ainda não faturados, porque um pedido faturado não está mais atrasado.');
  }

  let groupBy: string | undefined;
  for (const [pattern, id] of GROUP_RULES[entity]) if (has(t, pattern)) groupBy = id;
  if (groupBy && !fieldIds.includes(groupBy)) fieldIds.unshift(groupBy);
  if (groupBy) {
    // O campo de agrupamento vai para a primeira coluna.
    fieldIds.splice(fieldIds.indexOf(groupBy), 1);
    fieldIds.unshift(groupBy);
  }
  if (fieldIds.length === DEFAULT_FIELDS[entity].length && filterIds.length === 0) {
    assumptions.push('Você não pediu filtros, então incluí todos os registros. Dá para restringir na revisão.');
  }

  const parts = [NOUN[entity], ...filterIds.map((id) => ADJECTIVE[id]).filter(Boolean)];
  if (groupBy) parts.push(GROUP_WORD[groupBy]);
  const title = parts.join(' ');

  return { kind: 'spec', spec: { title, entity, fieldIds, filterIds, groupBy }, assumptions };
}

export const EXAMPLE_PROMPTS = [
  'Pedidos atrasados por cliente',
  'Fechamento financeiro do mês passado',
  'Exportar clientes que são postos de combustível, com situação, telefone e e-mail',
  'Pedidos com entrega neste mês por vendedor, com margem',
  'Títulos vencidos por cliente',
  'Toda segunda às 8h, me mande a carteira de pedidos por e-mail',
  'Materiais parados sem movimentação',
];

export interface DataIntent<Q extends DataQuery> {
  sourceReportId: string;
  topic: string;
  finding: string;
  deniedTitle: string;
  permission: (user: User) => Decision;
  capability: Capability;
  detect: (text: string, prompt: string) => Q | null;
  summarize: (query: Q, user: User, source: Report) => string;
}

const CLOSING_SOURCE_ASSUMPTION =
  'Usei o relatório oficial "Fechamento Mensal Gerencial" (41200), sem recalcular nada por fora: números de fechamento precisam vir de uma fonte validada.';

const CLIENT_EXTRA_FIELDS: Array<[RegExp, string]> = [
  [/contato|responsavel/, 'cli_contato'],
  [/telefone|fone|celular|whats/, 'cli_telefone'],
  [/e-?mail/, 'cli_email'],
  [/cnpj/, 'cli_cnpj'],
  [/limite|credito/, 'cli_limite'],
];

const PERSONAL_CONTACT_FIELDS = ['cli_contato', 'cli_telefone', 'cli_email'];

const isPersonalField = (id: string) => !!fieldById(id)?.personal;

function detectClosing(t: string, prompt: string): DataQueryOf<'closing'> | null {
  if (!has(t, /fechamento|\bdre\b|demonstrativo|receitas e despesas|gastos|ganhos|despesas|relatorio financeiro/)) return null;
  const { period, assumptions } = periodFromText(t);
  return { kind: 'closing', period, prompt, assumptions: [CLOSING_SOURCE_ASSUMPTION, ...assumptions] };
}

function detectClients(t: string, prompt: string): DataQueryOf<'clients'> | null {
  if (!has(t, /cliente/) || has(t, /pedido|titulo|venda|entrega/)) return null;
  const ramo = detectRamo(t);
  if (!ramo && !has(t, /base|lista|cadastro|planilha|exporta/)) return null;

  const onlyActive = has(t, /\b(somente|so|apenas) (os )?(clientes )?ativos|clientes ativos/);
  const wantsExport = has(t, /exporta|planilha|excel|csv/);
  const genericContact = has(t, /\binfos?\b|informac|dados|contatos/);

  const fieldIds = ['cli_razao', ...(ramo ? [] : ['cli_ramo']), 'cli_cidade', 'cli_situacao'];
  for (const [pattern, id] of CLIENT_EXTRA_FIELDS) {
    const asked = has(t, pattern) || (genericContact && PERSONAL_CONTACT_FIELDS.includes(id));
    if (asked && !fieldIds.includes(id)) fieldIds.push(id);
  }

  const assumptions: string[] = [];
  if (!ramo) assumptions.push('Você não citou um ramo, então trouxe todos os clientes, com o ramo em uma coluna.');
  if (!onlyActive) {
    assumptions.push(
      has(t, /situac|ativo/)
        ? 'Você pediu a situação, então incluí clientes ativos, inativos e bloqueados, com a situação em uma coluna. Para ver só os ativos, marque "Mostrar só ativos".'
        : 'Incluí clientes de todas as situações (ativos, inativos e bloqueados). Para ver só os ativos, marque "Mostrar só ativos".',
    );
  }
  const personalLabels = fieldIds.filter(isPersonalField).map((id) => fieldById(id)!.label.toLowerCase());
  if (personalLabels.length > 0) {
    const list = personalLabels.length > 1 ? `${personalLabels.slice(0, -1).join(', ')} e ${personalLabels[personalLabels.length - 1]}` : personalLabels[0];
    const verb = personalLabels.length > 1 ? 'são dados pessoais' : 'é dado pessoal';
    assumptions.push(`${list[0].toUpperCase()}${list.slice(1)} ${verb} (LGPD): aparece${personalLabels.length > 1 ? 'm' : ''} conforme o seu perfil, e exportar pede finalidade e confirmação.`);
  }
  if (wantsExport) assumptions.push('Não gerei o arquivo: mostro os dados aqui e você exporta em "Exportar", escolhendo o formato (Excel, PDF ou CSV) e as colunas.');

  return { kind: 'clients', ramo, onlyActive, fieldIds, wantsExport, prompt, assumptions };
}

export const DATA_INTENTS: { [K in DataKind]: DataIntent<DataQueryOf<K>> } = {
  closing: {
    sourceReportId: 'r41200',
    topic: 'Fechamento',
    finding: 'Encontrando o fechamento oficial',
    deniedTitle: 'Você não tem acesso ao fechamento financeiro',
    permission: canQueryClosing,
    capability: 'fechamento',
    detect: detectClosing,
    summarize: (query, _user, source) =>
      `Abri ao lado o fechamento de ${describePeriod(query.period)}, direto do relatório oficial "${source.title}" (${source.code}). ` +
      'Consultei em modo somente leitura: não recalculei números por fora nem alterei nada.',
  },
  clients: {
    sourceReportId: 'r10050',
    topic: 'Clientes',
    finding: 'Encontrando o cadastro oficial de clientes',
    deniedTitle: 'Você não tem acesso ao cadastro de clientes',
    permission: canQueryClients,
    capability: 'clientes',
    detect: detectClients,
    summarize: (query, user, source) => {
      const total = queryClients({ ramo: query.ramo, onlyActive: query.onlyActive }).length;
      const scope = query.ramo ? `do ramo ${query.ramo}` : 'de todos os ramos';
      const found =
        `Encontrei ${plural(total, 'cliente', 'clientes')} ${scope}${query.onlyActive ? ', só ativos,' : ''} no cadastro oficial ("${source.title}", ${source.code}). ` +
        'Abri o resultado ao lado, em modo somente leitura: nada foi alterado.';
      const personal = query.fieldIds.some(isPersonalField);
      if (personal && !canSeePersonalData(user).allowed) return `${found} Os contatos aparecem mascarados para o seu perfil e não podem ser exportados.`;
      return `${found} Não gerei arquivo: para baixar, use "Exportar". Você escolhe o formato (Excel, PDF ou CSV), as colunas${personal ? ', informa a finalidade' : ''} e confirma, e a exportação fica registrada.`;
    },
  },
};

const DATA_DETECTION_ORDER: DataKind[] = ['closing', 'clients'];

function detectDataQuery(t: string, prompt: string): DataQuery | null {
  for (const kind of DATA_DETECTION_ORDER) {
    const query = DATA_INTENTS[kind].detect(t, prompt);
    if (query) return query;
  }
  return null;
}

export function summarizeDataQuery<K extends DataKind>(query: DataQueryOf<K>, user: User, source: Report): string {
  const intent: DataIntent<DataQueryOf<K>> = DATA_INTENTS[query.kind];
  return intent.summarize(query, user, source);
}

export interface AutomationHint {
  prompt: string;
  reportId?: string;
  trigger: Trigger;
  integrationId: IntegrationId;
  format: DeliveryFormat;
  recipientIds: string[];
  assumptions: string[];
}

const RECURRENCE =
  /\btod[oa]s? (os |as )?(dia|dias|segunda|segundas|terca|quarta|quinta|sexta|sabado|domingo|semana|semanas|mes|meses|inicio|comeco|manha|manhas)\b|diariamente|semanalmente|mensalmente|automatiz|agend|sempre que|\bquando (houver|tiver|surgir|aparecer)/;

const WEEKDAYS: Array<[RegExp, Weekday]> = [
  [/segunda/, 1],
  [/terca/, 2],
  [/quarta/, 3],
  [/quinta/, 4],
  [/sexta/, 5],
  [/sabado/, 6],
  [/domingo/, 0],
];

const AUTOMATION_REPORTS: Array<[RegExp, string]> = [
  [/fechamento|\bdre\b|resultado do mes|demonstrativo/, 'r41200'],
  [/vencid|inadimpl|em atraso|cobranc/, 'r41077'],
  [/receber|titulo/, 'r41020'],
  [/cliente/, 'r10050'],
  [/entrega/, 'r20341'],
  [/carteira|pedido|venda/, 'r17706'],
  [/giro/, 'r52088'],
  [/parad|sem movimenta/, 'r52040'],
  [/estoque|saldo|deposito/, 'r52011'],
];

const AUTOMATION_CHANNELS: Array<[RegExp, IntegrationId]> = [
  [/teams|chat|canal/, 'int_teams'],
  [/whats/, 'int_whatsapp'],
  [/planilha|sheets|drive/, 'int_planilhas'],
  [/e-?mail|correio/, 'int_email'],
];

const pad2 = (n: number) => String(n).padStart(2, '0');

function detectTime(t: string): string | undefined {
  const match = /\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/.exec(t);
  if (!match || Number(match[1]) > 23) return undefined;
  return `${pad2(Number(match[1]))}:${match[2] ?? '00'}`;
}

function detectTrigger(t: string, reportId: string | undefined, assumptions: string[]): Trigger {
  if (has(t, /sempre que|\bquando (houver|tiver|surgir|aparecer)/)) {
    if (has(t, /parad|sem movimenta/)) return { kind: 'evento', event: 'estoque_parado' };
    if (has(t, /pedido/) && has(t, /atras/)) return { kind: 'evento', event: 'pedido_atrasado' };
    return { kind: 'evento', event: 'titulos_vencidos' };
  }
  const explicitTime = detectTime(t);
  const time = explicitTime ?? '08:00';
  if (!explicitTime) assumptions.push('Você não disse o horário, então usei 8h.');

  const monthDay = /\btodo dia (\d{1,2})(?!\s*(h|:|\d))/.exec(t);
  if (monthDay) return { kind: 'mensal', day: Math.min(28, Math.max(1, Number(monthDay[1]))), time };

  const weekday = WEEKDAYS.find(([pattern]) => has(t, pattern));
  if (weekday) return { kind: 'semanal', weekday: weekday[1], time };

  if (has(t, /\btodo (o )?(inicio|comeco) d[eo] mes|\btodo mes|mensalmente|todos os meses/)) {
    const day = reportId === 'r41200' ? 2 : 1;
    assumptions.push(day === 2 ? 'Escolhi o dia 2, para o mês anterior já estar fechado quando o agente ler.' : 'Escolhi o dia 1 de cada mês.');
    return { kind: 'mensal', day, time };
  }
  if (has(t, /\btodos? (os )?dias?\b|diariamente|toda manha|todas as manhas/)) return { kind: 'diaria', time };

  assumptions.push('Você não disse o dia, então considerei toda segunda-feira.');
  return { kind: 'semanal', weekday: 1, time };
}

function detectAutomation(t: string, prompt: string): AutomationHint | null {
  if (!has(t, RECURRENCE)) return null;
  const assumptions: string[] = [];

  const reportId = AUTOMATION_REPORTS.find(([pattern]) => has(t, pattern))?.[1];
  if (!reportId) assumptions.push('Não identifiquei qual relatório enviar: escolha na revisão.');

  const trigger = detectTrigger(t, reportId, assumptions);

  const channel = AUTOMATION_CHANNELS.find(([pattern]) => has(t, pattern))?.[1];
  if (!channel) assumptions.push('Você não disse por onde enviar, então escolhi o e-mail corporativo.');

  const format: DeliveryFormat = has(t, /planilha|anexo|excel|csv/) ? 'resumo_planilha' : 'resumo';

  const named = USERS.filter((u) => has(t, new RegExp(`\\b${normalize(u.name.split(' ')[0])}\\b`))).map((u) => u.id);
  if (named.length === 0) assumptions.push('Coloquei só você como destinatário. Inclua outras pessoas na revisão.');

  return { prompt, reportId, trigger, integrationId: channel ?? 'int_email', format, recipientIds: named, assumptions };
}
