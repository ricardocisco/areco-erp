/*
 * Dados de amostra para a prévia. Gerados de forma determinística (mesma
 * semente, mesmas linhas) e filtrados de verdade pelos filtros do rascunho.
 * Todos os nomes são inventados.
 */
import clientesJson from '../data/mock/clientes.json';
import lancamentosJson from '../data/mock/lancamentos.json';
import type { DraftSpec, EntityId } from '../data/types';

/** Data de referência fixa, para a prévia ser sempre igual na demonstração. */
export const TODAY = new Date('2026-12-10T12:00:00');

const CLIENTES = [
  'Laticínios Serra do Orvalho', 'Metalúrgica Vale Cinzento', 'Distribuidora Maré Alta', 'Farmácia Ponte Clara',
  'Construtora Pedra Lisa', 'Têxtil Fio Dourado', 'Padaria Trigo Sereno', 'AgroCampo Insumos Exemplo',
  'Móveis Carvalho Inventado', 'Papelaria Folha Nova',
];
const VENDEDORES = ['Ana Ribeiro', 'Bruno Tavares', 'Camila Duarte', 'Diego Fontes'];
const EMPRESAS = ['Matriz São Paulo', 'Filial Curitiba', 'Filial Recife'];
const MATERIAIS = [
  'Parafuso sextavado M8', 'Chapa de aço 2 mm', 'Tinta epóxi cinza 18 L', 'Rolamento 6204', 'Cabo PP 3x1,5 mm',
  'Válvula esfera 1/2"', 'Correia dentada HTD', 'Luva nitrílica G', 'Arruela lisa 3/8"', 'Fita isolante 20 m',
];
const DEPOSITOS = ['Central', 'Expedição', 'Quarentena'];

/** Gerador pseudoaleatório com semente (mulberry32). */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

type Row = Record<string, string | number>;

function basePedidos(): Row[] {
  const rnd = seeded(42);
  const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];
  return Array.from({ length: 80 }, (_, i) => {
    const data = addDays(TODAY, -Math.floor(rnd() * 60) - 3);
    const entrega = addDays(data, 5 + Math.floor(rnd() * 40));
    const atraso = Math.max(0, daysBetween(entrega, TODAY));
    const r = rnd();
    const situacao = atraso > 0 ? (r < 0.65 ? 'Em aberto' : r < 0.85 ? 'Parcial' : 'Faturado') : r < 0.5 ? 'Em aberto' : r < 0.7 ? 'Parcial' : 'Faturado';
    const valor = Math.round((800 + rnd() * 94000) * 100) / 100;
    const custo = Math.round(valor * (0.55 + rnd() * 0.3) * 100) / 100;
    return {
      ped_numero: 48120 + i,
      ped_data: iso(data),
      ped_entrega: iso(entrega),
      ped_cliente: pick(CLIENTES),
      ped_vendedor: pick(VENDEDORES),
      ped_empresa: pick(EMPRESAS),
      ped_situacao: situacao,
      ped_valor: valor,
      ped_itens: 1 + Math.floor(rnd() * 24),
      ped_atraso: atraso,
      ped_custo: custo,
      ped_margem: (1 - custo / valor) * 100,
    };
  });
}

function baseTitulos(): Row[] {
  const rnd = seeded(7);
  const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];
  return Array.from({ length: 60 }, (_, i) => {
    const venc = addDays(TODAY, Math.floor(rnd() * 70) - 40);
    const atraso = Math.max(0, daysBetween(venc, TODAY));
    const pago = rnd() < 0.35;
    return {
      tit_numero: `T-${7310 + i}`,
      tit_cliente: pick(CLIENTES),
      tit_vencimento: iso(venc),
      tit_valor: Math.round((300 + rnd() * 42000) * 100) / 100,
      tit_atraso: pago ? 0 : atraso,
      tit_situacao: pago ? 'Pago' : atraso > 0 ? 'Vencido' : 'Aberto',
    };
  });
}

function baseEstoque(): Row[] {
  const rnd = seeded(99);
  return MATERIAIS.flatMap((material, m) =>
    DEPOSITOS.map((deposito, d) => {
      const saldo = rnd() < 0.15 ? 0 : Math.floor(rnd() * 900);
      return {
        est_material: material,
        est_deposito: deposito,
        est_saldo: saldo,
        est_ultima: iso(addDays(TODAY, -Math.floor(rnd() * 200) - (m + d))),
        est_giro: Math.round(rnd() * 120) / 10,
        est_custo: Math.round((2 + rnd() * 380) * 100) / 100,
      };
    }),
  );
}

function baseClientes(): Row[] {
  return clientesJson.map((c) => ({
    cli_codigo: c.codigo,
    cli_razao: c.razaoSocial,
    cli_cnpj: c.cnpj,
    cli_ramo: c.ramo,
    cli_cidade: c.cidade,
    cli_situacao: c.situacao,
    cli_contato: c.contato,
    cli_telefone: c.telefone,
    cli_email: c.email,
    cli_desde: c.clienteDesde,
    cli_limite: c.limiteCredito,
  }));
}

function baseLancamentos(): Row[] {
  return lancamentosJson.map((l) => ({
    lan_data: l.data,
    lan_tipo: l.tipo,
    lan_categoria: l.categoria,
    lan_descricao: l.descricao,
    lan_centro: l.centroCusto,
    lan_valor: l.valor,
  }));
}

const previousMonthPrefix = () => iso(new Date(TODAY.getFullYear(), TODAY.getMonth() - 1, 15)).slice(0, 7);

const BASE: Record<EntityId, () => Row[]> = {
  pedidos: basePedidos,
  titulos: baseTitulos,
  estoque: baseEstoque,
  clientes: baseClientes,
  lancamentos: baseLancamentos,
};

const PREDICATES: Record<string, (row: Row) => boolean> = {
  f_abertos: (r) => r.ped_situacao !== 'Faturado',
  f_atrasados: (r) => Number(r.ped_atraso) > 0,
  f_mes: (r) => String(r.ped_entrega).startsWith(iso(TODAY).slice(0, 7)),
  f_semana: (r) => {
    const d = daysBetween(TODAY, new Date(String(r.ped_entrega)));
    return d >= 0 && d <= 7;
  },
  f_vencidos: (r) => r.tit_situacao === 'Vencido',
  f_tit_abertos: (r) => r.tit_situacao !== 'Pago',
  f_sem_mov: (r) => daysBetween(new Date(String(r.est_ultima)), TODAY) > 90,
  f_com_saldo: (r) => Number(r.est_saldo) > 0,
  f_cli_ativos: (r) => r.cli_situacao === 'Ativo',
  f_lan_mes_passado: (r) => String(r.lan_data).startsWith(previousMonthPrefix()),
};

/** Até `limit` linhas de amostra, já filtradas e ordenadas pelo agrupamento. */
export function sampleRows(spec: DraftSpec, limit = 20): Row[] {
  let rows = BASE[spec.entity]();
  for (const id of spec.filterIds) {
    const predicate = PREDICATES[id];
    if (predicate) rows = rows.filter(predicate);
  }
  if (spec.groupBy) {
    const key = spec.groupBy;
    rows = [...rows].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
  }
  return rows.slice(0, limit);
}
