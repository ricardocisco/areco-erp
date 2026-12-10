import { fieldById, filterById } from '../../data/catalog';
import type { DraftSpec, Report } from '../../data/types';
import { formatDay, slug, todayIso, type CsvRow } from '../../lib/dataQueries';
import { plural } from '../../lib/format';
import { sampleRows } from '../../lib/sampleRows';
import { ExportDialog, type ExportColumn } from '../data/ExportDialog';

const EXPORT_LIMIT = 500;

export function ReportExportDialog({ report, spec, hiddenFields, onClose }: { report: Report; spec: DraftSpec; hiddenFields: string[]; onClose: () => void }) {
  const fields = spec.fieldIds.map((id) => fieldById(id)).filter((f) => !!f);
  const columns: ExportColumn[] = fields.map((f) => ({ id: f.id, label: f.label, type: f.type, personal: f.personal }));
  const rows: CsvRow[] = sampleRows(spec, EXPORT_LIMIT).map((row) => Object.fromEntries(fields.map((f) => [f.id, row[f.id]])));
  const filters = spec.filterIds.map((id) => filterById(id)?.label).filter(Boolean);
  const groupField = spec.groupBy ? fieldById(spec.groupBy) : undefined;

  const details = [
    `Filtros: ${filters.length ? filters.join('; ') : 'nenhum'}.${groupField ? ` Agrupado por ${groupField.label.toLowerCase()}.` : ''}`,
    `${plural(rows.length, 'linha', 'linhas')} da base de demonstração em ${formatDay(todayIso())}.`,
    ...(hiddenFields.length ? [`Fora do arquivo por permissão: ${hiddenFields.join(', ')}.`] : []),
  ];

  return (
    <ExportDialog
      onClose={onClose}
      kind="relatorio"
      reportId={report.id}
      dataset={`${report.title} (${report.code})`}
      filenameBase={`${report.code}-${slug(report.title)}-${todayIso()}`}
      header={{
        title: report.title,
        source: `Fonte: "${report.title}" (${report.code})${report.official ? ', relatório oficial' : ''}, lido em modo somente leitura.`,
        details,
        groupBy: spec.groupBy,
      }}
      columns={columns}
      rows={rows}
    />
  );
}
