/*
 * Catálogo de dados fictício: campos, filtros, grupos e módulos.
 * Nenhum dado aqui representa empresa ou pessoa real.
 */
import type { EntityId, FieldDef, FilterDef, GroupId, ModuleId } from './types';

export const GROUP_LABEL: Record<GroupId, string> = {
  comercial: 'Comercial',
  financeiro: 'Financeiro',
  estoque: 'Estoque',
  diretoria: 'Diretoria',
};

export const ALL_GROUPS: GroupId[] = ['comercial', 'financeiro', 'estoque', 'diretoria'];

export const MODULE_LABEL: Record<ModuleId, string> = {
  comercial: 'Comercial',
  financeiro: 'Financeiro',
  estoque: 'Estoque',
};

export const ENTITY: Record<EntityId, { label: string; module: ModuleId; table: string }> = {
  pedidos: { label: 'Pedidos de venda', module: 'comercial', table: 'Pedidos AS Pedido' },
  titulos: { label: 'Títulos a receber', module: 'financeiro', table: 'TitulosReceber AS Titulo' },
  estoque: { label: 'Saldos de estoque', module: 'estoque', table: 'SaldoEstoque AS Saldo' },
  clientes: { label: 'Cadastro de clientes', module: 'comercial', table: 'Entidade AS Cliente' },
  lancamentos: { label: 'Lançamentos financeiros', module: 'financeiro', table: 'Lancamentos AS Lancamento' },
};

export const FIELDS: FieldDef[] = [
  // Pedidos
  { id: 'ped_numero', entity: 'pedidos', label: 'Número do pedido', description: 'Identificação do pedido de venda.', type: 'text', sql: 'Pedido.nr_Pedido' },
  { id: 'ped_data', entity: 'pedidos', label: 'Data do pedido', description: 'Quando o pedido foi registrado.', type: 'date', sql: 'Pedido.dt_Pedido' },
  { id: 'ped_entrega', entity: 'pedidos', label: 'Entrega prevista', description: 'Data combinada com o cliente para a entrega.', type: 'date', sql: 'Item.dt_LimiteEntrega' },
  { id: 'ped_cliente', entity: 'pedidos', label: 'Cliente', description: 'Quem comprou.', type: 'text', sql: 'Cliente.NomeCliente' },
  { id: 'ped_vendedor', entity: 'pedidos', label: 'Vendedor', description: 'Quem vendeu.', type: 'text', sql: 'Vendedor.Nome' },
  { id: 'ped_empresa', entity: 'pedidos', label: 'Empresa', description: 'Unidade que emitiu o pedido.', type: 'text', sql: 'Empresa.NomeEmpresa' },
  { id: 'ped_situacao', entity: 'pedidos', label: 'Situação', description: 'Em aberto, parcial ou faturado.', type: 'text', sql: 'Pedido.st_Pedido' },
  { id: 'ped_valor', entity: 'pedidos', label: 'Valor total', description: 'Soma dos itens do pedido, em reais.', type: 'money', sql: 'Item.VlTotal' },
  { id: 'ped_itens', entity: 'pedidos', label: 'Quantidade de itens', description: 'Quantos itens o pedido tem.', type: 'number', sql: 'Pedido.qt_Itens' },
  { id: 'ped_atraso', entity: 'pedidos', label: 'Dias de atraso', description: 'Dias desde a entrega prevista, quando já passou.', type: 'number', sql: 'DATEDIFF(day, Item.dt_LimiteEntrega, GETDATE())' },
  { id: 'ped_margem', entity: 'pedidos', label: 'Margem', description: 'Quanto sobra do valor depois do custo.', type: 'percent', sql: 'Item.pc_Margem', restrictedTo: ['financeiro', 'diretoria'] },
  { id: 'ped_custo', entity: 'pedidos', label: 'Custo total', description: 'Custo dos itens vendidos, em reais.', type: 'money', sql: 'Item.VlCusto', restrictedTo: ['financeiro', 'diretoria'] },

  // Títulos a receber
  { id: 'tit_numero', entity: 'titulos', label: 'Número do título', description: 'Identificação da cobrança.', type: 'text', sql: 'Titulo.nr_Titulo' },
  { id: 'tit_cliente', entity: 'titulos', label: 'Cliente', description: 'Quem deve pagar.', type: 'text', sql: 'Cliente.NomeCliente' },
  { id: 'tit_vencimento', entity: 'titulos', label: 'Vencimento', description: 'Data limite de pagamento.', type: 'date', sql: 'Titulo.dt_Vencimento' },
  { id: 'tit_valor', entity: 'titulos', label: 'Valor', description: 'Valor da cobrança, em reais.', type: 'money', sql: 'Titulo.vl_Titulo' },
  { id: 'tit_atraso', entity: 'titulos', label: 'Dias em atraso', description: 'Dias desde o vencimento, quando já passou.', type: 'number', sql: 'DATEDIFF(day, Titulo.dt_Vencimento, GETDATE())' },
  { id: 'tit_situacao', entity: 'titulos', label: 'Situação', description: 'Aberto, pago ou vencido.', type: 'text', sql: 'Titulo.st_Titulo' },

  // Estoque
  { id: 'est_material', entity: 'estoque', label: 'Material', description: 'Produto ou insumo em estoque.', type: 'text', sql: 'Material.Descricao' },
  { id: 'est_deposito', entity: 'estoque', label: 'Depósito', description: 'Onde o material está guardado.', type: 'text', sql: 'Deposito.Nome' },
  { id: 'est_saldo', entity: 'estoque', label: 'Saldo', description: 'Quantidade disponível.', type: 'number', sql: 'Saldo.qt_Saldo' },
  { id: 'est_ultima', entity: 'estoque', label: 'Última movimentação', description: 'Última entrada ou saída do material.', type: 'date', sql: 'Saldo.dt_UltimaMov' },
  { id: 'est_giro', entity: 'estoque', label: 'Giro (vezes/ano)', description: 'Quantas vezes o estoque se renova no ano.', type: 'number', sql: 'Saldo.nr_Giro' },
  { id: 'est_custo', entity: 'estoque', label: 'Custo médio', description: 'Custo médio por unidade, em reais.', type: 'money', sql: 'Saldo.vl_CustoMedio', restrictedTo: ['financeiro', 'diretoria'] },

  { id: 'cli_codigo', entity: 'clientes', label: 'Código', description: 'Identificação do cliente no cadastro.', type: 'text', sql: 'Cliente.cd_Entidade' },
  { id: 'cli_razao', entity: 'clientes', label: 'Razão social', description: 'Nome jurídico do cliente.', type: 'text', sql: 'Cliente.NomeCliente' },
  { id: 'cli_cnpj', entity: 'clientes', label: 'CNPJ', description: 'Documento da empresa cliente.', type: 'text', sql: 'Cliente.nr_CNPJ' },
  { id: 'cli_ramo', entity: 'clientes', label: 'Ramo', description: 'Segmento de atuação do cliente.', type: 'text', sql: 'Ramo.Descricao' },
  { id: 'cli_cidade', entity: 'clientes', label: 'Cidade', description: 'Cidade e estado do endereço principal.', type: 'text', sql: "Cidade.Nome + '/' + Cidade.UF" },
  { id: 'cli_situacao', entity: 'clientes', label: 'Situação', description: 'Ativo, inativo ou bloqueado.', type: 'text', sql: 'Cliente.st_Situacao' },
  { id: 'cli_contato', entity: 'clientes', label: 'Contato', description: 'Pessoa de contato principal no cliente.', type: 'text', sql: 'Contato.Nome', personal: true },
  { id: 'cli_telefone', entity: 'clientes', label: 'Telefone', description: 'Telefone do contato principal.', type: 'text', sql: 'Contato.nr_Telefone', personal: true },
  { id: 'cli_email', entity: 'clientes', label: 'E-mail', description: 'E-mail do contato principal.', type: 'text', sql: 'Contato.ds_Email', personal: true },
  { id: 'cli_desde', entity: 'clientes', label: 'Cliente desde', description: 'Data do primeiro cadastro.', type: 'date', sql: 'Cliente.dt_Cadastro' },
  { id: 'cli_limite', entity: 'clientes', label: 'Limite de crédito', description: 'Valor máximo em aberto aprovado para o cliente.', type: 'money', sql: 'Cliente.vl_LimiteCredito', restrictedTo: ['financeiro', 'diretoria'] },

  { id: 'lan_data', entity: 'lancamentos', label: 'Data', description: 'Data de competência do lançamento.', type: 'date', sql: 'Lancamento.dt_Competencia' },
  { id: 'lan_tipo', entity: 'lancamentos', label: 'Tipo', description: 'Receita ou despesa.', type: 'text', sql: 'Lancamento.tp_Lancamento' },
  { id: 'lan_categoria', entity: 'lancamentos', label: 'Categoria', description: 'Conta gerencial do plano de contas.', type: 'text', sql: 'Categoria.Descricao' },
  { id: 'lan_descricao', entity: 'lancamentos', label: 'Descrição', description: 'Histórico do lançamento.', type: 'text', sql: 'Lancamento.ds_Historico' },
  { id: 'lan_centro', entity: 'lancamentos', label: 'Centro de custo', description: 'Área responsável pelo valor.', type: 'text', sql: 'Centro.Descricao' },
  { id: 'lan_valor', entity: 'lancamentos', label: 'Valor', description: 'Valor do lançamento, em reais.', type: 'money', sql: 'Lancamento.vl_Lancamento' },
];

export const FILTERS: FilterDef[] = [
  { id: 'f_abertos', entity: 'pedidos', label: 'Somente pedidos em aberto ou parciais', sql: "Pedido.st_Pedido IN ('ABERTO', 'PARCIAL')" },
  { id: 'f_atrasados', entity: 'pedidos', label: 'Entrega prevista já passou', sql: 'Item.dt_LimiteEntrega < CAST(GETDATE() AS date)' },
  { id: 'f_mes', entity: 'pedidos', label: 'Entrega prevista neste mês', sql: 'MONTH(Item.dt_LimiteEntrega) = MONTH(GETDATE()) AND YEAR(Item.dt_LimiteEntrega) = YEAR(GETDATE())' },
  { id: 'f_semana', entity: 'pedidos', label: 'Entrega prevista nos próximos 7 dias', sql: 'Item.dt_LimiteEntrega BETWEEN GETDATE() AND DATEADD(day, 7, GETDATE())' },
  { id: 'f_vencidos', entity: 'titulos', label: 'Somente títulos vencidos', sql: "Titulo.st_Titulo = 'VENCIDO'" },
  { id: 'f_tit_abertos', entity: 'titulos', label: 'Somente títulos não pagos', sql: "Titulo.st_Titulo <> 'PAGO'" },
  { id: 'f_sem_mov', entity: 'estoque', label: 'Sem movimentação há mais de 90 dias', sql: 'Saldo.dt_UltimaMov < DATEADD(day, -90, GETDATE())' },
  { id: 'f_com_saldo', entity: 'estoque', label: 'Somente materiais com saldo', sql: 'Saldo.qt_Saldo > 0' },
  { id: 'f_cli_ativos', entity: 'clientes', label: 'Somente clientes ativos', sql: "Cliente.st_Situacao = 'ATIVO'" },
  { id: 'f_lan_mes_passado', entity: 'lancamentos', label: 'Lançamentos do mês passado', sql: 'Lancamento.dt_Competencia >= DATEADD(month, DATEDIFF(month, 0, GETDATE()) - 1, 0) AND Lancamento.dt_Competencia < DATEADD(month, DATEDIFF(month, 0, GETDATE()), 0)' },
];

export const fieldById = (id: string) => FIELDS.find((f) => f.id === id);
export const filterById = (id: string) => FILTERS.find((f) => f.id === id);
