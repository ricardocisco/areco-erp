export type GroupId = 'comercial' | 'financeiro' | 'estoque' | 'diretoria';
export type Role = 'analista' | 'consultor' | 'vendedor';
export type ModuleId = 'comercial' | 'financeiro' | 'estoque';
export type EntityId = 'pedidos' | 'titulos' | 'estoque' | 'clientes' | 'lancamentos';
export type FieldType = 'text' | 'date' | 'money' | 'number' | 'percent';

export interface User {
  id: string;
  name: string;
  initials: string;
  role: Role;
  roleLabel: string;
  groups: GroupId[];
  grants?: Capability[];
}

/** Um dado de negócio que pode entrar em um relatório. */
export interface FieldDef {
  id: string;
  entity: EntityId;
  label: string;
  /** Explicação em linguagem de negócio, mostrada no lugar do nome técnico. */
  description: string;
  type: FieldType;
  /** Expressão técnica, visível só no modo "Ver como consulta". */
  sql: string;
  /** Quando preenchido, só esses grupos (e consultores) veem o campo. */
  restrictedTo?: GroupId[];
  personal?: boolean;
}

export interface FilterDef {
  id: string;
  entity: EntityId;
  label: string;
  sql: string;
}

/** Consulta: pode ser compartilhada por vários relatórios e automações. */
export interface QueryDef {
  id: string;
  code: number;
  name: string;
  entity: EntityId;
  fieldIds: string[];
  filterIds: string[];
  groupBy?: string;
}

export type Capability = 'fechamento' | 'clientes' | 'dados_pessoais' | 'exportar_pessoais' | 'campos_restritos' | 'criar_automacoes';

export interface AccessGrant {
  id: string;
  userId: string;
  capability: Capability;
  grantedBy: string;
  at: string;
  expiresAt: string;
  reason: string;
  revokedAt?: string;
  revokedBy?: string;
}

export type RequestStatus = 'pendente' | 'aprovado' | 'recusado';

export interface AccessRequest {
  id: string;
  userId: string;
  capability: Capability;
  reason: string;
  at: string;
  status: RequestStatus;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export type IntegrationId = 'int_email' | 'int_teams' | 'int_whatsapp' | 'int_planilhas' | 'int_webhook';
export type IntegrationStatus = 'conectada' | 'desconectada' | 'erro';

export interface Integration {
  id: IntegrationId;
  name: string;
  description: string;
  status: IntegrationStatus;
  account?: string;
  connectedBy?: string;
  connectedAt?: string;
  lastCheckAt?: string;
  error?: string;
  scopes: string[];
  neverDoes: string;
  destination: string;
  personalDataAllowed: boolean;
}

export type ApprovalMode = 'sempre' | 'primeira_vez' | 'nunca';

export interface AgentDef {
  id: string;
  name: string;
  purpose: string;
  ownerId: string;
  status: 'ativo' | 'pausado';
  builtin?: boolean;
  modules: ModuleId[];
  personalData: boolean;
  integrationIds: IntegrationId[];
  approval: ApprovalMode;
  instructions: string;
  pausedReason?: string;
}

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type AutomationEvent = 'titulos_vencidos' | 'estoque_parado' | 'pedido_atrasado';

export type Trigger =
  | { kind: 'diaria'; time: string }
  | { kind: 'semanal'; weekday: Weekday; time: string }
  | { kind: 'mensal'; day: number; time: string }
  | { kind: 'evento'; event: AutomationEvent };

export type DeliveryFormat = 'resumo' | 'resumo_planilha';
export type AutomationStatus = 'ativa' | 'pausada' | 'erro';

export interface Automation {
  id: string;
  name: string;
  queryId: string;
  reportId: string;
  schedule: string;
  trigger: Trigger;
  agentId: string;
  integrationId: IntegrationId;
  recipientIds: string[];
  format: DeliveryFormat;
  instructions: string;
  ownerId: string;
  status: AutomationStatus;
  origin: 'manual' | 'agente';
  createdAt: string;
  updatedAt: string;
}

export type RunStatus = 'sucesso' | 'falha' | 'aguardando' | 'descartada';

export interface AutomationRun {
  id: string;
  automationId: string;
  at: string;
  status: RunStatus;
  manual: boolean;
  summary: string;
  detail: string;
  rows: number;
  decidedBy?: string;
}

export type PlatformArea = 'permissoes' | 'agentes' | 'automacoes' | 'integracoes';

export interface PlatformEvent {
  id: string;
  at: string;
  actorId: string;
  area: PlatformArea;
  text: string;
  subjectId?: string;
}

export type ReportStatus = 'publicado' | 'rascunho' | 'arquivado';

export interface Report {
  id: string;
  code: number;
  title: string;
  module: ModuleId;
  queryId: string;
  ownerId: string;
  status: ReportStatus;
  official: boolean;
  visibleTo: GroupId[];
  updatedAt: string;
}

export type AuditAction =
  | 'criou'
  | 'editou'
  | 'publicou'
  | 'alterou_consulta'
  | 'arquivou'
  | 'restaurou'
  | 'marcou_oficial'
  | 'desmarcou_oficial'
  | 'alterou_acesso'
  | 'desfez';

export interface AuditEntry {
  id: string;
  reportId: string;
  at: string;
  actorId: string;
  action: AuditAction;
  detail: string;
  /** Se a mudança partiu de um rascunho do agente ou foi feita à mão. */
  origin: 'manual' | 'agente';
  /** Estado anterior, para permitir restaurar esta versão. */
  before?: { report: Report; query: QueryDef };
}

/** Especificação de um relatório em construção (rascunho). */
export interface DraftSpec {
  title: string;
  entity: EntityId;
  fieldIds: string[];
  filterIds: string[];
  groupBy?: string;
}

export type ClientStatus = 'Ativo' | 'Inativo' | 'Bloqueado';

export interface Cliente {
  codigo: string;
  razaoSocial: string;
  cnpj: string;
  ramo: string;
  cidade: string;
  situacao: ClientStatus;
  contato: string;
  telefone: string;
  email: string;
  clienteDesde: string;
  limiteCredito: number;
}

export interface Lancamento {
  id: string;
  data: string;
  tipo: 'Receita' | 'Despesa';
  categoria: string;
  descricao: string;
  valor: number;
  centroCusto: string;
}
