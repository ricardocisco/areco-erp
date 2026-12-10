import { useCallback, useRef, useState } from 'react';
import { Download, Lock, RotateCcw } from 'lucide-react';
import { Badge, Button, Callout, Checkbox, Dialog, Label, useToast } from '../../design-system';
import { download, toCsv, type CsvColumn, type CsvRow } from '../../lib/dataQueries';
import { plural } from '../../lib/format';
import { canExportPersonalData } from '../../lib/permissions';
import { SaveError, useStore } from '../../state/store';
import type { DataKind } from '../agent/parse';

export interface ExportColumn extends CsvColumn {
  personal?: boolean;
}

export const EXPORT_PURPOSES = ['Campanha comercial', 'Atualização cadastral', 'Cobrança', 'Atendimento a cliente', 'Análise interna'];

const selectClass =
  'h-8 w-full rounded-md border border-border-strong bg-surface px-2 text-base text-text transition-colors hover:border-text-subtle ' +
  'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

export function ExportDialog({
  onClose,
  kind,
  dataset,
  filename,
  columns,
  rows,
}: {
  onClose: () => void;
  kind: DataKind;
  dataset: string;
  filename: string;
  columns: ExportColumn[];
  rows: CsvRow[];
}) {
  const store = useStore();
  const toast = useToast();
  const personalExport = canExportPersonalData(store.user);
  const selectable = columns.filter((c) => !c.personal || personalExport.allowed);
  const [selected, setSelected] = useState<string[]>(selectable.map((c) => c.id));
  const [reason, setReason] = useState('');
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
    try {
      await store.logExport({
        kind,
        dataset,
        filename,
        rows: rows.length,
        columns: chosen.map((c) => c.label),
        personal: hasPersonal,
        reason: hasPersonal ? reason : undefined,
      });
      const delivered = download(filename, toCsv(chosen, rows));
      toast(
        delivered
          ? { message: `Planilha ${filename} gerada com ${plural(rows.length, 'linha', 'linhas')}. A exportação foi registrada.` }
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
      title="Exportar planilha"
      description={`${dataset} · ${plural(rows.length, 'linha', 'linhas')} · arquivo CSV (abre no Excel)`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" icon={<Download className="h-4 w-4" />} loading={busy} disabled={!ready} onClick={submit}>
            Exportar {plural(rows.length, 'linha', 'linhas')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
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
