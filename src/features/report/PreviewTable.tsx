import { Fragment, useEffect, useState } from 'react';
import { Filter } from 'lucide-react';
import { EmptyState, Skeleton } from '../../design-system';
import { fieldById } from '../../data/catalog';
import type { DraftSpec } from '../../data/types';
import { mask } from '../../lib/dataQueries';
import { formatMoney, formatValue } from '../../lib/format';
import { canSeePersonalData } from '../../lib/permissions';
import { sampleRows } from '../../lib/sampleRows';
import { useStore } from '../../state/store';

/**
 * Prévia com dados de amostra. Recalcula com um pequeno atraso quando o
 * rascunho muda, para mostrar o estado de carregamento de forma honesta.
 */
export function PreviewTable({ spec, fieldIds }: { spec: DraftSpec; fieldIds: string[] }) {
  const { user } = useStore();
  const [loading, setLoading] = useState(true);
  const signature = JSON.stringify([spec.entity, fieldIds, spec.filterIds, spec.groupBy]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 450);
    return () => clearTimeout(t);
  }, [signature]);

  const fields = fieldIds.map((id) => fieldById(id)!).filter(Boolean);
  const rows = sampleRows(spec);
  const moneyField = fields.find((f) => f.type === 'money');
  const maskPersonal = !canSeePersonalData(user).allowed;

  if (fields.length === 0) {
    return <EmptyState icon={<Filter className="h-5 w-5" />} title="Nenhum campo escolhido" description="Adicione ao menos um campo para ver a prévia." />;
  }

  if (loading) {
    return (
      <div className="space-y-2 p-4" aria-busy="true" aria-label="Gerando prévia">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Filter className="h-5 w-5" />}
        title="Nenhuma linha com esses filtros"
        description="A amostra não tem registros que passem por todos os filtros. Remova um filtro para conferir."
      />
    );
  }

  // Agrupa visualmente quando há agrupamento, com subtotal do primeiro campo em reais.
  const groups: Array<{ key: string; rows: typeof rows }> = [];
  for (const row of rows) {
    const key = spec.groupBy ? String(row[spec.groupBy]) : '';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  const groupField = spec.groupBy ? fieldById(spec.groupBy) : undefined;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60 text-left">
            {fields.map((f) => (
              <th key={f.id} scope="col" className={`whitespace-nowrap px-3 py-2 font-medium text-text-muted ${isNumeric(f.type) ? 'text-right' : ''}`}>
                {f.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.key || 'all'}>
              {spec.groupBy && (
                <tr className="border-b border-border bg-primary-soft/40">
                  <td colSpan={fields.length} className="px-3 py-1.5 text-xs font-semibold text-text">
                    {groupField?.label}: {formatValue(g.key, groupField!.type)}
                    <span className="ml-2 font-normal text-text-muted">
                      {g.rows.length} {g.rows.length === 1 ? 'linha' : 'linhas'}
                      {moneyField && ` · ${formatMoney(g.rows.reduce((sum, r) => sum + Number(r[moneyField.id] ?? 0), 0))}`}
                    </span>
                  </td>
                </tr>
              )}
              {g.rows.map((row, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  {fields.map((f) => (
                    <td key={f.id} className={`whitespace-nowrap px-3 py-1.5 text-text ${isNumeric(f.type) ? 'text-right tabular-nums' : ''}`}>
                      {f.personal && maskPersonal ? mask(f.id, row[f.id]) : formatValue(row[f.id], f.type)}
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const isNumeric = (type: string) => type === 'money' || type === 'number' || type === 'percent';
