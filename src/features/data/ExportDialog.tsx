import { useCallback, useRef, useState } from 'react';
import { Download, Lock, RotateCcw } from 'lucide-react';
import { Badge, Button, Callout, Checkbox, Dialog, Label, useToast } from '../../design-system';
import type { CsvColumn, CsvRow } from '../../lib/dataQueries';
import { EXPORT_FORMATS, EXPORT_FORMAT_ORDER, buildExportFile, downloadBlob, fileName, type ExportDocument, type ExportFormat } from '../../lib/exportFiles';
import { plural } from '../../lib/format';
import { canExportPersonalData } from '../../lib/permissions';
import { SaveError, useStore, type ExportKind } from '../../state/store';

export interface ExportColumn extends CsvColumn {
  personal?: boolean;
}

export type ExportHeader = Pick<ExportDocument, 'title' | 'source' | 'details' | 'totalRows' | 'groupBy'>;

export const EXPORT_PURPOSES = ['Campanha comercial', 'Atualização cadastral', 'Cobrança', 'Atendimento a cliente', 'Análise interna'];

const selectClass =
  'h-8 w-full rounded-md border border-border-strong bg-surface px-2 text-base text-text transition-colors hover:border-text-subtle ' +
  'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

export function ExportDialog({
  onClose,
  kind,
  reportId,
  dataset,
  filenameBase,
  header,
  columns,
  rows,
}: {
  onClose: () => void;
  kind: ExportKind;
  reportId?: string;
  dataset: string;
  filenameBase: string;
  header: ExportHeader;
  columns: ExportColumn[];
  rows: CsvRow[];
}) {
  const store = useStore();
  const toast = useToast();
  const personalExport = canExportPersonalData(store.user);
  const selectable = columns.filter((c) => !c.personal || personalExport.allowed);
  const [selected, setSelected] = useState<string[]>(selectable.map((c) => c.id));
  const [reason, setReason] = useState('');
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const requestClose = useCallback(() => {
    if (!busyRef.current) onCloseRef.current();
  }, []);

  const chosen = columns.filter((c) => selected.includes(c.id));
  const personalChosen = chosen.filter((c) => c.personal);
  const hasPersonal = personalChosen.length > 0;
  const ready = chosen.length > 0 && rows.length > 0 && (!hasPersonal || reason !== '');

  const toggle = (id: string, on: boolean) => setSelected((list) => (on ? [...list, id] : list.filter((x) => x !== id)));

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const filename = fileName(filenameBase, format);
    try {
      let file: Blob;
      try {
        file = await buildExportFile(format, {
          ...header,
          generatedBy: store.user.name,
          generatedAt: new Date(),
          columns: chosen,
          rows,
          personalPurpose: hasPersonal ? reason : undefined,
        });
      } catch {
        throw new SaveError(`Não consegui montar o arquivo ${EXPORT_FORMATS[format].label}. Nada foi exportado. Tente de novo ou escolha outro formato.`);
      }
      await store.logExport({
        kind,
        reportId,
        format,
        dataset,
        filename,
        rows: rows.length,
        columns: chosen.map((c) => c.label),
        personal: hasPersonal,
        reason: hasPersonal ? reason : undefined,
      });
      const delivered = downloadBlob(filename, file);
      toast(
        delivered
          ? { message: `Arquivo ${filename} gerado com ${plural(rows.length, 'linha', 'linhas')}. A exportação foi registrada.` }
          : { message: 'O navegador bloqueou o download. A exportação foi registrada.', tone: 'danger' },
      );
      onClose();
    } catch (e) {
      setBusy(false);
      setError(e instanceof SaveError && e.message ? e.message : 'Não foi possível gerar o arquivo agora. Nada foi exportado.');
    }
  };

  return (
    <Dialog
      open
      onClose={requestClose}
      title="Exportar"
      description={`${dataset} · ${plural(rows.length, 'linha', 'linhas')}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" icon={<Download className="h-4 w-4" />} loading={busy} disabled={!ready} onClick={submit}>
            Gerar {EXPORT_FORMATS[format].label.split(' ')[0]}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text">Formato</legend>
          <div role="radiogroup" aria-label="Formato" className="grid gap-2 sm:grid-cols-3">
            {EXPORT_FORMAT_ORDER.map((id) => (
              <label
                key={id}
                className={`cursor-pointer rounded-md border px-3 py-2 transition-colors ${format === id ? 'border-primary bg-primary-soft' : 'border-border hover:border-border-strong'}`}
              >
                <span className="flex items-center gap-2">
                  <input type="radio" name="export-format" className="h-4 w-4 accent-primary" checked={format === id} disabled={busy} onChange={() => setFormat(id)} />
                  <span className="text-base font-medium text-text">{EXPORT_FORMATS[id].label}</span>
                </span>
                <span className="mt-1 block text-xs text-text-muted">{EXPORT_FORMATS[id].description}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-text">Colunas do arquivo</legend>
          <div className="space-y-2">
            {columns.map((c) => {
              const blocked = c.personal && !personalExport.allowed;
              return (
                <Checkbox
                  key={c.id}
                  checked={selected.includes(c.id)}
                  disabled={blocked || busy}
                  onChange={(on) => toggle(c.id, on)}
                  label={
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {c.label}
                      {c.personal && (
                        <Badge tone="warning" icon={<Lock className="h-3 w-3" />}>
                          dado pessoal
                        </Badge>
                      )}
                    </span>
                  }
                  description={blocked ? personalExport.reason : undefined}
                />
              );
            })}
          </div>
          {chosen.length === 0 && <p className="mt-2 text-sm text-warning">Escolha ao menos uma coluna.</p>}
        </fieldset>

        {hasPersonal && (
          <>
            <Callout tone="warning" title={`O arquivo terá dados pessoais de ${plural(rows.length, 'contato', 'contatos')}`}>
              {personalChosen.map((c) => c.label.toLowerCase()).join(', ')}. Depois de baixado, não dá para desfazer: o arquivo sai do controle do sistema. Pela LGPD, use os dados só
              para a finalidade informada e apague o arquivo quando não precisar mais dele.
            </Callout>
            <div>
              <Label htmlFor="export-purpose" hint="(obrigatória)">
                Finalidade
              </Label>
              <select id="export-purpose" className={selectClass} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)}>
                <option value="">Escolha para que os dados serão usados…</option>
                {EXPORT_PURPOSES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {error && (
          <Callout
            tone="danger"
            title="A exportação não foi feita"
            action={
              <Button size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={submit} disabled={!ready}>
                Tentar de novo
              </Button>
            }
          >
            {error}
          </Callout>
        )}

        <p className="text-xs text-text-subtle">A exportação fica registrada com o seu nome, a data, as colunas{hasPersonal ? ' e a finalidade' : ''}.</p>
      </div>
    </Dialog>
  );
}
