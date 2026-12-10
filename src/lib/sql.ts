/*
 * Gera o SQL equivalente a um rascunho, só para leitura no modo avançado.
 * O agente nunca executa SQL livre: a prévia usa dados de amostra.
 */
import { ENTITY, fieldById, filterById } from '../data/catalog';
import type { DraftSpec } from '../data/types';

const JOINS: Record<DraftSpec['entity'], string[]> = {
  pedidos: [
    'INNER JOIN Itens AS Item WITH(NOLOCK) ON (Item.Id_Pedido = Pedido.Id)',
    'INNER JOIN Entidade AS Cliente WITH(NOLOCK) ON (Cliente.Id = Pedido.Id_Cliente)',
    'LEFT JOIN Entidade AS Vendedor WITH(NOLOCK) ON (Vendedor.Id = Pedido.Id_Vendedor)',
    'INNER JOIN Empresa WITH(NOLOCK) ON (Empresa.Id = Pedido.Id_Empresa)',
  ],
  titulos: ['INNER JOIN Entidade AS Cliente WITH(NOLOCK) ON (Cliente.Id = Titulo.Id_Cliente)'],
  estoque: [
    'INNER JOIN Materiais AS Material WITH(NOLOCK) ON (Material.Id = Saldo.Id_Material)',
    'INNER JOIN Depositos AS Deposito WITH(NOLOCK) ON (Deposito.Id = Saldo.Id_Deposito)',
  ],
  clientes: [
    'INNER JOIN Ramos AS Ramo WITH(NOLOCK) ON (Ramo.Id = Cliente.Id_Ramo)',
    'INNER JOIN Cidades AS Cidade WITH(NOLOCK) ON (Cidade.Id = Cliente.Id_Cidade)',
    'LEFT JOIN Contatos AS Contato WITH(NOLOCK) ON (Contato.Id_Entidade = Cliente.Id AND Contato.fl_Principal = 1)',
  ],
  lancamentos: [
    'INNER JOIN PlanoContas AS Categoria WITH(NOLOCK) ON (Categoria.Id = Lancamento.Id_Categoria)',
    'INNER JOIN CentrosCusto AS Centro WITH(NOLOCK) ON (Centro.Id = Lancamento.Id_CentroCusto)',
  ],
};

export function toSql(spec: DraftSpec, visibleFieldIds: string[] = spec.fieldIds): string {
  const columns = visibleFieldIds
    .map((id) => fieldById(id))
    .filter(Boolean)
    .map((f) => `  ${f!.sql} AS [${f!.label}]`);
  const where = spec.filterIds.map((id) => filterById(id)?.sql).filter(Boolean);
  const order = spec.groupBy ? fieldById(spec.groupBy)?.sql : undefined;

  return [
    'SELECT TOP 20',
    columns.join(',\n') || '  *',
    `FROM ${ENTITY[spec.entity].table} WITH(NOLOCK)`,
    ...JOINS[spec.entity],
    where.length ? `WHERE ${where.join('\n  AND ')}` : '',
    order ? `ORDER BY ${order}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
