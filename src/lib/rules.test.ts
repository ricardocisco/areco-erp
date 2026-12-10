import { fieldById } from '../data/catalog';
import { AGENTS, INTEGRATIONS, SEED_GRANTS } from '../data/platform';
import { AUTOMATIONS, SEED_QUERIES, SEED_REPORTS, USERS, userById } from '../data/seed';
import type { AccessGrant } from '../data/types';
import { withGrants } from '../state/platform';
import { checkAutomation, describeTrigger, draftFromAutomation, hasBlockingIssue, nextRun, type AutomationDraft } from './automation';
import { parsePrompt } from '../features/agent/parse';
import { computeClosing, mask, periodFromText, toCsv } from './dataQueries';
import { buildExportFile, formatCell, pdfText, withTotals, type ExportDocument } from './exportFiles';
import { dependentsOf, describeChange, othersAffected } from './impact';
import {
  canApproveAccess,
  canCreateAutomation,
  canCreateReport,
  canEditReport,
  canEditSharedQuery,
  canExportPersonalData,
  canQueryClosing,
  canSeeField,
  canSeePersonalData,
  canViewReport,
  shareableGroups,
} from './permissions';
import { sampleRows } from './sampleRows';
import { scoreQueryAgainstDraft } from './similarity';

const marina = userById('u_marina')!;
const rafael = userById('u_rafael')!;
const joao = userById('u_joao')!;
const paulo = userById('u_paulo')!;
const report = (id: string) => SEED_REPORTS.find((r) => r.id === id)!;
const query = (id: string) => SEED_QUERIES.find((q) => q.id === id)!;

describe('permissões', () => {
  it('analista não vê margem; consultor vê', () => {
    expect(canSeeField(marina, fieldById('ped_margem')!).allowed).toBe(false);
    expect(canSeeField(rafael, fieldById('ped_margem')!).allowed).toBe(true);
  });

  it('esconde relatórios de grupos dos quais a pessoa não faz parte', () => {
    expect(canViewReport(marina, report('r30201'))).toBe(false);
    expect(canViewReport(marina, report('r17706'))).toBe(true);
  });

  it('vendedor consulta, mas não cria nem altera', () => {
    expect(canCreateReport(joao).allowed).toBe(false);
    expect(canEditReport(joao, report('r24900')).allowed).toBe(false);
  });

  it('analista só altera consulta compartilhada se for dona de tudo e não houver automação', () => {
    const deps = dependentsOf('q_carteira', SEED_REPORTS, AUTOMATIONS);
    expect(canEditSharedQuery(marina, deps).allowed).toBe(false);
    expect(canEditSharedQuery(rafael, deps).allowed).toBe(true);
  });

  it('analista só compartilha com os próprios grupos', () => {
    expect(shareableGroups(marina)).toEqual(['comercial']);
    expect(shareableGroups(rafael)).toHaveLength(4);
  });
});

describe('interpretação do pedido', () => {
  it('entende entidade, filtros, agrupamento e explicita a suposição', () => {
    const result = parsePrompt('Pedidos atrasados por cliente');
    expect(result.kind).toBe('spec');
    if (result.kind !== 'spec') return;
    expect(result.spec.entity).toBe('pedidos');
    expect(result.spec.filterIds).toEqual(expect.arrayContaining(['f_atrasados', 'f_abertos']));
    expect(result.spec.groupBy).toBe('ped_cliente');
    expect(result.spec.fieldIds[0]).toBe('ped_cliente');
    expect(result.assumptions.length).toBeGreaterThan(0);
  });

  it('pede esclarecimento quando não reconhece o assunto', () => {
    expect(parsePrompt('relatório bom').kind).toBe('unclear');
  });

  it('reconhece pedido de explicação', () => {
    expect(parsePrompt('o que é este relatório?').kind).toBe('explain');
  });
});

describe('impacto e semelhança', () => {
  it('lista quem mais depende da consulta, sem contar o próprio relatório', () => {
    const others = othersAffected('q_carteira', 'r17706', SEED_REPORTS, AUTOMATIONS);
    expect(others.reports.map((r) => r.id)).toEqual(['r20296', 'r20410']);
    expect(others.automations).toHaveLength(1);
  });

  it('descreve o que muda numa consulta', () => {
    const change = describeChange(query('q_carteira'), { fieldIds: ['ped_cliente'], filterIds: [], groupBy: 'ped_empresa' });
    expect(change.removed).toContain('ped_valor');
    expect(change.filtersRemoved).toEqual(['f_abertos']);
    expect(change.changed).toBe(true);
  });

  it('uma consulta que cobre tudo tem nota máxima', () => {
    const q = query('q_tit_atraso');
    const { score, missing } = scoreQueryAgainstDraft(q, { title: '', entity: 'titulos', fieldIds: q.fieldIds, filterIds: q.filterIds, groupBy: q.groupBy });
    expect(score).toBe(1);
    expect(missing).toEqual([]);
  });
});

describe('amostra da prévia', () => {
  it('aplica os filtros de verdade e é determinística', () => {
    const spec = { title: '', entity: 'pedidos' as const, fieldIds: ['ped_numero'], filterIds: ['f_atrasados', 'f_abertos'] };
    const rows = sampleRows(spec);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => Number(r.ped_atraso) > 0 && r.ped_situacao !== 'Faturado')).toBe(true);
    expect(sampleRows(spec)).toEqual(rows);
  });
});

describe('consultar e exportar', () => {
  it('fechamento financeiro só para Financeiro, Diretoria e consultor', () => {
    expect(canQueryClosing(paulo).allowed).toBe(true);
    expect(canQueryClosing(rafael).allowed).toBe(true);
    const marinaAccess = canQueryClosing(marina);
    expect(marinaAccess.allowed).toBe(false);
    expect(marinaAccess.reason).toContain('Paulo Siqueira');
  });

  it('vendedor não vê nem exporta dados pessoais, que aparecem mascarados', () => {
    expect(canSeePersonalData(joao).allowed).toBe(false);
    expect(canExportPersonalData(joao).allowed).toBe(false);
    expect(canExportPersonalData(marina).allowed).toBe(true);
    expect(mask('cli_email', 'fabio.souza@exemplo.com.br')).toBe('fa•••@exemplo.com.br');
    expect(mask('cli_telefone', '(49) 3322-1136')).toBe('(49) ••••-••36');
  });

  it('entende o período pedido e explica quando precisa supor', () => {
    expect(periodFromText('Fechamento financeiro do mês passado').period.start).toBe('2026-11-01');
    const unspecified = periodFromText('fechamento financeiro');
    expect(unspecified.period.label).toBe('novembro de 2026');
    expect(unspecified.assumptions.length).toBeGreaterThan(0);
    const current = periodFromText('despesas deste mês');
    expect(current.period.partial).toBe(true);
    expect(current.period.end).toBe('2026-12-10');
  });

  it('fechamento: resultado é receitas menos despesas, comparado ao mês anterior', () => {
    const closing = computeClosing(periodFromText('mês passado').period);
    expect(closing.count).toBeGreaterThan(0);
    expect(closing.totals.resultado).toBeCloseTo(closing.totals.receitas - closing.totals.despesas, 2);
    expect(closing.totals.resultado).toBeGreaterThan(0);
    expect(closing.previous.label).toBe('outubro de 2026');
  });

  it('pedido de clientes: ramo, colunas e intenção de exportar', () => {
    const result = parsePrompt('Exportar clientes que são postos de combustível, com situação, telefone e e-mail');
    expect(result.kind).toBe('data');
    if (result.kind !== 'data' || result.query.kind !== 'clients') throw new Error('esperava uma consulta de clientes');
    expect(result.query.ramo).toBe('Posto de combustível');
    expect(result.query.fieldIds).toEqual(['cli_razao', 'cli_cidade', 'cli_situacao', 'cli_telefone', 'cli_email']);
    expect(result.query.wantsExport).toBe(true);
    expect(result.query.onlyActive).toBe(false);
    expect(result.query.assumptions.length).toBeGreaterThan(0);
  });

  it('consulta de dados não captura pedidos de relatório', () => {
    expect(parsePrompt('Pedidos atrasados por cliente').kind).toBe('spec');
    const closing = parsePrompt('Fechamento financeiro do mês passado');
    expect(closing.kind).toBe('data');
    if (closing.kind === 'data') expect(closing.query.kind).toBe('closing');
  });

  it('CSV para Excel em português: BOM, aspas e vírgula decimal', () => {
    const csv = toCsv(
      [
        { id: 'nome', label: 'Nome', type: 'text' },
        { id: 'valor', label: 'Valor', type: 'money' },
        { id: 'data', label: 'Data', type: 'date' },
      ],
      [{ nome: 'Posto "Central"; Matriz', valor: 1234.5, data: '2026-11-30' }],
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Nome;Valor;Data');
    expect(csv).toContain('"Posto ""Central""; Matriz";1234,50;30/11/2026');
  });
});

describe('agentes, automações e acessos', () => {
  const grant = (userId: string, capability: AccessGrant['capability'], expiresAt: string): AccessGrant => ({
    id: `g_${userId}_${capability}`,
    userId,
    capability,
    grantedBy: 'u_paulo',
    at: '2026-12-10T10:00:00',
    expiresAt,
    reason: 'Reunião de fechamento de dezembro.',
  });

  const context = (owner = rafael) => ({
    owner,
    people: USERS.map((u) => withGrants(u, SEED_GRANTS)),
    agents: AGENTS,
    integrations: INTEGRATIONS,
    reports: SEED_REPORTS,
    queries: SEED_QUERIES,
  });

  const draftOf = (id: string, change: Partial<AutomationDraft> = {}): AutomationDraft => ({
    ...draftFromAutomation(AUTOMATIONS.find((a) => a.id === id)!),
    ...change,
  });

  it('acesso liberado vale nas regras; acesso vencido não', () => {
    const granted = withGrants(marina, [grant('u_marina', 'fechamento', '2027-01-09')]);
    expect(canQueryClosing(granted).allowed).toBe(true);
    expect(canViewReport(granted, report('r41200'))).toBe(true);
    const expired = withGrants(marina, [grant('u_marina', 'fechamento', '2026-12-01')]);
    expect(canQueryClosing(expired).allowed).toBe(false);
    expect(withGrants(userById('u_joao')!, SEED_GRANTS).grants).toEqual([]);
  });

  it('ninguém aprova o próprio acesso nem libera o que não tem', () => {
    expect(canApproveAccess(paulo, 'fechamento', marina).allowed).toBe(true);
    expect(canApproveAccess(paulo, 'dados_pessoais', joao).allowed).toBe(false);
    expect(canApproveAccess(rafael, 'dados_pessoais', joao).allowed).toBe(true);
    expect(canApproveAccess(marina, 'fechamento', joao).reason).toContain('não tem');
    expect(canApproveAccess(rafael, 'fechamento', rafael).allowed).toBe(false);
  });

  it('vendedor não cria automação', () => {
    expect(canCreateAutomation(joao).allowed).toBe(false);
    expect(canCreateAutomation(marina).allowed).toBe(true);
  });

  it('automação bloqueia agente sem o módulo e destinatário sem acesso ao relatório', () => {
    expect(hasBlockingIssue(checkAutomation(draftOf('a_resumo'), context()))).toBe(false);
    const wrongAgent = checkAutomation(draftOf('a_fechamento', { agentId: 'ag_comercial' }), context(paulo));
    expect(wrongAgent.some((i) => i.level === 'erro' && i.text.includes('não lê dados do Financeiro'))).toBe(true);
    const leak = checkAutomation(draftOf('a_fechamento', { recipientIds: ['u_paulo', 'u_joao'] }), context(paulo));
    expect(leak.some((i) => i.level === 'erro' && i.text.includes('João Pires não vê'))).toBe(true);
  });

  it('canal com erro ou desconectado impede ativar', () => {
    expect(hasBlockingIssue(checkAutomation(draftOf('a_giro'), context()))).toBe(true);
    expect(hasBlockingIssue(checkAutomation(draftOf('a_resumo', { integrationId: 'int_whatsapp' }), context()))).toBe(true);
  });

  it('descreve o agendamento e calcula a próxima execução', () => {
    expect(describeTrigger({ kind: 'semanal', weekday: 1, time: '07:00' })).toBe('Toda segunda, 7h');
    expect(describeTrigger({ kind: 'diaria', time: '06:30' })).toBe('Todo dia, 6h30');
    const next = nextRun({ kind: 'semanal', weekday: 1, time: '07:00' })!;
    expect(next.getDate()).toBe(14);
    expect(next.getHours()).toBe(7);
  });

  it('o agente entende um pedido de automação sem confundir com consulta', () => {
    const weekly = parsePrompt('Toda segunda às 8h, me mande a carteira de pedidos por e-mail');
    if (weekly.kind !== 'automation') throw new Error('esperava uma automação');
    expect(weekly.hint.reportId).toBe('r17706');
    expect(weekly.hint.trigger).toEqual({ kind: 'semanal', weekday: 1, time: '08:00' });
    expect(weekly.hint.integrationId).toBe('int_email');

    const monthly = parsePrompt('Todo começo de mês mande o fechamento para o Paulo no Teams');
    if (monthly.kind !== 'automation') throw new Error('esperava uma automação');
    expect(monthly.hint.reportId).toBe('r41200');
    expect(monthly.hint.trigger).toMatchObject({ kind: 'mensal', day: 2 });
    expect(monthly.hint.integrationId).toBe('int_teams');
    expect(monthly.hint.recipientIds).toEqual(['u_paulo']);

    expect(parsePrompt('Pedidos com entrega neste mês por vendedor, com margem').kind).toBe('spec');
    expect(parsePrompt('Fechamento financeiro do mês passado').kind).toBe('data');
  });
});

describe('exportação em Excel, PDF e CSV', () => {
  const doc: ExportDocument = {
    title: 'Carteira de teste',
    source: 'Fonte: teste',
    details: [],
    generatedBy: 'Marina Albuquerque',
    generatedAt: new Date('2026-12-10T09:45:00'),
    columns: [
      { id: 'empresa', label: 'Empresa', type: 'text' },
      { id: 'data', label: 'Data', type: 'date' },
      { id: 'valor', label: 'Valor', type: 'money' },
    ],
    rows: [
      { empresa: 'Matriz', data: '2026-11-30', valor: 0.1 },
      { empresa: 'Matriz', data: '2026-12-01', valor: 0.2 },
      { empresa: 'Filial', data: '2026-12-02', valor: 10 },
    ],
    groupBy: 'empresa',
  };

  it('formata como no Brasil, sem mudar o dia por causa do fuso', () => {
    expect(formatCell('2026-11-30', 'date')).toBe('30/11/2026');
    expect(formatCell(-10, 'percent')).toBe('-10,0%');
    expect(formatCell(null, 'money')).toBe('');
    expect(pdfText('Variação − 3%')).toBe('Variação - 3%');
  });

  it('PDF ganha subtotal por grupo e total geral; Excel só o total', () => {
    const pdf = withTotals(doc, true);
    expect(pdf.rows).toHaveLength(6);
    expect(pdf.rows[2]).toMatchObject({ empresa: 'Subtotal Matriz (2 linhas)', valor: 0.3 });
    expect(pdf.totalRows).toEqual([2, 4, 5]);
    expect(pdf.rows[5]).toMatchObject({ empresa: 'Total (3 linhas)', valor: 10.3 });
    const xlsx = withTotals(doc, false);
    expect(xlsx.rows).toHaveLength(4);
    expect(xlsx.totalRows).toEqual([3]);
  });

  it('gera arquivos válidos nos três formatos', async () => {
    const head = async (blob: Blob, n: number) => new TextDecoder('latin1').decode((await blob.arrayBuffer()).slice(0, n));
    expect(await head(await buildExportFile('pdf', doc), 5)).toBe('%PDF-');
    expect(await head(await buildExportFile('xlsx', doc), 2)).toBe('PK');
    expect(await (await buildExportFile('csv', doc)).text()).toContain('Empresa;Data;Valor');
  }, 20000);
});
