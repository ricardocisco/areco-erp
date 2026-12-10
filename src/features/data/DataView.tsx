import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, BadgeCheck, CalendarX, Download, Eye, Lock, Minus, Sparkles, Users } from 'lucide-react';
import { Badge, Button, Callout, Card, CardHeader, Checkbox, EmptyState, Skeleton, type BadgeTone } from '../../design-system';
import { fieldById, GROUP_LABEL } from '../../data/catalog';
import type { ClientStatus, FieldDef } from '../../data/types';
import { cn } from '../../lib/cn';
import { RequestAccessButton } from '../permissions/RequestAccessDialog';
import {
  clientValue,
  computeClosing,
  describePeriod,
  formatDay,
  mask,
  percentChange,
  queryClients,
  slug,
  todayIso,
  type CategoryLine,
  type CsvRow,
  type Period,
} from '../../lib/dataQueries';
import { formatMoney, formatValue, plural } from '../../lib/format';
import { canExportPersonalData, canSeeField, canSeePersonalData, canViewReport } from '../../lib/permissions';
import { useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { DATA_INTENTS, type DataKind, type DataQuery, type DataQueryOf } from '../agent/parse';
import { PermissionLock } from '../shared/domain';
import { ExportDialog, type ExportColumn } from './ExportDialog';
import { ExportLog } from './ExportLog';

const LOADING_MS = 500;

interface KindView<Q extends DataQuery> {
  title: (query: Q) => string;
  understood: (query: Q) => Array<[string, string]>;
  Body: ComponentType<{ query: Q }>;
}

const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatPercent = (n: number) => `${decimal.format(n)}%`;
const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${decimal.format(Math.abs(n))}${unit}`;

export function DataView({ query }: { query: DataQuery }) {
  const { user } = useStore();
  const { go } = useNav();
  const access = DATA_INTENTS[query.kind].permission(user);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), LOADING_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!access.allowed) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10">
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="Você não tem acesso a estes dados"
          description={access.reason}
          action={
            <div className="flex items-center gap-2">
              <RequestAccessButton capability={DATA_INTENTS[query.kind].capability} size="md" />
              <Button variant="ghost" onClick={() => go({ name: 'catalog' })}>
                Voltar ao catálogo
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-6 py-5">
      <KindSection query={query} loading={loading} />
      <ExportLog />
    </div>
  );
}

function KindSection({ query, loading }: { query: DataQuery; loading: boolean }) {
  switch (query.kind) {
    case 'closing':
      return <KindLayout view={VIEWS.closing} query={query} loading={loading} />;
    case 'clients':
      return <KindLayout view={VIEWS.clients} query={query} loading={loading} />;
  }
}

function KindLayout<Q extends DataQuery>({ view, query, loading }: { view: KindView<Q>; query: Q; loading: boolean }) {
  const { Body } = view;
  return (
    <>
      <DataHeader kind={query.kind} title={view.title(query)} />
      <Interpretation query={query} items={view.understood(query)} />
      {loading ? <LoadingBlock /> : <Body query={query} />}
    </>
  );
}

function DataHeader({ kind, title }: { kind: DataKind; title: string }) {
  const { user, reportById } = useStore();
  const { go } = useNav();
  const source = reportById(DATA_INTENTS[kind].sourceReportId);

  return (
    <header>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold text-text">{title}</h1>
        <Badge tone="primary" icon={<Eye className="h-3 w-3" />}>
          Somente leitura
        </Badge>
      </div>
      {source && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-text-muted">
          <span>
            Fonte: <span className="font-medium text-text">{source.title}</span>
          </span>
          <span>Código {source.code}</span>
          {source.official && (
            <Badge tone="success" icon={<BadgeCheck className="h-3 w-3" />}>
              Oficial
            </Badge>
          )}
          {canViewReport(user, source) && (
            <button className="text-primary hover:underline" onClick={() => go({ name: 'report', id: source.id })}>
              Abrir relatório de origem
            </button>
          )}
        </div>
      )}
    </header>
  );
}

function Interpretation({ query, items }: { query: DataQuery; items: Array<[string, string]> }) {
  return (
    <section aria-label="Como o agente entendeu o pedido" className="rounded-lg border border-ai-border bg-ai-soft/40 p-4">
      <p className="text-base text-text">
        Você pediu: <q className="font-medium">{query.prompt}</q>
      </p>
      <p className="mb-1.5 mt-3 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ai">
        <Sparkles className="h-3 w-3" aria-hidden /> Entendi assim
      </p>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
        {items.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-muted">{label}</dt>
            <dd className="text-text">{value}</dd>
          </div>
        ))}
      </dl>
      {query.assumptions.map((a) => (
        <p key={a} className="mt-2 text-sm text-text-muted">
          <strong className="font-medium text-text">Suposição:</strong> {a}
        </p>
      ))}
      <p className="mt-3 text-xs text-text-subtle">Entendeu algo errado? Peça de novo ao agente com a correção.</p>
    </section>
  );
}

function LoadingBlock() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Consultando os dados">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-6 w-full" />
      ))}
    </div>
  );
}

function ExportButton({ onClick, emphasized }: { onClick: () => void; emphasized?: boolean }) {
  return (
    <Button variant={emphasized ? 'primary' : 'secondary'} icon={<Download className="h-4 w-4" />} onClick={onClick}>
      Exportar
    </Button>
  );
}

type TrendTone = 'good' | 'bad' | 'neutral';

const TREND_CLASS: Record<TrendTone, string> = {
  good: 'text-success',
  bad: 'text-warning',
  neutral: 'text-text-muted',
};

function trendOf(change: number | null, increaseIsGood: boolean): TrendTone {
  if (change === null || Math.abs(change) < 0.05) return 'neutral';
  return change > 0 === increaseIsGood ? 'good' : 'bad';
}

function TrendText({ change, unit, increaseIsGood, suffix }: { change: number | null; unit: string; increaseIsGood: boolean; suffix?: string }) {
  const tone = trendOf(change, increaseIsGood);
  if (change === null) return <span className="text-text-subtle">sem base de comparação</span>;
  const Icon = Math.abs(change) < 0.05 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 tabular-nums', TREND_CLASS[tone])}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {signed(change, unit)}
      {suffix && <span className="ml-1 text-text-muted">{suffix}</span>}
    </span>
  );
}

function Kpi({ label, value, change, unit = '%', increaseIsGood, comparedTo }: { label: string; value: string; change: number | null; unit?: string; increaseIsGood: boolean; comparedTo: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-text">{value}</p>
      <p className="mt-1 text-sm">
        <TrendText change={change} unit={unit} increaseIsGood={increaseIsGood} suffix={`vs. ${comparedTo}`} />
      </p>
    </Card>
  );
}

function CategoryTable({ title, lines, total, increaseIsGood }: { title: string; lines: CategoryLine[]; total: number; increaseIsGood: boolean }) {
  const previousTotal = lines.reduce((sum, l) => sum + l.anterior, 0);
  return (
    <Card>
      <CardHeader title={title} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-muted/60 text-left">
              <th scope="col" className="px-4 py-2 font-medium text-text-muted">
                Categoria
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium text-text-muted">
                Valor
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium text-text-muted">
                % do total
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium text-text-muted">
                Variação
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.categoria} className="border-b border-border">
                <td className="px-4 py-1.5 text-text">{line.categoria}</td>
                <td className="px-4 py-1.5 text-right tabular-nums text-text">{formatMoney(line.valor)}</td>
                <td className="px-4 py-1.5 text-right tabular-nums text-text-muted">{total ? formatPercent((line.valor / total) * 100) : '—'}</td>
                <td className="px-4 py-1.5 text-right">
                  <TrendText change={percentChange(line.valor, line.anterior)} unit="%" increaseIsGood={increaseIsGood} />
                </td>
              </tr>
            ))}
            <tr className="bg-surface-muted/40 font-semibold">
              <td className="px-4 py-2 text-text">Total</td>
              <td className="px-4 py-2 text-right tabular-nums text-text">{formatMoney(total)}</td>
              <td className="px-4 py-2 text-right tabular-nums text-text-muted">{total ? formatPercent(100) : '—'}</td>
              <td className="px-4 py-2 text-right">
                <TrendText change={percentChange(total, previousTotal)} unit="%" increaseIsGood={increaseIsGood} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function comparisonLabels(previous: Period) {
  const month = previous.label.split(' ')[0];
  const lastDay = Number(previous.end.slice(8, 10));
  return previous.partial
    ? { short: `1 a ${lastDay} de ${month}`, sentence: `os mesmos dias de ${previous.label} (1 a ${lastDay})`, column: `${previous.label}, até o dia ${lastDay}` }
    : { short: month, sentence: previous.label, column: previous.label };
}

const CLOSING_COLUMNS = (current: string, previous: string): ExportColumn[] => [
  { id: 'tipo', label: 'Tipo', type: 'text' },
  { id: 'categoria', label: 'Categoria', type: 'text' },
  { id: 'valor', label: `Valor (${current})`, type: 'money' },
  { id: 'participacao', label: '% do total do tipo', type: 'percent' },
  { id: 'anterior', label: `Valor (${previous})`, type: 'money' },
  { id: 'variacao', label: 'Variação %', type: 'percent' },
];

function ClosingBody({ query }: { query: DataQueryOf<'closing'> }) {
  const closing = useMemo(() => computeClosing(query.period), [query.period]);
  const [exportOpen, setExportOpen] = useState(false);
  const { period, previous, totals, previousTotals } = closing;
  const compared = comparisonLabels(previous);

  if (closing.count === 0) {
    return (
      <Card>
        <EmptyState
          icon={<CalendarX className="h-5 w-5" />}
          title={`Não há lançamentos em ${period.label}`}
          description='O fechamento oficial desta demonstração cobre de setembro a 10 de dezembro de 2026. Peça outro período ao agente, por exemplo "Fechamento de outubro".'
        />
      </Card>
    );
  }

  const exportRows: CsvRow[] = [
    ...closing.receitas.map((l) => ({ tipo: 'Receita', ...lineRow(l, totals.receitas) })),
    ...closing.despesas.map((l) => ({ tipo: 'Despesa', ...lineRow(l, totals.despesas) })),
    { tipo: 'Total', categoria: 'Receitas', valor: totals.receitas, anterior: previousTotals.receitas, variacao: percentChange(totals.receitas, previousTotals.receitas) },
    { tipo: 'Total', categoria: 'Despesas', valor: totals.despesas, anterior: previousTotals.despesas, variacao: percentChange(totals.despesas, previousTotals.despesas) },
    { tipo: 'Total', categoria: 'Resultado', valor: totals.resultado, anterior: previousTotals.resultado, variacao: percentChange(totals.resultado, previousTotals.resultado) },
  ];

  return (
    <div className="space-y-5">
      {period.partial && (
        <Callout tone="warning" title="Mês em andamento">
          Os números vão até {formatDay(period.end)} e ainda podem mudar. A comparação usa {compared.sentence}.
        </Callout>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Receitas" value={formatMoney(totals.receitas)} change={percentChange(totals.receitas, previousTotals.receitas)} increaseIsGood comparedTo={compared.short} />
        <Kpi label="Despesas" value={formatMoney(totals.despesas)} change={percentChange(totals.despesas, previousTotals.despesas)} increaseIsGood={false} comparedTo={compared.short} />
        <Kpi label="Resultado" value={formatMoney(totals.resultado)} change={percentChange(totals.resultado, previousTotals.resultado)} increaseIsGood comparedTo={compared.short} />
        <Kpi label="Margem" value={formatPercent(totals.margem)} change={previousTotals.receitas ? totals.margem - previousTotals.margem : null} unit=" p.p." increaseIsGood comparedTo={compared.short} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">
          Base: {plural(closing.count, 'lançamento', 'lançamentos')} de {formatDay(period.start)} a {formatDay(period.end)}, lidos do relatório oficial. Variação sobre{' '}
          {compared.sentence}.
        </p>
        <ExportButton onClick={() => setExportOpen(true)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <CategoryTable title="Receitas por categoria" lines={closing.receitas} total={totals.receitas} increaseIsGood />
        <CategoryTable title="Despesas por categoria" lines={closing.despesas} total={totals.despesas} increaseIsGood={false} />
      </div>

      {exportOpen && (
        <ExportDialog
          onClose={() => setExportOpen(false)}
          kind="closing"
          dataset={`Fechamento · ${describePeriod(period)}`}
          filenameBase={`fechamento-${period.start.slice(0, 7)}`}
          header={{
            title: `Fechamento Mensal Gerencial · ${describePeriod(period)}`,
            source: 'Fonte: "Fechamento Mensal Gerencial" (41200), relatório oficial, lido em modo somente leitura.',
            details: [
              `Período: ${formatDay(period.start)} a ${formatDay(period.end)}${period.partial ? ' (mês em andamento, números parciais)' : ''}.`,
              `Variação sobre ${compared.sentence}. Base: ${plural(closing.count, 'lançamento', 'lançamentos')}.`,
              `Resultado: ${formatMoney(totals.resultado)} · margem de ${formatPercent(totals.margem)}.`,
            ],
            totalRows: exportRows.flatMap((row, index) => (row.tipo === 'Total' ? [index] : [])),
          }}
          columns={CLOSING_COLUMNS(period.label, compared.column)}
          rows={exportRows}
        />
      )}
    </div>
  );
}

const lineRow = (line: CategoryLine, total: number): CsvRow => ({
  categoria: line.categoria,
  valor: line.valor,
  participacao: total ? (line.valor / total) * 100 : 0,
  anterior: line.anterior,
  variacao: percentChange(line.valor, line.anterior),
});

const STATUS_TONE: Record<ClientStatus, BadgeTone> = {
  Ativo: 'success',
  Inativo: 'neutral',
  Bloqueado: 'danger',
};

const STATUSES: ClientStatus[] = ['Ativo', 'Inativo', 'Bloqueado'];

function ClientsBody({ query }: { query: DataQueryOf<'clients'> }) {
  const { user } = useStore();
  const [onlyActive, setOnlyActive] = useState(query.onlyActive);
  const [exportOpen, setExportOpen] = useState(false);
  const all = useMemo(() => queryClients({ ramo: query.ramo }), [query.ramo]);
  const clients = onlyActive ? all.filter((c) => c.situacao === 'Ativo') : all;

  const fields = query.fieldIds.map((id) => fieldById(id)).filter((f): f is FieldDef => !!f);
  const visible = fields.filter((f) => canSeeField(user, f).allowed);
  const restricted = fields.filter((f) => !canSeeField(user, f).allowed);
  const seePersonal = canSeePersonalData(user);
  const exportPersonal = canExportPersonalData(user);
  const hasPersonalColumns = visible.some((f) => f.personal);

  const display = (f: FieldDef, value: string | number): ReactNode => {
    if (f.id === 'cli_situacao') return <Badge tone={STATUS_TONE[value as ClientStatus]}>{value}</Badge>;
    if (f.personal && !seePersonal.allowed) return <span className="text-text-muted">{mask(f.id, value)}</span>;
    return formatValue(value, f.type);
  };

  const exportColumns: ExportColumn[] = visible.map((f) => ({ id: f.id, label: f.label, type: f.type, personal: f.personal }));
  const exportRows: CsvRow[] = clients.map((c) => Object.fromEntries(visible.map((f) => [f.id, clientValue(c, f.id)])));
  const ramoLabel = query.ramo ?? 'todos os ramos';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-text-muted">{plural(all.length, 'cliente', 'clientes')} no cadastro:</span>
        {STATUSES.map((status) => (
          <Badge key={status} tone={STATUS_TONE[status]}>
            {status} · {all.filter((c) => c.situacao === status).length}
          </Badge>
        ))}
      </div>

      {restricted.length > 0 && (
        <PermissionLock>
          {restricted.map((f) => f.label).join(' e ')} ficou de fora: é restrito a {restricted[0].restrictedTo?.map((g) => GROUP_LABEL[g]).join(' e ')}. Peça acesso a um
          consultor.
        </PermissionLock>
      )}
      {hasPersonalColumns && !seePersonal.allowed && <PermissionLock className="block">{seePersonal.reason}</PermissionLock>}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <Checkbox checked={onlyActive} onChange={setOnlyActive} label="Mostrar só ativos" />
            <span className="text-sm text-text-muted">{plural(clients.length, 'cliente', 'clientes')} na lista</span>
          </div>
          <ExportButton onClick={() => setExportOpen(true)} emphasized={query.wantsExport} />
        </div>

        {clients.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Nenhum cliente com esses filtros"
            description="Não há clientes ativos neste ramo no cadastro oficial."
            action={<Button onClick={() => setOnlyActive(false)}>Mostrar todas as situações</Button>}
          />
        ) : (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-surface-muted">
                <tr className="text-left">
                  {visible.map((f) => (
                    <th key={f.id} scope="col" className={cn('whitespace-nowrap border-b border-border px-3 py-2 font-medium text-text-muted', f.type === 'money' && 'text-right')}>
                      <span className="inline-flex items-center gap-1">
                        {f.label}
                        {f.personal && (
                          <span title="Dado pessoal (LGPD)">
                            <Lock className="h-3 w-3 text-warning" aria-label="Dado pessoal" />
                          </span>
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.codigo} className="border-b border-border last:border-0">
                    {visible.map((f) => (
                      <td key={f.id} className={cn('whitespace-nowrap px-3 py-1.5 text-text', f.type === 'money' && 'text-right tabular-nums')}>
                        {display(f, clientValue(c, f.id))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {hasPersonalColumns && seePersonal.allowed && !exportPersonal.allowed && <PermissionLock>{exportPersonal.reason}</PermissionLock>}

      {exportOpen && (
        <ExportDialog
          onClose={() => setExportOpen(false)}
          kind="clients"
          dataset={`Clientes · ${ramoLabel}${onlyActive ? ' · só ativos' : ''}`}
          filenameBase={`clientes-${slug(query.ramo ?? 'todos')}-${todayIso()}`}
          header={{
            title: `Clientes · ${query.ramo ?? 'todos os ramos'}`,
            source: 'Fonte: "Cadastro de Clientes por Ramo" (10050), cadastro oficial, lido em modo somente leitura.',
            details: [
              `Filtros: ramo ${query.ramo ?? 'todos'}; situação ${onlyActive ? 'só ativos' : 'ativos, inativos e bloqueados'}.`,
              `${plural(clients.length, 'cliente', 'clientes')} em ${formatDay(todayIso())}.`,
            ],
          }}
          columns={exportColumns}
          rows={exportRows}
        />
      )}
    </div>
  );
}

const VIEWS: { [K in DataKind]: KindView<DataQueryOf<K>> } = {
  closing: {
    title: (q) => `Fechamento financeiro · ${describePeriod(q.period)}`,
    understood: (q) => [
      ['Período', `${describePeriod(q.period)} (${formatDay(q.period.start)} a ${formatDay(q.period.end)})`],
      ['Fonte', 'Relatório oficial "Fechamento Mensal Gerencial", código 41200'],
      ['Mostra', 'Receitas, despesas, resultado e margem, por categoria, com a variação sobre o mês anterior'],
    ],
    Body: ClosingBody,
  },
  clients: {
    title: (q) => `Clientes · ${q.ramo ?? 'todos os ramos'}`,
    understood: (q) => [
      ['Ramo', q.ramo ?? 'Todos'],
      ['Situação', q.onlyActive ? 'Só ativos' : 'Todas (ativos, inativos e bloqueados)'],
      ['Colunas', q.fieldIds.map((id) => fieldById(id)?.label).filter(Boolean).join(', ')],
      ['Fonte', 'Cadastro oficial de clientes, relatório 10050'],
    ],
    Body: ClientsBody,
  },
};
