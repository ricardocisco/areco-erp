import { FileDown, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState } from '../../design-system';
import { userById } from '../../data/seed';
import { formatDateTime, plural } from '../../lib/format';
import { canViewReport } from '../../lib/permissions';
import { useStore } from '../../state/store';
import { DATA_INTENTS } from '../agent/parse';
import { Avatar } from '../shared/domain';

export function ExportLog({ reportId }: { reportId?: string } = {}) {
  const { exports, user, reportById } = useStore();
  const visible = exports
    .filter((entry) => !reportId || entry.reportId === reportId)
    .filter((entry) => {
      if (entry.kind !== 'relatorio') return DATA_INTENTS[entry.kind].permission(user).allowed;
      const report = entry.reportId ? reportById(entry.reportId) : undefined;
      return !!report && canViewReport(user, report);
    })
    .reverse();

  return (
    <Card>
      <CardHeader title="Registro de exportações" description="Todo arquivo gerado (Excel, PDF ou CSV) fica registrado: quem exportou, quando, quais colunas e para quê." />
      {visible.length === 0 ? (
        <EmptyState
          icon={<FileDown className="h-5 w-5" />}
          title="Nenhuma exportação ainda"
          description={`Quando alguém exportar ${reportId ? 'este relatório' : 'estes dados'}, o registro aparece aqui. Ver na tela não gera registro; exportar, sim.`}
        />
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((entry) => (
            <li key={entry.id} className="flex items-start gap-3 px-5 py-3">
              <Avatar userId={entry.actorId} size="md" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-text">
                  <span className="font-semibold">{entry.actorId === user.id ? 'Você' : userById(entry.actorId)?.name}</span> exportou{' '}
                  {plural(entry.rows, 'linha', 'linhas')} de <span className="font-medium">{entry.dataset}</span>
                </p>
                <p className="mt-0.5 text-text-muted">
                  {formatDateTime(entry.at)} · <span className="font-mono text-xs">{entry.filename}</span>
                </p>
                <p className="mt-0.5 text-text-muted">Colunas: {entry.columns.join(', ')}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {entry.personal ? (
                  <Badge tone="warning" icon={<ShieldAlert className="h-3 w-3" />}>
                    Com dados pessoais
                  </Badge>
                ) : (
                  <Badge icon={<ShieldCheck className="h-3 w-3" />}>Sem dados pessoais</Badge>
                )}
                {entry.reason && <span className="text-xs text-text-muted">Finalidade: {entry.reason}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
