/*
 * Estado inicial fictício: pessoas, consultas, relatórios, automações e histórico.
 * Os nomes de relatórios imitam o padrão real do problema: vários quase iguais.
 */
import type { AuditEntry, QueryDef, Report, User } from './types';

export const USERS: User[] = [
  { id: 'u_marina', name: 'Marina Albuquerque', initials: 'MA', role: 'analista', roleLabel: 'Analista comercial', groups: ['comercial'] },
  { id: 'u_rafael', name: 'Rafael Moura', initials: 'RM', role: 'consultor', roleLabel: 'Consultor de implantação', groups: ['comercial', 'financeiro', 'estoque', 'diretoria'] },
  { id: 'u_joao', name: 'João Pires', initials: 'JP', role: 'vendedor', roleLabel: 'Vendedor', groups: ['comercial'] },
  { id: 'u_carla', name: 'Carla Menezes', initials: 'CM', role: 'analista', roleLabel: 'Analista comercial', groups: ['comercial'] },
  { id: 'u_paulo', name: 'Paulo Siqueira', initials: 'PS', role: 'analista', roleLabel: 'Analista financeiro', groups: ['financeiro'] },
];

/** Pessoas que aparecem no seletor de perfil da demonstração. */
export const SWITCHABLE_USERS = ['u_marina', 'u_paulo', 'u_rafael', 'u_joao'];

export const userById = (id: string) => USERS.find((u) => u.id === id);

export const SEED_QUERIES: QueryDef[] = [
  { id: 'q_carteira', code: 30093, name: 'Carteira de Pedidos (Empresa/Data Entrega)', entity: 'pedidos', fieldIds: ['ped_empresa', 'ped_cliente', 'ped_numero', 'ped_data', 'ped_entrega', 'ped_situacao', 'ped_valor'], filterIds: ['f_abertos'], groupBy: 'ped_empresa' },
  { id: 'q_entregas', code: 30112, name: 'Programação de Entregas', entity: 'pedidos', fieldIds: ['ped_numero', 'ped_cliente', 'ped_entrega', 'ped_situacao', 'ped_itens'], filterIds: ['f_abertos'], groupBy: 'ped_entrega' },
  { id: 'q_itens', code: 30140, name: 'Itens de Pedido Analítico', entity: 'pedidos', fieldIds: ['ped_numero', 'ped_cliente', 'ped_vendedor', 'ped_itens', 'ped_valor'], filterIds: [] },
  { id: 'q_abc', code: 30155, name: 'Curva ABC de Vendas', entity: 'pedidos', fieldIds: ['ped_cliente', 'ped_valor'], filterIds: [], groupBy: 'ped_empresa' },
  { id: 'q_margem', code: 30201, name: 'Margem por Pedido', entity: 'pedidos', fieldIds: ['ped_numero', 'ped_cliente', 'ped_valor', 'ped_custo', 'ped_margem'], filterIds: [] },
  { id: 'q_receber', code: 40011, name: 'Títulos a Receber', entity: 'titulos', fieldIds: ['tit_numero', 'tit_cliente', 'tit_vencimento', 'tit_valor', 'tit_situacao'], filterIds: ['f_tit_abertos'] },
  { id: 'q_tit_atraso', code: 40030, name: 'Títulos em Atraso', entity: 'titulos', fieldIds: ['tit_numero', 'tit_cliente', 'tit_vencimento', 'tit_valor', 'tit_atraso'], filterIds: ['f_vencidos'], groupBy: 'tit_cliente' },
  { id: 'q_saldo', code: 50002, name: 'Saldo por Depósito', entity: 'estoque', fieldIds: ['est_deposito', 'est_material', 'est_saldo'], filterIds: ['f_com_saldo'], groupBy: 'est_deposito' },
  { id: 'q_sem_mov', code: 50019, name: 'Materiais sem Movimentação', entity: 'estoque', fieldIds: ['est_material', 'est_deposito', 'est_saldo', 'est_ultima'], filterIds: ['f_sem_mov'] },
  { id: 'q_giro', code: 50033, name: 'Giro de Estoque', entity: 'estoque', fieldIds: ['est_material', 'est_saldo', 'est_giro'], filterIds: [] },
  { id: 'q_clientes', code: 10050, name: 'Cadastro de Clientes por Ramo', entity: 'clientes', fieldIds: ['cli_ramo', 'cli_codigo', 'cli_razao', 'cli_cidade', 'cli_situacao', 'cli_contato', 'cli_telefone', 'cli_email'], filterIds: [], groupBy: 'cli_ramo' },
  { id: 'q_fechamento', code: 41200, name: 'Fechamento Mensal Gerencial', entity: 'lancamentos', fieldIds: ['lan_categoria', 'lan_tipo', 'lan_data', 'lan_descricao', 'lan_centro', 'lan_valor'], filterIds: ['f_lan_mes_passado'], groupBy: 'lan_categoria' },
];

export { AUTOMATIONS } from './platform';

const r = (
  id: string,
  code: number,
  title: string,
  module: Report['module'],
  queryId: string,
  ownerId: string,
  official: boolean,
  visibleTo: Report['visibleTo'],
  updatedAt: string,
): Report => ({ id, code, title, module, queryId, ownerId, status: 'publicado', official, visibleTo, updatedAt });

export const SEED_REPORTS: Report[] = [
  r('r17706', 17706, 'Carteira de Pedidos por Empresa', 'comercial', 'q_carteira', 'u_rafael', true, ['comercial', 'diretoria'], '2026-11-28T10:12:00'),
  r('r20296', 20296, 'Carteira de Pedidos (cópia)', 'comercial', 'q_carteira', 'u_carla', false, ['comercial'], '2026-10-03T16:40:00'),
  r('r20410', 20410, 'Carteira de Pedidos - Data Entrega', 'comercial', 'q_carteira', 'u_marina', false, ['comercial'], '2026-09-14T09:05:00'),
  r('r20341', 20341, 'Programação de Entregas', 'comercial', 'q_entregas', 'u_rafael', true, ['comercial', 'estoque'], '2026-12-01T08:30:00'),
  r('r23790', 23790, 'Programação de Entregas - Empresa/Grupo', 'comercial', 'q_entregas', 'u_carla', false, ['comercial'], '2026-08-22T14:18:00'),
  r('r24900', 24900, 'Entregas por Data - Cliente', 'comercial', 'q_entregas', 'u_marina', false, ['comercial'], '2026-07-30T11:00:00'),
  r('r25147', 25147, 'Itens de Pedidos Analítico por Cliente', 'comercial', 'q_itens', 'u_marina', false, ['comercial'], '2026-11-11T15:22:00'),
  r('r22308', 22308, 'Curva ABC de Itens de Venda por Empresa', 'comercial', 'q_abc', 'u_rafael', true, ['comercial', 'diretoria'], '2026-10-19T09:47:00'),
  r('r30201', 30201, 'Margem por Pedido', 'comercial', 'q_margem', 'u_paulo', false, ['financeiro', 'diretoria'], '2026-11-30T17:02:00'),
  r('r41020', 41020, 'Contas a Receber por Vencimento', 'financeiro', 'q_receber', 'u_paulo', true, ['financeiro', 'comercial', 'diretoria'], '2026-12-02T10:00:00'),
  r('r41077', 41077, 'Títulos em Atraso por Cliente', 'financeiro', 'q_tit_atraso', 'u_paulo', false, ['financeiro', 'comercial'], '2026-11-21T13:35:00'),
  r('r52011', 52011, 'Saldo de Estoque por Depósito', 'estoque', 'q_saldo', 'u_rafael', true, ['estoque', 'comercial'], '2026-11-05T08:15:00'),
  r('r52040', 52040, 'Materiais sem Movimentação', 'estoque', 'q_sem_mov', 'u_rafael', false, ['estoque'], '2026-09-02T10:50:00'),
  r('r52088', 52088, 'Giro de Estoque por Material', 'estoque', 'q_giro', 'u_rafael', false, ['estoque', 'comercial', 'diretoria'], '2026-10-27T16:05:00'),
  r('r10050', 10050, 'Cadastro de Clientes por Ramo', 'comercial', 'q_clientes', 'u_rafael', true, ['comercial', 'financeiro', 'diretoria'], '2026-11-18T14:20:00'),
  r('r41200', 41200, 'Fechamento Mensal Gerencial', 'financeiro', 'q_fechamento', 'u_paulo', true, ['financeiro', 'diretoria'], '2026-12-03T09:40:00'),
];

export const SEED_AUDIT: AuditEntry[] = [
  { id: 'a1', reportId: 'r17706', at: '2026-03-02T09:00:00', actorId: 'u_rafael', action: 'criou', detail: 'Relatório criado no editor de consultas.', origin: 'manual' },
  { id: 'a2', reportId: 'r17706', at: '2026-03-02T09:10:00', actorId: 'u_rafael', action: 'marcou_oficial', detail: 'Marcado como relatório oficial do Comercial.', origin: 'manual' },
  { id: 'a3', reportId: 'r17706', at: '2026-11-28T10:12:00', actorId: 'u_rafael', action: 'editou', detail: 'Incluiu o campo "Situação".', origin: 'manual' },
  { id: 'a4', reportId: 'r20296', at: '2026-10-03T16:40:00', actorId: 'u_carla', action: 'criou', detail: 'Cópia de "Carteira de Pedidos por Empresa".', origin: 'manual' },
  { id: 'a5', reportId: 'r20410', at: '2026-09-14T09:05:00', actorId: 'u_marina', action: 'criou', detail: 'Relatório criado no editor de consultas.', origin: 'manual' },
  { id: 'a6', reportId: 'r20341', at: '2026-12-01T08:30:00', actorId: 'u_rafael', action: 'editou', detail: 'Agrupou por data de entrega.', origin: 'manual' },
  { id: 'a7', reportId: 'r24900', at: '2026-07-30T11:00:00', actorId: 'u_marina', action: 'criou', detail: 'Relatório criado no editor de consultas.', origin: 'manual' },
  { id: 'a8', reportId: 'r25147', at: '2026-11-11T15:22:00', actorId: 'u_marina', action: 'editou', detail: 'Adicionou o campo "Vendedor".', origin: 'manual' },
  { id: 'a9', reportId: 'r41020', at: '2026-12-02T10:00:00', actorId: 'u_paulo', action: 'alterou_acesso', detail: 'Liberou para o grupo Comercial.', origin: 'manual' },
  { id: 'a10', reportId: 'r10050', at: '2026-02-09T10:30:00', actorId: 'u_rafael', action: 'criou', detail: 'Relatório criado no editor de consultas.', origin: 'manual' },
  { id: 'a11', reportId: 'r10050', at: '2026-02-09T10:35:00', actorId: 'u_rafael', action: 'marcou_oficial', detail: 'Marcado como cadastro oficial de clientes.', origin: 'manual' },
  { id: 'a12', reportId: 'r10050', at: '2026-11-18T14:20:00', actorId: 'u_rafael', action: 'alterou_acesso', detail: 'Liberou para o grupo Financeiro.', origin: 'manual' },
  { id: 'a13', reportId: 'r41200', at: '2026-04-01T08:50:00', actorId: 'u_paulo', action: 'criou', detail: 'Relatório criado no editor de consultas.', origin: 'manual' },
  { id: 'a14', reportId: 'r41200', at: '2026-04-02T11:15:00', actorId: 'u_rafael', action: 'marcou_oficial', detail: 'Validado com a controladoria e marcado como fechamento oficial.', origin: 'manual' },
  { id: 'a15', reportId: 'r41200', at: '2026-12-03T09:40:00', actorId: 'u_paulo', action: 'editou', detail: 'Separou receitas e despesas por categoria gerencial.', origin: 'manual' },
];
