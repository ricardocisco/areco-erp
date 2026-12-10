import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, BadgeCheck, Download, Lock, MoreHorizontal, Pencil, Sparkles } from 'lucide-react';
import { Badge, Button, Callout, Card, CardHeader, EmptyState, Popover, Tabs, useToast } from '../../design-system';
import { ENTITY, GROUP_LABEL, fieldById, filterById } from '../../data/catalog';
import { userById } from '../../data/seed';
import type { GroupId } from '../../data/types';
import { formatDateTime } from '../../lib/format';
import { othersAffected } from '../../lib/impact';
import { canArchive, canCreateReport, canEditReport, canMarkOfficial, canSeeField, canViewReport } from '../../lib/permissions';
import { findSimilarReports } from '../../lib/similarity';
import { nextDraftKey, useNav, type ReportTab } from '../../state/nav';
import { useStore } from '../../state/store';
import { useAgent } from '../agent/AgentContext';
import { AuditTimeline } from '../audit/AuditTimeline';
import { Avatar, PermissionLock, ReportBadges, SectionTitle } from '../shared/domain';
import { GroupPicker } from './GroupPicker';
import { ImpactPanel } from './ImpactPanel';
import { PreviewTable } from './PreviewTable';
import { PublishDialog } from './PublishDialog';
import { SqlView } from './SqlView';
import { ReportExportDialog } from './ReportExportDialog';
import { ExportLog } from '../data/ExportLog';

export function ReportView({ id, tab: initialTab = 'visao' }: { id: string; tab?: ReportTab }) {
  const store = useStore();
  const { user } = store;
  const { go } = useNav();
  const agent = useAgent();
  const toast = useToast();
  const [tab, setTab] = useState<ReportTab>(initialTab);
  const [publishOpen, setPublishOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => setTab(initialTab), [id, initialTab]);

  const report = store.reportById(id);
  if (!report || !canViewReport(user, report)) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10">
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="Você não tem acesso a este relatório"
          description="Ele é restrito a outros grupos. Se precisar dele, peça a um consultor."
          action={<Button onClick={() => go({ name: 'catalog' })}>Voltar ao catálogo</Button>}
        />
      </div>
    );
  }

  const query = store.queryById(report.queryId)!;
  const others = othersAffected(query.id, report.id, store.reports, store.automations);
  const similar = findSimilarReports(report, store.reports.filter((r) => canViewReport(user, r)));
  const visibleFieldIds = query.fieldIds.filter((fid) => canSeeField(user, fieldById(fid)!).allowed);
  const hiddenFields = query.fieldIds.filter((fid) => !visibleFieldIds.includes(fid)).map((fid) => fieldById(fid)!.label);
  const spec = { title: report.title, entity: query.entity, fieldIds: visibleFieldIds, filterIds: query.filterIds, groupBy: query.groupBy };
  const edit = canEditReport(user, report);
  const create = canCreateReport(user);
  const official = canMarkOfficial(user);
  const archive = canArchive(user, report);
  const auditCount = store.audit.filter((a) => a.reportId === id).length;

  const startAdjust = () =>
    go({
      name: 'draft',
      draft: {
        key: nextDraftKey(),
        mode: 'edit',
        sourceReportId: report.id,
        spec: { title: report.title, entity: query.entity, fieldIds: query.fieldIds, filterIds: query.filterIds, groupBy: query.groupBy },
        origin: 'manual',
        aiFieldIds: [],
        aiFilterIds: [],
      },
    });

  const adjustAllowed = edit.allowed || create.allowed;

  return (
    <div className="mx-auto max-w-6xl px-6 py-5">
      <header className="mb-5 flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-text">{report.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
            <ReportBadges report={report} />
            <span>Código {report.code}</span>
            <span className="flex items-center gap-1.5">
              <Avatar userId={report.ownerId} /> {report.ownerId === user.id ? 'Você' : userById(report.ownerId)?.name}
            </span>
            <span>Atualizado em {formatDateTime(report.updatedAt)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" icon={<Sparkles className="h-4 w-4 text-ai" />} onClick={() => agent.explain(report.id)}>
            Explicar
          </Button>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => setExportOpen(true)} disabled={visibleFieldIds.length === 0}>
            Exportar
          </Button>
          <Button
            variant="primary"
            icon={<Pencil className="h-4 w-4" />}
            onClick={startAdjust}
            disabled={!adjustAllowed || report.status === 'arquivado'}
            title={adjustAllowed ? undefined : edit.reason}
          >
            Ajustar
          </Button>
          <Popover
            width="w-64"
            trigger={({ toggle, open }) => (
              <Button variant="ghost" onClick={toggle} aria-expanded={open} aria-label="Mais ações" icon={<MoreHorizontal className="h-4 w-4" />} />
            )}
          >
            {(close) => (
              <div className="space-y-0.5">
                <MenuItem
                  icon={<BadgeCheck className="h-4 w-4" />}
                  disabledReason={official.reason}
                  onClick={() => {
                    const token = store.toggleOfficial(report.id);
                    close();
                    toast({ message: report.official ? 'Selo oficial removido.' : 'Marcado como oficial.', onUndo: () => store.undo(token) });
                  }}
                >
                  {report.official ? 'Remover selo oficial' : 'Marcar como oficial'}
                </MenuItem>
                <MenuItem
                  icon={report.status === 'arquivado' ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  disabledReason={archive.reason}
                  onClick={() => {
                    const wasArchived = report.status === 'arquivado';
                    const token = store.archive(report.id);
                    close();
                    toast({ message: wasArchived ? 'Relatório tirado do arquivo.' : 'Relatório arquivado. Ninguém mais o vê no catálogo.', onUndo: () => store.undo(token) });
                  }}
                >
                  {report.status === 'arquivado' ? 'Tirar do arquivo' : 'Arquivar'}
                </MenuItem>
              </div>
            )}
          </Popover>
        </div>
      </header>

      {report.status === 'rascunho' && (
        <Callout
          tone="warning"
          className="mb-5"
          title="Rascunho pessoal: só você vê este relatório"
          action={
            edit.allowed && (
              <Button size="sm" variant="primary" onClick={() => setPublishOpen(true)}>
                Publicar…
              </Button>
            )
          }
        >
          Publique quando quiser que outras pessoas usem.
        </Callout>
      )}
      {report.status === 'arquivado' && (
        <Callout tone="info" className="mb-5" title="Relatório arquivado">
          Não aparece no catálogo de ninguém. O histórico continua completo.
        </Callout>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'visao', label: 'Visão geral' },
          { id: 'previa', label: 'Prévia' },
          { id: 'dependencias', label: 'Quem mais usa', count: others.reports.length + others.automations.length },
          { id: 'acesso', label: 'Acesso' },
          { id: 'historico', label: 'Histórico', count: auditCount },
        ]}
      />

      <div className="pt-5">
        {tab === 'visao' && (
          <div className="grid gap-5 md:grid-cols-[1fr_300px]">
            <Card>
              <CardHeader title="O que este relatório mostra" description={`${ENTITY[query.entity].label}, em linguagem de negócio.`} />
              <div className="space-y-5 p-5">
                <div>
                  <SectionTitle>Campos</SectionTitle>
                  <ul className="space-y-1.5">
                    {visibleFieldIds.map((fid) => {
                      const f = fieldById(fid)!;
                      return (
                        <li key={fid} className="text-base">
                          <span className="font-medium text-text">{f.label}</span>
                          <span className="text-text-muted"> · {f.description}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {hiddenFields.length > 0 && (
                    <PermissionLock className="mt-2">
                      {hiddenFields.join(' e ')} {hiddenFields.length > 1 ? 'estão ocultos' : 'está oculto'} para você por permissão.
                    </PermissionLock>
                  )}
                </div>
                <div>
                  <SectionTitle>Regras</SectionTitle>
                  {query.filterIds.length ? (
                    <ul className="list-inside list-disc text-base text-text">
                      {query.filterIds.map((fid) => (
                        <li key={fid}>{filterById(fid)?.label}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-base text-text-muted">Sem filtros: mostra todos os registros.</p>
                  )}
                </div>
                {query.groupBy && (
                  <div>
                    <SectionTitle>Agrupamento</SectionTitle>
                    <p className="text-base text-text">Por {fieldById(query.groupBy)?.label.toLowerCase()}</p>
                  </div>
                )}
              </div>
            </Card>
            <div className="space-y-4">
              <Card className="p-4">
                <p className="text-sm font-medium text-text">Ficou alguma dúvida?</p>
                <p className="mt-1 text-sm text-text-muted">O agente explica para que serve, de onde vêm os dados e quem mais depende dele.</p>
                <Button className="mt-3 w-full" variant="ai" size="sm" icon={<Sparkles className="h-4 w-4" />} onClick={() => agent.explain(report.id)}>
                  Explicar com o agente
                </Button>
              </Card>
              {similar.length > 0 && (
                <Callout tone="warning" title={`${similar.length} relatório${similar.length > 1 ? 's' : ''} parecido${similar.length > 1 ? 's' : ''}`}>
                  <ul className="mt-1 space-y-1">
                    {similar.map((s) => (
                      <li key={s.id}>
                        <button className="text-left text-text underline-offset-2 hover:underline" onClick={() => go({ name: 'report', id: s.id })}>
                          {s.title}
                        </button>{' '}
                        {s.official && <Badge tone="success">Oficial</Badge>}
                      </li>
                    ))}
                  </ul>
                </Callout>
              )}
            </div>
          </div>
        )}

        {tab === 'previa' && (
          <div className="space-y-4">
            <Card>
              <CardHeader title="Prévia" description="Amostra fictícia, até 20 linhas." />
              <PreviewTable spec={spec} fieldIds={visibleFieldIds} />
            </Card>
            <SqlView spec={spec} fieldIds={visibleFieldIds} />
            <ExportLog reportId={report.id} />
          </div>
        )}

        {exportOpen && <ReportExportDialog report={report} spec={spec} hiddenFields={hiddenFields} onClose={() => setExportOpen(false)} />}

        {tab === 'dependencias' && (
          <Card className="p-5">
            <p className="mb-3 text-base text-text-muted">
              Este relatório usa a consulta <strong className="font-medium text-text">"{query.name}"</strong> (código {query.code}).
            </p>
            <ImpactPanel others={others} mode="edit" />
          </Card>
        )}

        {tab === 'acesso' && <AccessTab reportId={report.id} visibleTo={report.visibleTo} canEdit={edit.allowed} reason={edit.reason} isDraft={report.status === 'rascunho'} />}

        {tab === 'historico' && (
          <Card className="p-5">
            <AuditTimeline reportId={report.id} canRestore={edit.allowed} />
          </Card>
        )}
      </div>

      <PublishDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        user={user}
        title={report.title}
        fromAgent={store.audit.some((a) => a.reportId === report.id && a.origin === 'agente')}
        onConfirm={async (groups) => {
          const token = await store.setAccess(report.id, groups, true);
          setPublishOpen(false);
          toast({ message: `"${report.title}" publicado.`, onUndo: () => store.undo(token) });
        }}
      />
    </div>
  );
}

function AccessTab({ reportId, visibleTo, canEdit, reason, isDraft }: { reportId: string; visibleTo: GroupId[]; canEdit: boolean; reason?: string; isDraft: boolean }) {
  const store = useStore();
  const toast = useToast();
  const [groups, setGroups] = useState(visibleTo);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setGroups(visibleTo), [visibleTo]);
  const dirty = JSON.stringify([...groups].sort()) !== JSON.stringify([...visibleTo].sort());

  if (isDraft) {
    return (
      <Card className="p-5">
        <p className="text-base text-text-muted">Rascunho pessoal: só você vê. Ao publicar, você escolhe os grupos.</p>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <SectionTitle>Quem pode ver</SectionTitle>
      {canEdit ? (
        <div className="max-w-md space-y-4">
          <GroupPicker user={store.user} value={groups} onChange={setGroups} />
          {error && <Callout tone="danger" title="Não foi salvo">{error}</Callout>}
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={!dirty || groups.length === 0}
              loading={saving}
              onClick={async () => {
                setSaving(true);
                setError(null);
                try {
                  const token = await store.setAccess(reportId, groups);
                  toast({ message: 'Acesso atualizado.', onUndo: () => store.undo(token) });
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {error ? 'Tentar de novo' : 'Salvar acesso'}
            </Button>
            {dirty && <Button onClick={() => setGroups(visibleTo)}>Cancelar</Button>}
          </div>
        </div>
      ) : (
        <>
          <ul className="mb-3 flex flex-wrap gap-2">
            {visibleTo.map((g) => (
              <Badge key={g}>{GROUP_LABEL[g]}</Badge>
            ))}
          </ul>
          <PermissionLock>{reason}</PermissionLock>
        </>
      )}
    </Card>
  );
}

function MenuItem({ icon, children, onClick, disabledReason }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; disabledReason?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={!!disabledReason}
      className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-base text-text hover:bg-surface-muted disabled:cursor-not-allowed disabled:hover:bg-transparent"
    >
      <span className={disabledReason ? 'text-text-subtle' : 'text-text-muted'}>{icon}</span>
      <span className="min-w-0">
        <span className={disabledReason ? 'text-text-subtle' : ''}>{children}</span>
        {disabledReason && <span className="block text-xs text-text-subtle">{disabledReason}</span>}
      </span>
    </button>
  );
}
