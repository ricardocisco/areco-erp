import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Loader2, PauseCircle, Pencil, Play, PlayCircle, Trash2, Workflow } from 'lucide-react';
import { Badge, Button, Callout, Card, CardHeader, Dialog, EmptyState, useToast } from '../../design-system';
import { userById } from '../../data/seed';
import type { Automation, AutomationRun } from '../../data/types';
import { FORMAT_LABEL, checkAutomation, describeNextRun, draftFromAutomation } from '../../lib/automation';
import { formatDateTime, plural } from '../../lib/format';
import { canEditAutomation, canViewReport } from '../../lib/permissions';
import { nextAutomationKey, useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { APPROVAL_LABEL, AutomationStatusBadge, Detail, IssueList, Page, PageHeader, RunStatusBadge, joinList } from '../platform/shared';
import { AiMark, Avatar, PermissionLock } from '../shared/domain';

const RUN_STEPS = ['Lendo o relatório em modo somente leitura', 'Conferindo permissões do agente e de quem recebe', 'Escrevendo o resumo', 'Entregando ou separando para aprovação'];

export function AutomationDetail({ id }: { id: string }) {
  const store = useStore();
  const { go } = useNav();
  const toast = useToast();
  const item = store.automations.find((a) => a.id === id);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!item) {
    return (
      <Page narrow>
        <EmptyState
          icon={<Workflow className="h-5 w-5" />}
          title="Automação não encontrada"
          description="Ela pode ter sido excluída. O histórico de execuções continua registrado."
          action={<Button onClick={() => go({ name: 'automations' })}>Voltar para automações</Button>}
        />
      </Page>
    );
  }

  const report = store.reportById(item.reportId);
  if (report && !canViewReport(store.user, report) && item.ownerId !== store.user.id) {
    return (
      <Page narrow>
        <EmptyState
          icon={<Workflow className="h-5 w-5" />}
          title="Você não vê esta automação"
          description="Ela envia um relatório ao qual você não tem acesso."
          action={<Button onClick={() => go({ name: 'automations' })}>Voltar para automações</Button>}
        />
      </Page>
    );
  }

  const agentDef = store.agents.find((a) => a.id === item.agentId);
  const integration = store.integrations.find((i) => i.id === item.integrationId);
  const owner = store.people.find((p) => p.id === item.ownerId) ?? store.user;
  const edit = canEditAutomation(store.user, item);
  const issues = checkAutomation(item, { owner, people: store.people, agents: store.agents, integrations: store.integrations, reports: store.reports, queries: store.queries });
  const runs = store.runs.filter((r) => r.automationId === item.id);
  const waiting = runs.filter((r) => r.status === 'aguardando');

  const runNow = async () => {
    setRunning(true);
    try {
      const run = await store.runAutomation(item.id);
      const message =
        run.status === 'aguardando' ? 'Envio preparado. Ele espera a sua aprovação abaixo.' : run.status === 'sucesso' ? 'Executada agora. Veja o registro abaixo.' : 'A execução falhou. Nada foi enviado.';
      toast({ message, tone: run.status === 'falha' ? 'danger' : 'success' });
    } catch (e) {
      toast({ message: (e as Error).message, tone: 'danger' });
    } finally {
      setRunning(false);
    }
  };

  const toggleStatus = async () => {
    setBusy(true);
    try {
      const next = item.status === 'ativa' ? 'pausada' : 'ativa';
      await store.setAutomationStatus(item.id, next);
      toast({ message: next === 'ativa' ? `"${item.name}" reativada.` : `"${item.name}" pausada. Nada vai sair até você reativar.` });
    } catch (e) {
      toast({ message: (e as Error).message, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const openEditor = () => go({ name: 'automation-edit', session: { key: nextAutomationKey(), draft: draftFromAutomation(item), aiKeys: [], assumptions: [] } });

  return (
    <Page>
      <button onClick={() => go({ name: 'automations' })} className="mb-3 inline-flex items-center gap-1 text-sm text-text-muted hover:text-primary">
        <ArrowLeft className="h-3.5 w-3.5" /> Automações
      </button>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {item.name}
            <AutomationStatusBadge status={item.status} />
            {item.origin === 'agente' && (
              <Badge tone="ai" icon={<AiMark />}>
                Rascunhada pelo agente
              </Badge>
            )}
          </span>
        }
        description={
          <span className="inline-flex items-center gap-1.5">
            <Avatar userId={item.ownerId} /> Criada por {userById(item.ownerId)?.name} em {formatDateTime(item.createdAt)}
          </span>
        }
        actions={
          edit.allowed ? (
            <>
              <Button icon={<Play className="h-4 w-4" />} loading={running} disabled={busy} onClick={runNow}>
                Executar agora
              </Button>
              <Button icon={item.status === 'ativa' ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />} loading={busy} disabled={running} onClick={toggleStatus}>
                {item.status === 'ativa' ? 'Pausar' : 'Reativar'}
              </Button>
              <Button icon={<Pencil className="h-4 w-4" />} onClick={openEditor}>
                Editar
              </Button>
              <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} aria-label="Excluir automação" onClick={() => setConfirmDelete(true)} />
            </>
          ) : (
            <PermissionLock>{edit.reason}</PermissionLock>
          )
        }
      />

      {running && <RunProgress />}

      {waiting.map((run) => (
        <ApprovalCard key={run.id} run={run} item={item} canDecide={edit.allowed} />
      ))}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Como funciona" />
            <dl className="px-5 py-3">
              <Detail label="Quando">
                {item.schedule}
                {item.status === 'ativa' && item.trigger.kind !== 'evento' && <span className="text-text-muted"> · próxima: {describeNextRun(item.trigger)}</span>}
              </Detail>
              <Detail label="Lê">
                {report ? (
                  <button className="text-left text-primary hover:underline" onClick={() => go({ name: 'report', id: report.id })}>
                    {report.title} · {report.code}
                  </button>
                ) : (
                  'Relatório indisponível'
                )}{' '}
                <span className="text-text-muted">(somente leitura)</span>
              </Detail>
              <Detail label="Agente">
                {agentDef ? (
                  <button className="text-left text-primary hover:underline" onClick={() => go({ name: 'agent', id: agentDef.id })}>
                    {agentDef.name}
                  </button>
                ) : (
                  'Sem agente'
                )}
                {agentDef?.status === 'pausado' && <span className="text-warning"> · pausado</span>}
              </Detail>
              <Detail label="Envia">
                {FORMAT_LABEL[item.format]} por {integration?.name ?? 'canal removido'}
              </Detail>
              <Detail label="Para">{joinList(item.recipientIds.map((rid) => userById(rid)?.name ?? 'Pessoa removida'))}</Detail>
              {agentDef && <Detail label="Aprovação">{APPROVAL_LABEL[agentDef.approval].label}</Detail>}
              {item.instructions && <Detail label="Instruções">{item.instructions}</Detail>}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Execuções" description={runs.length ? `${plural(runs.length, 'execução registrada', 'execuções registradas')}. O registro nunca é apagado.` : undefined} />
            {runs.length === 0 ? (
              <EmptyState icon={<Workflow className="h-5 w-5" />} title="Nunca executou" description={edit.allowed ? 'Use "Executar agora" para testar sem esperar o horário.' : undefined} />
            ) : (
              <ul className="divide-y divide-border">
                {runs.map((run) => (
                  <li key={run.id} className="flex gap-3 px-5 py-3">
                    <div className="w-36 shrink-0 space-y-1">
                      <RunStatusBadge status={run.status} />
                      <p className="text-xs text-text-subtle">{formatDateTime(run.at)}</p>
                    </div>
                    <div className="min-w-0 text-sm">
                      <p className="text-text">{run.summary}</p>
                      <p className="text-text-muted">{run.detail}</p>
                      <p className="mt-0.5 text-xs text-text-subtle">
                        {run.manual ? 'Executada à mão' : 'No horário'}
                        {run.rows > 0 && ` · ${plural(run.rows, 'linha lida', 'linhas lidas')}`}
                        {run.decidedBy && run.status !== 'aguardando' && ` · ${run.status === 'descartada' ? 'descartada' : 'aprovada'} por ${userById(run.decidedBy)?.name}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Verificação" description="Confere de novo a cada execução." />
          <div className="px-5 py-4">
            <IssueList issues={issues} emptyText="Tudo certo: agente, canal e permissões." />
            {item.status === 'erro' && (
              <Callout tone="danger" className="mt-3" title="Última execução falhou">
                Resolva o problema acima. Quando o canal voltar, a automação volta a ficar ativa.
              </Callout>
            )}
          </div>
        </Card>
      </div>

      {confirmDelete && (
        <Dialog
          open
          onClose={() => setConfirmDelete(false)}
          title={`Excluir "${item.name}"?`}
          description="A automação para de executar. O histórico de execuções e o registro da exclusão continuam guardados."
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  store.deleteAutomation(item.id);
                  toast({ message: `"${item.name}" excluída.` });
                  go({ name: 'automations' });
                }}
              >
                Excluir automação
              </Button>
            </>
          }
        />
      )}
    </Page>
  );
}

function RunProgress() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((s) => Math.min(s + 1, RUN_STEPS.length - 1)), 350);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <Card className="mb-4 px-5 py-3" aria-live="polite">
      <ol className="space-y-1.5 text-sm">
        {RUN_STEPS.map((label, i) => (
          <li key={label} className={i <= step ? 'flex items-center gap-2 text-text' : 'flex items-center gap-2 text-text-subtle'}>
            {i < step ? <Check className="h-3.5 w-3.5 text-success" /> : i === step ? <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> : <span className="h-3.5 w-3.5" />}
            {label}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function ApprovalCard({ run, item, canDecide }: { run: AutomationRun; item: Automation; canDecide: boolean }) {
  const { decideRun } = useStore();
  const toast = useToast();
  const [deciding, setDeciding] = useState<'aprovar' | 'descartar'>();

  const decide = async (approve: boolean) => {
    setDeciding(approve ? 'aprovar' : 'descartar');
    try {
      await decideRun(run.id, approve);
      toast({ message: approve ? `Envio de "${item.name}" aprovado e enviado.` : 'Envio descartado. Nada saiu.' });
    } catch (e) {
      toast({ message: (e as Error).message, tone: 'danger' });
      setDeciding(undefined);
    }
  };

  return (
    <div className="mb-4 rounded-lg border border-warning/25 bg-warning-soft px-5 py-4">
      <p className="text-sm font-semibold text-text">Envio esperando aprovação · preparado em {formatDateTime(run.at)}</p>
      <p className="mt-1 text-sm text-text-muted">Leia o que o agente vai enviar. Nada sai antes da sua decisão.</p>
      <blockquote className="mt-2 rounded-md border border-border bg-surface px-3 py-2 text-sm text-text">{run.detail}</blockquote>
      {canDecide ? (
        <div className="mt-3 flex gap-2">
          <Button variant="primary" size="sm" loading={deciding === 'aprovar'} disabled={!!deciding} onClick={() => decide(true)}>
            Aprovar e enviar
          </Button>
          <Button size="sm" loading={deciding === 'descartar'} disabled={!!deciding} onClick={() => decide(false)}>
            Descartar
          </Button>
        </div>
      ) : (
        <PermissionLock className="mt-2">Só quem criou a automação ou um consultor aprova o envio.</PermissionLock>
      )}
    </div>
  );
}
