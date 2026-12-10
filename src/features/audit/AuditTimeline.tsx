import { useState } from 'react';
import { History, RotateCcw, Sparkles } from 'lucide-react';
import { Button, Dialog, EmptyState, useToast } from '../../design-system';
import { userById } from '../../data/seed';
import type { AuditAction, AuditEntry } from '../../data/types';
import { formatDateTime } from '../../lib/format';
import { useStore } from '../../state/store';
import { Avatar } from '../shared/domain';

const ACTION_LABEL: Record<AuditAction, string> = {
  criou: 'criou',
  editou: 'editou',
  publicou: 'publicou',
  alterou_consulta: 'alterou a consulta',
  arquivou: 'arquivou',
  restaurou: 'restaurou uma versão',
  marcou_oficial: 'marcou como oficial',
  desmarcou_oficial: 'removeu o selo oficial',
  alterou_acesso: 'alterou o acesso',
  desfez: 'desfez uma ação',
};

/**
 * Histórico do relatório. Só cresce: nada é apagado, nem ao desfazer.
 * Registra separadamente o que veio de um rascunho do agente.
 */
export function AuditTimeline({ reportId, canRestore }: { reportId: string; canRestore: boolean }) {
  const { audit, restoreVersion, undo } = useStore();
  const toast = useToast();
  const [confirm, setConfirm] = useState<AuditEntry | null>(null);
  const entries = audit.filter((a) => a.reportId === reportId).sort((a, b) => b.at.localeCompare(a.at));

  if (entries.length === 0) {
    return <EmptyState icon={<History className="h-5 w-5" />} title="Sem registros ainda" />;
  }

  return (
    <>
      <ol className="relative ml-3 border-l border-border">
        {entries.map((e) => (
          <li key={e.id} className="relative pb-5 pl-6 last:pb-0">
            <span className="absolute -left-3 top-0">
              <Avatar userId={e.actorId} />
            </span>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-base text-text">
                <strong className="font-medium">{userById(e.actorId)?.name}</strong> {ACTION_LABEL[e.action]}
              </span>
              <span className="text-xs text-text-subtle">{formatDateTime(e.at)}</span>
              {e.origin === 'agente' && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ai">
                  <Sparkles className="h-3 w-3" /> a partir de rascunho do agente
                </span>
              )}
            </div>
            <p className="text-sm text-text-muted">{e.detail}</p>
            {e.before && canRestore && (
              <Button size="sm" variant="ghost" className="-ml-3 mt-1" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setConfirm(e)}>
                Restaurar versão anterior a esta
              </Button>
            )}
          </li>
        ))}
      </ol>

      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Restaurar versão anterior?"
        description="Campos, filtros e título voltam a ser como eram antes desta alteração. O histórico continua completo e registra a restauração."
        footer={
          <>
            <Button onClick={() => setConfirm(null)}>Cancelar</Button>
            <Button
              variant="primary"
              onClick={() => {
                const token = restoreVersion(confirm!);
                setConfirm(null);
                toast({ message: 'Versão restaurada.', onUndo: () => undo(token) });
              }}
            >
              Restaurar
            </Button>
          </>
        }
      />
    </>
  );
}
