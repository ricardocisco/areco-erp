import type {
  AccessGrant,
  AccessRequest,
  AgentDef,
  Automation,
  AutomationRun,
  Capability,
  Integration,
  IntegrationId,
  PlatformEvent,
  RunStatus,
  Trigger,
} from './types';

export const CAPABILITY: Record<Capability, { label: string; short: string; description: string; byProfile: string }> = {
  fechamento: {
    short: 'Fechamento',
    label: 'Consultar o fechamento financeiro',
    description: 'Abrir o Fechamento Mensal Gerencial (41200) pelo agente.',
    byProfile: 'Financeiro, Diretoria e consultores',
  },
  clientes: {
    short: 'Clientes',
    label: 'Consultar o cadastro de clientes',
    description: 'Abrir o Cadastro de Clientes por Ramo (10050) pelo agente.',
    byProfile: 'Comercial, Financeiro, Diretoria e consultores',
  },
  campos_restritos: {
    short: 'Margem e custo',
    label: 'Ver margem, custo e limite de crédito',
    description: 'Campos financeiros restritos em relatórios, prévias e consultas.',
    byProfile: 'Financeiro, Diretoria e consultores',
  },
  dados_pessoais: {
    short: 'Contatos sem máscara',
    label: 'Ver contatos de clientes sem máscara',
    description: 'Nome, telefone e e-mail do contato principal (dado pessoal, LGPD).',
    byProfile: 'Todos, exceto vendedores',
  },
  exportar_pessoais: {
    short: 'Exportar contatos',
    label: 'Exportar dados pessoais de clientes',
    description: 'Incluir contatos em planilhas, com finalidade informada e registro.',
    byProfile: 'Todos, exceto vendedores',
  },
  criar_automacoes: {
    short: 'Criar automações',
    label: 'Criar automações com agentes',
    description: 'Agendar envios de relatórios feitos por um agente.',
    byProfile: 'Todos, exceto vendedores',
  },
};

export const GRANT_DURATIONS = [7, 30, 90];

export const INTEGRATIONS: Integration[] = [
  {
    id: 'int_email',
    name: 'E-mail corporativo',
    description: 'Envia resumos e planilhas para caixas de e-mail da empresa.',
    status: 'conectada',
    account: 'relatorios@exemplo.com.br',
    connectedBy: 'u_rafael',
    connectedAt: '2026-03-10T10:00:00',
    lastCheckAt: '2026-12-10T06:30:00',
    scopes: ['Enviar e-mails a partir de relatorios@exemplo.com.br'],
    neverDoes: 'Não lê caixas de entrada e não envia para fora do domínio @exemplo.com.br.',
    destination: 'Caixas de e-mail @exemplo.com.br',
    personalDataAllowed: true,
  },
  {
    id: 'int_teams',
    name: 'Microsoft Teams',
    description: 'Publica resumos em chats e canais internos.',
    status: 'conectada',
    account: 'Empresa Exemplo · locatário corporativo',
    connectedBy: 'u_rafael',
    connectedAt: '2026-05-04T15:20:00',
    lastCheckAt: '2026-12-10T06:30:00',
    scopes: ['Enviar mensagens em chats e canais'],
    neverDoes: 'Não lê conversas, arquivos nem a lista de contatos.',
    destination: 'Chats e canais internos',
    personalDataAllowed: false,
  },
  {
    id: 'int_whatsapp',
    name: 'WhatsApp Business',
    description: 'Envia mensagens a partir do número oficial da empresa.',
    status: 'desconectada',
    scopes: ['Enviar mensagens a partir do número oficial'],
    neverDoes: 'Não lê conversas e não usa números pessoais.',
    destination: 'Telefones cadastrados no ERP',
    personalDataAllowed: false,
  },
  {
    id: 'int_planilhas',
    name: 'Google Planilhas',
    description: 'Atualiza planilhas compartilhadas com os dados de um relatório.',
    status: 'erro',
    account: 'bi@exemplo.com.br',
    connectedBy: 'u_rafael',
    connectedAt: '2026-07-21T09:00:00',
    lastCheckAt: '2026-12-04T18:00:00',
    error: 'O acesso expirou em 04/12/2026. Reconecte para voltar a atualizar as planilhas.',
    scopes: ['Criar e atualizar planilhas na pasta "Relatórios ERP"'],
    neverDoes: 'Não lê nem altera outros arquivos do Drive.',
    destination: 'Pasta "Relatórios ERP"',
    personalDataAllowed: false,
  },
  {
    id: 'int_webhook',
    name: 'Webhook do BI',
    description: 'Avisa o sistema de BI quando uma automação termina.',
    status: 'desconectada',
    scopes: ['Enviar um aviso, sem linhas de dados, para um endereço HTTPS'],
    neverDoes: 'Não envia dados de clientes nem valores, só o aviso de que há dados novos.',
    destination: 'Endereço HTTPS configurado',
    personalDataAllowed: false,
  },
];

export const ASSISTANT_ID = 'ag_assistente';

export const AGENTS: AgentDef[] = [
  {
    id: ASSISTANT_ID,
    name: 'Assistente de relatórios',
    purpose: 'Conversa com quem está usando o ERP: encontra, explica e rascunha relatórios, e consulta dados em modo somente leitura.',
    ownerId: 'u_rafael',
    status: 'ativo',
    builtin: true,
    modules: ['comercial', 'financeiro', 'estoque'],
    personalData: false,
    integrationIds: [],
    approval: 'nunca',
    instructions: 'Age em nome de quem conversa com ele e vê só o que essa pessoa vê. Não salva, não publica, não exporta e não envia nada.',
  },
  {
    id: 'ag_comercial',
    name: 'Agente comercial',
    purpose: 'Resume carteira, entregas e vendas para o time comercial.',
    ownerId: 'u_rafael',
    status: 'ativo',
    modules: ['comercial', 'estoque'],
    personalData: false,
    integrationIds: ['int_email', 'int_teams'],
    approval: 'nunca',
    instructions: 'Escreva em até 5 linhas. Destaque pedidos atrasados e entregas do dia. Não cite valores de margem.',
  },
  {
    id: 'ag_financeiro',
    name: 'Agente financeiro',
    purpose: 'Prepara o fechamento e acompanha títulos vencidos.',
    ownerId: 'u_paulo',
    status: 'ativo',
    modules: ['financeiro'],
    personalData: false,
    integrationIds: ['int_email'],
    approval: 'sempre',
    instructions: 'Use só relatórios oficiais. Compare com o mês anterior e destaque variações acima de 10%.',
  },
  {
    id: 'ag_cobranca',
    name: 'Agente de cobrança',
    purpose: 'Lista clientes com títulos vencidos e prepara lembretes para o Financeiro revisar.',
    ownerId: 'u_paulo',
    status: 'pausado',
    pausedReason: 'Texto de cobrança em revisão pelo jurídico.',
    modules: ['financeiro', 'comercial'],
    personalData: true,
    integrationIds: ['int_email', 'int_whatsapp'],
    approval: 'sempre',
    instructions: 'Tom cordial. Nunca cite valores de outros clientes. Toda mensagem passa pela aprovação do Financeiro.',
  },
  {
    id: 'ag_estoque',
    name: 'Agente de estoque',
    purpose: 'Acompanha giro e materiais parados e mantém a planilha de compras atualizada.',
    ownerId: 'u_rafael',
    status: 'ativo',
    modules: ['estoque'],
    personalData: false,
    integrationIds: ['int_email', 'int_planilhas'],
    approval: 'primeira_vez',
    instructions: 'Ordene do menor para o maior giro. Marque materiais sem movimentação há mais de 90 dias.',
  },
];

const automation = (
  id: string,
  name: string,
  reportId: string,
  queryId: string,
  trigger: Trigger,
  schedule: string,
  agentId: string,
  integrationId: IntegrationId,
  recipientIds: string[],
  rest: Pick<Automation, 'format' | 'ownerId' | 'status' | 'createdAt'> & Partial<Pick<Automation, 'instructions'>>,
): Automation => ({
  id,
  name,
  reportId,
  queryId,
  trigger,
  schedule,
  agentId,
  integrationId,
  recipientIds,
  instructions: '',
  origin: 'manual',
  updatedAt: rest.createdAt,
  ...rest,
});

export const AUTOMATIONS: Automation[] = [
  automation('a_resumo', 'Resumo semanal da carteira para a diretoria', 'r17706', 'q_carteira', { kind: 'semanal', weekday: 1, time: '07:00' }, 'Toda segunda, 7h', 'ag_comercial', 'int_email', ['u_rafael', 'u_marina'], {
    format: 'resumo',
    ownerId: 'u_rafael',
    status: 'ativa',
    createdAt: '2026-06-02T11:00:00',
  }),
  automation('a_alerta', 'Alerta diário de entregas do dia', 'r20341', 'q_entregas', { kind: 'diaria', time: '06:30' }, 'Todo dia, 6h30', 'ag_comercial', 'int_teams', ['u_marina', 'u_carla', 'u_joao'], {
    format: 'resumo',
    ownerId: 'u_marina',
    status: 'ativa',
    createdAt: '2026-06-10T09:30:00',
  }),
  automation('a_fechamento', 'Fechamento do mês para a diretoria', 'r41200', 'q_fechamento', { kind: 'mensal', day: 2, time: '08:00' }, 'Todo dia 2, 8h', 'ag_financeiro', 'int_email', ['u_paulo', 'u_rafael'], {
    format: 'resumo_planilha',
    ownerId: 'u_paulo',
    status: 'ativa',
    createdAt: '2026-08-18T14:00:00',
    instructions: 'Comece pelo resultado e pela margem. Liste as 3 maiores despesas.',
  }),
  automation('a_atraso', 'Títulos vencidos para o Comercial', 'r41077', 'q_tit_atraso', { kind: 'evento', event: 'titulos_vencidos' }, 'Quando houver títulos vencidos', 'ag_financeiro', 'int_email', ['u_paulo', 'u_marina'], {
    format: 'resumo',
    ownerId: 'u_paulo',
    status: 'ativa',
    createdAt: '2026-09-01T10:00:00',
  }),
  automation('a_giro', 'Giro de estoque na planilha de compras', 'r52088', 'q_giro', { kind: 'semanal', weekday: 5, time: '18:00' }, 'Toda sexta, 18h', 'ag_estoque', 'int_planilhas', ['u_rafael', 'u_marina'], {
    format: 'resumo_planilha',
    ownerId: 'u_rafael',
    status: 'erro',
    createdAt: '2026-07-21T09:30:00',
  }),
  automation('a_cobranca', 'Lembrete de títulos vencidos há 15 dias', 'r41077', 'q_tit_atraso', { kind: 'semanal', weekday: 3, time: '10:00' }, 'Toda quarta, 10h', 'ag_cobranca', 'int_whatsapp', ['u_paulo'], {
    format: 'resumo',
    ownerId: 'u_paulo',
    status: 'pausada',
    createdAt: '2026-11-20T16:00:00',
  }),
];

const ROWS_READ: Record<string, number> = { a_resumo: 18, a_alerta: 7, a_fechamento: 14, a_atraso: 9, a_giro: 24 };

const RUN_TEXT: Record<string, { summary: string; detail: string }> = {
  a_resumo: { summary: 'Resumo enviado para 2 pessoas por e-mail.', detail: 'Leu "Carteira de Pedidos por Empresa" (17706) em modo somente leitura e resumiu em 5 linhas.' },
  a_alerta: { summary: 'Alerta publicado no chat do Comercial.', detail: 'Leu "Programação de Entregas" (20341) em modo somente leitura: entregas previstas para o dia.' },
  a_fechamento: { summary: 'Fechamento enviado depois da aprovação de Paulo.', detail: 'Leu "Fechamento Mensal Gerencial" (41200). Paulo revisou o texto antes do envio.' },
  a_atraso: { summary: 'Aviso enviado para 2 pessoas por e-mail.', detail: 'Novos títulos vencidos em "Títulos em Atraso por Cliente" (41077).' },
  a_giro: { summary: 'Planilha de compras atualizada.', detail: 'Leu "Giro de Estoque por Material" (52088) e atualizou a aba "Giro".' },
};

const EVENT_DAYS = ['2026-11-24', '2026-11-27', '2026-12-01', '2026-12-04', '2026-12-09'];
const RUNS_FROM = new Date('2026-11-20T00:00:00');
const RUNS_UNTIL = new Date('2026-12-10T12:00:00');
const GIRO_FAILED_FROM = '2026-12-04';

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function runsDue(item: Automation): string[] {
  const { trigger } = item;
  if (trigger.kind === 'evento') return EVENT_DAYS.map((day) => `${day}T09:15:00`);
  const due: string[] = [];
  for (let d = new Date(RUNS_FROM); d <= RUNS_UNTIL; d.setDate(d.getDate() + 1)) {
    const matches =
      trigger.kind === 'diaria' ||
      (trigger.kind === 'semanal' && d.getDay() === trigger.weekday) ||
      (trigger.kind === 'mensal' && d.getDate() === trigger.day);
    const at = `${isoDay(d)}T${trigger.time}:00`;
    if (matches && new Date(at) <= RUNS_UNTIL) due.push(at);
  }
  return due;
}

function seedRuns(): AutomationRun[] {
  const runs: AutomationRun[] = [];
  for (const item of AUTOMATIONS) {
    const text = RUN_TEXT[item.id];
    if (!text) continue;
    for (const at of runsDue(item)) {
      const failed = item.id === 'a_giro' && at >= GIRO_FAILED_FROM;
      const status: RunStatus = failed ? 'falha' : 'sucesso';
      runs.push({
        id: `run_${item.id}_${at.slice(0, 10)}`,
        automationId: item.id,
        at,
        status,
        manual: false,
        summary: failed ? 'Não atualizou a planilha: o acesso ao Google Planilhas expirou.' : text.summary,
        detail: failed ? 'Os dados foram lidos, mas o envio foi recusado. Nada foi publicado pela metade.' : text.detail,
        rows: ROWS_READ[item.id] ?? 0,
        decidedBy: item.id === 'a_fechamento' ? 'u_paulo' : undefined,
      });
    }
  }
  return runs.sort((a, b) => b.at.localeCompare(a.at));
}

export const SEED_RUNS: AutomationRun[] = seedRuns();

export const SEED_GRANTS: AccessGrant[] = [
  {
    id: 'g_carla_campos',
    userId: 'u_carla',
    capability: 'campos_restritos',
    grantedBy: 'u_rafael',
    at: '2026-11-25T10:00:00',
    expiresAt: '2026-12-31',
    reason: 'Revisão da tabela de preços do 1º trimestre.',
  },
  {
    id: 'g_joao_pessoais',
    userId: 'u_joao',
    capability: 'dados_pessoais',
    grantedBy: 'u_rafael',
    at: '2026-10-01T09:00:00',
    expiresAt: '2026-10-31',
    reason: 'Campanha de reativação de clientes inativos.',
  },
];

export const SEED_REQUESTS: AccessRequest[] = [
  {
    id: 'req_joao',
    userId: 'u_joao',
    capability: 'dados_pessoais',
    reason: 'Ligar para os postos da minha carteira que estão inativos.',
    at: '2026-12-09T16:20:00',
    status: 'pendente',
  },
  {
    id: 'req_carla',
    userId: 'u_carla',
    capability: 'fechamento',
    reason: 'Comparar o faturamento do Comercial com o resultado do mês na reunião de segunda.',
    at: '2026-12-08T11:05:00',
    status: 'pendente',
  },
  {
    id: 'req_marina_old',
    userId: 'u_marina',
    capability: 'campos_restritos',
    reason: 'Ver a margem por pedido da carteira.',
    at: '2026-11-13T15:00:00',
    status: 'recusado',
    decidedBy: 'u_paulo',
    decidedAt: '2026-11-14T09:30:00',
    note: 'A margem por pedido fica com o Financeiro. Posso mandar o resumo mensal por e-mail.',
  },
];

export const SEED_EVENTS: PlatformEvent[] = [
  { id: 'e1', at: '2026-03-10T10:00:00', actorId: 'u_rafael', area: 'integracoes', text: 'Conectou o E-mail corporativo (relatorios@exemplo.com.br).', subjectId: 'int_email' },
  { id: 'e2', at: '2026-05-04T15:20:00', actorId: 'u_rafael', area: 'integracoes', text: 'Conectou o Microsoft Teams.', subjectId: 'int_teams' },
  { id: 'e3', at: '2026-06-02T11:00:00', actorId: 'u_rafael', area: 'agentes', text: 'Criou o "Agente comercial", com acesso a Comercial e Estoque.', subjectId: 'ag_comercial' },
  { id: 'e4', at: '2026-08-18T14:00:00', actorId: 'u_paulo', area: 'agentes', text: 'Criou o "Agente financeiro", com aprovação em todo envio.', subjectId: 'ag_financeiro' },
  { id: 'e5', at: '2026-10-01T09:00:00', actorId: 'u_rafael', area: 'permissoes', text: 'Liberou "Ver contatos de clientes sem máscara" para João Pires até 31/10/2026.', subjectId: 'u_joao' },
  { id: 'e6', at: '2026-11-14T09:30:00', actorId: 'u_paulo', area: 'permissoes', text: 'Recusou o pedido de Marina Albuquerque: "Ver margem, custo e limite de crédito".', subjectId: 'u_marina' },
  { id: 'e7', at: '2026-11-25T10:00:00', actorId: 'u_rafael', area: 'permissoes', text: 'Liberou "Ver margem, custo e limite de crédito" para Carla Menezes até 31/12/2026.', subjectId: 'u_carla' },
  { id: 'e8', at: '2026-11-28T17:40:00', actorId: 'u_paulo', area: 'agentes', text: 'Pausou o "Agente de cobrança": texto de cobrança em revisão pelo jurídico.', subjectId: 'ag_cobranca' },
];
