/*
 * Regras de permissão em um só lugar. A interface e o agente consultam estas
 * funções; nenhum componente decide permissão por conta própria.
 * Cada regra devolve também o motivo, para a tela explicar o bloqueio.
 */
import { ALL_GROUPS, GROUP_LABEL } from '../data/catalog';
import type { AgentDef, Automation, Capability, FieldDef, GroupId, ModuleId, QueryDef, Report, User } from '../data/types';

export interface Decision {
  allowed: boolean;
  reason?: string;
}

const allow: Decision = { allowed: true };
const deny = (reason: string): Decision => ({ allowed: false, reason });
const shares = (a: GroupId[], b: GroupId[]) => a.some((g) => b.includes(g));
const groupList = (groups: GroupId[]) => groups.map((g) => GROUP_LABEL[g]).join(' e ');

const REPORT_CAPABILITY: Partial<Record<string, Capability>> = { r41200: 'fechamento', r10050: 'clientes' };

export function canViewReport(user: User, report: Report): boolean {
  if (report.status === 'rascunho') return report.ownerId === user.id || user.role === 'consultor';
  const grantedBySource = REPORT_CAPABILITY[report.id];
  if (grantedBySource && user.grants?.includes(grantedBySource)) return true;
  return user.role === 'consultor' || report.ownerId === user.id || shares(user.groups, report.visibleTo);
}

export function canSeeField(user: User, field: FieldDef): Decision {
  if (!field.restrictedTo || user.role === 'consultor' || shares(user.groups, field.restrictedTo)) return allow;
  if (user.grants?.includes('campos_restritos')) return allow;
  return deny(`Restrito a ${groupList(field.restrictedTo)}. Peça acesso a um consultor.`);
}

export function canCreateReport(user: User): Decision {
  if (user.role === 'vendedor') return deny('Seu perfil pode consultar relatórios, mas não criar. Peça a um analista do seu time.');
  return allow;
}

export function canEditReport(user: User, report: Report): Decision {
  if (user.role === 'consultor' || report.ownerId === user.id) return allow;
  if (user.role === 'vendedor') return deny('Seu perfil pode consultar relatórios, mas não alterar.');
  return deny('Só o dono do relatório ou um consultor pode alterá-lo. Você pode salvar uma cópia sua.');
}

/**
 * Alterar uma consulta compartilhada muda todos os relatórios e automações que a usam.
 * Só consultor, ou quem é dono de todos os relatórios afetados e não tem automação no meio.
 */
export function canEditSharedQuery(user: User, dependents: { reports: Report[]; automations: unknown[] }): Decision {
  if (user.role === 'consultor') return allow;
  const ownsAll = dependents.reports.every((r) => r.ownerId === user.id);
  if (ownsAll && dependents.automations.length === 0) return allow;
  return deny('Esta consulta também alimenta relatórios de outras pessoas ou automações. Só um consultor pode alterá-la.');
}

export function canMarkOfficial(user: User): Decision {
  return user.role === 'consultor' ? allow : deny('Só consultores marcam relatórios como oficiais.');
}

export function canArchive(user: User, report: Report): Decision {
  if (report.official && user.role !== 'consultor') return deny('Relatórios oficiais só podem ser arquivados por um consultor.');
  return canEditReport(user, report);
}

/** Grupos com os quais a pessoa pode compartilhar: só os dela (consultor: todos). */
export function shareableGroups(user: User): GroupId[] {
  return user.role === 'consultor' ? ALL_GROUPS : user.groups;
}

export function queryHasRestrictedFields(query: QueryDef, fields: FieldDef[]): boolean {
  return query.fieldIds.some((id) => fields.find((f) => f.id === id)?.restrictedTo);
}

const isConsultant = (user: User) => user.role === 'consultor';
const isFinanceSteward = (user: User) => user.role === 'analista' && user.groups.includes('financeiro');

const PROFILE_RULES: Record<Capability, (user: User) => boolean> = {
  fechamento: (user) => isConsultant(user) || shares(user.groups, ['financeiro', 'diretoria']),
  clientes: (user) => isConsultant(user) || shares(user.groups, ['comercial', 'financeiro', 'diretoria']),
  campos_restritos: (user) => isConsultant(user) || shares(user.groups, ['financeiro', 'diretoria']),
  dados_pessoais: (user) => user.role !== 'vendedor',
  exportar_pessoais: (user) => user.role !== 'vendedor',
  criar_automacoes: (user) => user.role !== 'vendedor',
};

export const CAPABILITY_ORDER: Capability[] = ['fechamento', 'clientes', 'campos_restritos', 'dados_pessoais', 'exportar_pessoais', 'criar_automacoes'];

export const CAPABILITY_REQUIRES: Partial<Record<Capability, Capability>> = { exportar_pessoais: 'dados_pessoais' };

const FINANCE_CAPABILITIES: Capability[] = ['fechamento', 'campos_restritos'];

export const hasByProfile = (user: User, capability: Capability) => PROFILE_RULES[capability](user);
export const hasAccess = (user: User, capability: Capability) => hasByProfile(user, capability) || !!user.grants?.includes(capability);

export function canQueryClosing(user: User): Decision {
  if (hasAccess(user, 'fechamento')) return allow;
  return deny('O fechamento financeiro é restrito ao Financeiro e à Diretoria. Peça a Paulo Siqueira (analista financeiro) ou a um consultor.');
}

export function canQueryClients(user: User): Decision {
  if (hasAccess(user, 'clientes')) return allow;
  return deny('O cadastro de clientes é restrito ao Comercial, ao Financeiro e à Diretoria. Peça acesso a um consultor.');
}

export function canSeePersonalData(user: User): Decision {
  if (hasAccess(user, 'dados_pessoais')) return allow;
  return deny('Seu perfil vê os contatos de clientes mascarados. Se precisar deles, peça a um analista.');
}

export function canExportPersonalData(user: User): Decision {
  if (hasAccess(user, 'exportar_pessoais') && hasAccess(user, 'dados_pessoais')) return allow;
  return deny('Seu perfil não pode exportar dados pessoais de clientes. Peça a um analista.');
}

export function canCreateAutomation(user: User): Decision {
  if (hasAccess(user, 'criar_automacoes')) return allow;
  return deny('Seu perfil não cria automações. Peça a um analista do seu time ou peça acesso em Permissões.');
}

export function canEditAutomation(user: User, automation: Automation): Decision {
  if (isConsultant(user) || automation.ownerId === user.id) return allow;
  return deny('Só quem criou a automação ou um consultor pode alterá-la.');
}

export function canManagePlatform(user: User): Decision {
  if (isConsultant(user)) return allow;
  return deny('Só consultores conectam integrações e liberam acessos de outras pessoas.');
}

export function canManageAgent(user: User, agent: AgentDef): Decision {
  if (agent.builtin) return deny('O assistente age em nome de quem conversa com ele e herda as permissões da pessoa. Não há o que liberar nele.');
  if (isConsultant(user) || agent.ownerId === user.id) return allow;
  return deny('Só o responsável pelo agente ou um consultor pode alterá-lo.');
}

export function modulesOf(user: User): ModuleId[] {
  if (isConsultant(user) || user.groups.includes('diretoria')) return ['comercial', 'financeiro', 'estoque'];
  return user.groups.filter((g): g is ModuleId => g === 'comercial' || g === 'financeiro' || g === 'estoque');
}

export function canGiveAgentModule(user: User, module: ModuleId): Decision {
  if (modulesOf(user).includes(module)) return allow;
  return deny('Você não pode dar a um agente acesso a dados que você não vê.');
}

export function canReviewRequests(user: User): boolean {
  return isConsultant(user) || isFinanceSteward(user);
}

export function canApproveAccess(approver: User, capability: Capability, target: User): Decision {
  if (approver.id === target.id) return deny('Ninguém aprova o próprio acesso.');
  if (!hasAccess(approver, capability)) return deny('Você não pode liberar um acesso que não tem.');
  if (isConsultant(approver)) return allow;
  if (FINANCE_CAPABILITIES.includes(capability) && isFinanceSteward(approver)) return allow;
  return deny(FINANCE_CAPABILITIES.includes(capability) ? 'Só o Financeiro ou um consultor libera este acesso.' : 'Só um consultor libera este acesso.');
}
