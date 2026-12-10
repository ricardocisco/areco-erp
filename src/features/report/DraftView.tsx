/*
 * Revisão do rascunho. É aqui que a divisão de trabalho aparece:
 * o agente preencheu, a pessoa confere item a item e decide se salva, para quem
 * publica e se aceita mexer em algo que afeta outras pessoas.
 */
import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Plus, Sparkles, X } from 'lucide-react';
import { Badge, Button, Callout, Card, CardHeader, Checkbox, Dialog, Input, Label, useToast } from '../../design-system';
import { ENTITY, FIELDS, FILTERS, fieldById, filterById } from '../../data/catalog';
import type { DraftSpec, GroupId } from '../../data/types';
import { cn } from '../../lib/cn';
import { describeChange, othersAffected } from '../../lib/impact';
import { canCreateReport, canEditReport, canEditSharedQuery, canSeeField, canViewReport } from '../../lib/permissions';
import { scoreQueryAgainstDraft } from '../../lib/similarity';
import { useNav, type DraftSession } from '../../state/nav';
import { useStore } from '../../state/store';
import { AiMark, PermissionLock, SectionTitle } from '../shared/domain';
import { DependentsList, ImpactPanel, describe } from './ImpactPanel';
import { PreviewTable } from './PreviewTable';
import { PublishDialog } from './PublishDialog';
import { SqlView } from './SqlView';

export function DraftView({ draft }: { draft: DraftSession }) {
  const store = useStore();
  const { user } = store;
  const { go } = useNav();
  const toast = useToast();

  const [title, setTitle] = useState(draft.spec.title);
  const [titleFromAi, setTitleFromAi] = useState(draft.origin === 'agente');
  const [fieldIds, setFieldIds] = useState(draft.spec.fieldIds);
  const [filterIds, setFilterIds] = useState(draft.spec.filterIds);
  const [groupBy, setGroupBy] = useState(draft.spec.groupBy);
  const [aiFields, setAiFields] = useState(draft.aiFieldIds);
  const [aiFilters, setAiFilters] = useState(draft.aiFilterIds);

  const [saving, setSaving] = useState<null | 'draft' | 'copy' | 'update'>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [sharedOpen, setSharedOpen] = useState(false);
  const [sharedAck, setSharedAck] = useState(false);

  const entity = draft.spec.entity;
  const source = draft.sourceReportId ? store.reportById(draft.sourceReportId) : undefined;
  const sourceQuery = source ? store.queryById(source.queryId) : undefined;
  const others = source ? othersAffected(source.queryId, source.id, store.reports, store.automations) : { reports: [], automations: [] };
  const hasOthers = others.reports.length + others.automations.length > 0;

  const lockedIds = fieldIds.filter((id) => !canSeeField(user, fieldById(id)!).allowed);
  const visibleIds = fieldIds.filter((id) => !lockedIds.includes(id));
  const spec: DraftSpec = { title: title.trim(), entity, fieldIds: visibleIds, filterIds, groupBy: groupBy && visibleIds.includes(groupBy) ? groupBy : undefined };
  const pendingAi = aiFields.filter((id) => fieldIds.includes(id) && !lockedIds.includes(id)).length + aiFilters.filter((id) => filterIds.includes(id)).length + (titleFromAi ? 1 : 0);

  const change = sourceQuery ? describeChange(sourceQuery, spec) : undefined;
  const dirty =
    draft.mode === 'new' ||
    title.trim() !== draft.spec.title ||
    JSON.stringify([fieldIds, filterIds, groupBy]) !== JSON.stringify([draft.spec.fieldIds, draft.spec.filterIds, draft.spec.groupBy]);

  const createDecision = canCreateReport(user);
  const editDecision = source ? canEditReport(user, source) : { allowed: false };
  const sharedDecision = source ? canEditSharedQuery(user, { reports: [source, ...others.reports], automations: others.automations }) : { allowed: false };
  const invalid = !spec.title ? 'Dê um nome ao relatório.' : visibleIds.length === 0 ? 'Escolha ao menos um campo que você possa ver.' : null;

  // Em um rascunho novo, avisa se já existe algo muito parecido.
  const duplicate = useMemo(() => {
    if (draft.mode !== 'new') return undefined;
    return store.reports
      .filter((r) => r.status === 'publicado' && canViewReport(user, r))
      .map((r) => ({ report: r, ...scoreQueryAgainstDraft(store.queryById(r.queryId)!, spec) }))
      .filter((m) => m.score >= 0.75)
      .sort((a, b) => b.score - a.score)[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.mode, store.reports, user, JSON.stringify(spec)]);

  const leave = () => (source ? go({ name: 'report', id: source.id }) : go({ name: 'catalog' }));
  const touchField = (id: string) => setAiFields((list) => list.filter((x) => x !== id));
  const touchFilter = (id: string) => setAiFilters((list) => list.filter((x) => x !== id));
  const origin = draft.origin;
  const lockedNote = lockedIds.length
    ? `${lockedIds.map((id) => fieldById(id)!.label).join(' e ')} não entra${lockedIds.length > 1 ? 'm' : ''} no relatório porque você não tem acesso a ${lockedIds.length > 1 ? 'esses dados' : 'esse dado'}.`
    : undefined;

  async function run(kind: 'draft' | 'copy' | 'update', action: () => Promise<void>) {
    setSaving(kind);
    setSaveError(null);
    try {
      await action();
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(null);
    }
  }

  const saveDraft = () =>
    run('draft', async () => {
      const { report, undo } = await store.createReport({ spec, publish: false, visibleTo: [], origin });
      toast({ message: 'Rascunho salvo. Só você vê este relatório.', onUndo: () => { store.undo(undo); go({ name: 'catalog' }); } });
      go({ name: 'report', id: report.id });
    });

  const saveCopy = () =>
    run('copy', async () => {
      const { report, undo } = await store.createReport({ spec, publish: false, visibleTo: [], origin, copiedFrom: source });
      toast({ message: 'Cópia salva como rascunho seu. O original não mudou.', onUndo: () => { store.undo(undo); go({ name: 'report', id: source!.id }); } });
      go({ name: 'report', id: report.id });
    });

  const saveUpdate = () =>
    run('update', async () => {
      const token = await store.updateReport(source!.id, spec, origin);
      setSharedOpen(false);
      toast({ message: hasOthers ? `Consulta alterada. ${describe(others)} também mudaram.` : 'Alterações salvas.', onUndo: () => store.undo(token) });
      go({ name: 'report', id: source!.id });
    });

  const publish = async (groups: GroupId[]) => {
    const { report, undo } = await store.createReport({ spec, publish: true, visibleTo: groups, origin });
    setPublishOpen(false);
    toast({ message: `"${report.title}" publicado.`, onUndo: () => { store.undo(undo); go({ name: 'catalog' }); } });
    go({ name: 'report', id: report.id });
  };

  const availableFields = FIELDS.filter((f) => f.entity === entity && !fieldIds.includes(f.id));
  const availableFilters = FILTERS.filter((f) => f.entity === entity && !filterIds.includes(f.id));

  return (
    <div className="mx-auto max-w-6xl px-6 pb-40 pt-5">
      <button onClick={() => (dirty ? setDiscardOpen(true) : leave())} className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
        <ArrowLeft className="h-4 w-4" /> {source ? 'Voltar ao relatório' : 'Voltar ao catálogo'}
      </button>

      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-text-muted">
            {draft.mode === 'new' ? 'Novo relatório' : `Ajustando "${source?.title}"`} · {ENTITY[entity].label}
          </p>
          <h1 className="text-2xl font-semibold text-text">Revise antes de salvar</h1>
        </div>
        <Badge tone="warning">Nada foi salvo ainda</Badge>
      </div>

      {origin === 'agente' && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-ai-border bg-ai-soft px-4 py-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-ai" />
          <div className="flex-1 text-sm">
            <p className="text-text">
              O agente montou este rascunho {draft.prompt ? <>a partir de <q className="font-medium">{draft.prompt}</q></> : 'a partir do seu pedido'}.
            </p>
            <p className="text-text-muted">
              {pendingAi > 0
                ? `Itens marcados com ✦ ainda não foram revisados por você (${pendingAi}). Confirme, troque ou remova.`
                : 'Você revisou todas as sugestões.'}
            </p>
          </div>
          {pendingAi > 0 && (
            <Button
              size="sm"
              variant="secondary"
              icon={<Check className="h-3.5 w-3.5" />}
              onClick={() => {
                setAiFields([]);
                setAiFilters([]);
                setTitleFromAi(false);
              }}
            >
              Aceitar todas
            </Button>
          )}
        </div>
      )}

      {duplicate && (
        <Callout
          tone="warning"
          className="mb-5"
          title={`Já existe um relatório parecido: "${duplicate.report.title}"`}
          action={
            <Button size="sm" onClick={() => go({ name: 'report', id: duplicate.report.id })}>
              Abrir o existente
            </Button>
          }
        >
          Ele cobre cerca de {Math.round(duplicate.score * 100)}% do que este rascunho pede
          {duplicate.missing.length ? ` (falta ${duplicate.missing.join(', ')})` : ''}. Usar o existente evita números divergentes.
        </Callout>
      )}

      {!createDecision.allowed && (
        <Callout tone="warning" className="mb-5" title="Você pode ver este rascunho, mas não salvá-lo">
          {createDecision.reason}
        </Callout>
      )}

      <Card className="mb-5">
        <div className="space-y-5 p-5">
          <div>
            <Label htmlFor="title" hint={titleFromAi ? '✦ sugerido pelo agente' : undefined}>
              Nome do relatório
            </Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleFromAi(false);
              }}
              className={cn(titleFromAi && 'border-ai-border bg-ai-soft/40')}
            />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <section>
              <SectionTitle aside={<span className="text-xs text-text-subtle">{visibleIds.length} campos</span>}>O que o relatório mostra</SectionTitle>
              <ul className="space-y-1.5">
                {fieldIds.map((id) => {
                  const f = fieldById(id)!;
                  const locked = lockedIds.includes(id);
                  const ai = aiFields.includes(id) && !locked;
                  return (
                    <li
                      key={id}
                      className={cn(
                        'flex items-start gap-2 rounded-md border px-3 py-2',
                        locked ? 'border-dashed border-border-strong bg-surface-muted/60' : ai ? 'border-ai-border bg-ai-soft/50' : 'border-border',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className={cn('flex items-center gap-1.5 text-base font-medium', locked ? 'text-text-subtle line-through' : 'text-text')}>
                          {ai && <AiMark />}
                          {f.label}
                          {groupBy === id && !locked && <Badge tone="primary">agrupa</Badge>}
                        </p>
                        {locked ? (
                          <PermissionLock>{canSeeField(user, f).reason} Não entra na prévia nem no relatório salvo.</PermissionLock>
                        ) : (
                          <p className="text-sm text-text-muted">{f.description}</p>
                        )}
                      </div>
                      {ai && (
                        <button onClick={() => touchField(id)} className="rounded-sm p-1 text-ai hover:bg-ai-soft" aria-label={`Confirmar ${f.label}`} title="Confirmar">
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setFieldIds((list) => list.filter((x) => x !== id));
                          touchField(id);
                          if (groupBy === id) setGroupBy(undefined);
                        }}
                        className="rounded-sm p-1 text-text-subtle hover:bg-surface-muted hover:text-danger"
                        aria-label={`Remover ${f.label}`}
                        title="Remover"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {availableFields.length > 0 && (
                <AddSelect
                  label="Adicionar campo"
                  options={availableFields.map((f) => {
                    const d = canSeeField(user, f);
                    return { id: f.id, label: d.allowed ? f.label : `${f.label} (sem acesso)`, disabled: !d.allowed };
                  })}
                  onAdd={(id) => setFieldIds((list) => [...list, id])}
                />
              )}
            </section>

            <section className="space-y-5">
              <div>
                <SectionTitle>Regras (filtros)</SectionTitle>
                {filterIds.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-text-muted">Sem filtros: todos os registros entram.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {filterIds.map((id) => {
                      const ai = aiFilters.includes(id);
                      return (
                        <li key={id} className={cn('flex items-center gap-2 rounded-md border px-3 py-2', ai ? 'border-ai-border bg-ai-soft/50' : 'border-border')}>
                          {ai && <AiMark />}
                          <span className="flex-1 text-base text-text">{filterById(id)?.label}</span>
                          {ai && (
                            <button onClick={() => touchFilter(id)} className="rounded-sm p-1 text-ai hover:bg-ai-soft" aria-label="Confirmar filtro" title="Confirmar">
                              <Check className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setFilterIds((list) => list.filter((x) => x !== id));
                              touchFilter(id);
                            }}
                            className="rounded-sm p-1 text-text-subtle hover:bg-surface-muted hover:text-danger"
                            aria-label="Remover filtro"
                            title="Remover"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {availableFilters.length > 0 && (
                  <AddSelect label="Adicionar regra" options={availableFilters.map((f) => ({ id: f.id, label: f.label }))} onAdd={(id) => setFilterIds((list) => [...list, id])} />
                )}
              </div>

              <div>
                <SectionTitle>Agrupar por</SectionTitle>
                <select
                  value={groupBy ?? ''}
                  onChange={(e) => setGroupBy(e.target.value || undefined)}
                  className="h-9 w-full rounded-md border border-border-strong bg-surface px-2 text-base text-text focus:border-primary focus:outline-none"
                  aria-label="Agrupar por"
                >
                  <option value="">Sem agrupamento</option>
                  {visibleIds.map((id) => (
                    <option key={id} value={id}>
                      {fieldById(id)?.label}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          </div>
        </div>
      </Card>

      <Card className="mb-5">
        <CardHeader title="Prévia" description="Amostra fictícia, até 20 linhas. Nada é consultado no banco da empresa." />
        <PreviewTable spec={spec} fieldIds={visibleIds} />
      </Card>

      <div className="mb-5">
        <SqlView spec={spec} fieldIds={visibleIds} />
      </div>

      <div className="mb-5">
        <SectionTitle>Impacto</SectionTitle>
        {draft.mode === 'edit' && change && !change.changed ? (
          <Callout tone="info" title="Nenhuma alteração ainda">Mude campos, regras ou agrupamento para ver o impacto.</Callout>
        ) : (
          <ImpactPanel others={others} mode={draft.mode} />
        )}
      </div>

      {/* Barra de ações fixa: sempre mostra o que vai acontecer ao clicar. */}
      <div className="fixed bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur" style={{ left: 'var(--sidebar-width)', right: 'var(--agent-width, 0px)' }}>
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-2.5">
          {saveError && (
            <Callout tone="danger" title="Não foi possível salvar">
              {saveError}
            </Callout>
          )}
          <div className="flex items-center gap-2">
            <p className="mr-auto text-sm text-text-muted">{invalid ?? footerHint(draft.mode, hasOthers, editDecision.allowed)}</p>
            <Button variant="ghost" onClick={() => (dirty ? setDiscardOpen(true) : leave())}>
              Descartar
            </Button>
            {draft.mode === 'new' ? (
              <>
                <Button onClick={saveDraft} loading={saving === 'draft'} disabled={!!invalid || !createDecision.allowed}>
                  {saveError && saving === null ? 'Tentar de novo' : 'Salvar só para mim'}
                </Button>
                <Button variant="primary" onClick={() => setPublishOpen(true)} disabled={!!invalid || !createDecision.allowed}>
                  Publicar…
                </Button>
              </>
            ) : (
              <>
                {editDecision.allowed && hasOthers && (
                  <Button
                    onClick={() => setSharedOpen(true)}
                    disabled={!!invalid || !change?.changed || !sharedDecision.allowed}
                    title={sharedDecision.allowed ? undefined : sharedDecision.reason}
                  >
                    Alterar o original…
                  </Button>
                )}
                {editDecision.allowed && !hasOthers ? (
                  <Button variant="primary" onClick={saveUpdate} loading={saving === 'update'} disabled={!!invalid || !change?.changed}>
                    Salvar alterações
                  </Button>
                ) : (
                  <Button variant="primary" onClick={saveCopy} loading={saving === 'copy'} disabled={!!invalid || !createDecision.allowed}>
                    Salvar como cópia minha
                  </Button>
                )}
              </>
            )}
          </div>
          {draft.mode === 'edit' && hasOthers && !sharedDecision.allowed && editDecision.allowed && (
            <PermissionLock className="justify-end">{sharedDecision.reason}</PermissionLock>
          )}
          {draft.mode === 'edit' && !editDecision.allowed && 'reason' in editDecision && (
            <PermissionLock className="justify-end">{editDecision.reason}</PermissionLock>
          )}
        </div>
      </div>

      <PublishDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        user={user}
        title={spec.title}
        fromAgent={origin === 'agente'}
        lockedNote={lockedNote}
        onConfirm={publish}
      />

      <Dialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Descartar este rascunho?"
        description="Nada foi salvo ainda. O que você ajustou aqui será perdido."
        footer={
          <>
            <Button onClick={() => setDiscardOpen(false)}>Continuar revisando</Button>
            <Button variant="danger" onClick={leave}>
              Descartar
            </Button>
          </>
        }
      />

      <Dialog
        open={sharedOpen}
        onClose={() => {
          setSharedOpen(false);
          setSharedAck(false);
        }}
        title="Alterar a consulta compartilhada?"
        description={`Esta mudança vale para "${source?.title}" e também para ${describe(others)}.`}
        footer={
          <>
            <Button onClick={() => setSharedOpen(false)}>Cancelar</Button>
            <Button variant="danger" onClick={saveUpdate} loading={saving === 'update'} disabled={!sharedAck}>
              {saveError ? 'Tentar de novo' : 'Alterar todos'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {change && (
            <div className="text-sm">
              <p className="font-medium text-text">O que muda</p>
              <ul className="mt-1 list-inside list-disc text-text-muted">
                {change.added.map((id) => <li key={id}>Entra o campo "{fieldById(id)?.label}"</li>)}
                {change.removed.map((id) => <li key={id}>Sai o campo "{fieldById(id)?.label}"</li>)}
                {change.filtersAdded.map((id) => <li key={id}>Nova regra: {filterById(id)?.label}</li>)}
                {change.filtersRemoved.map((id) => <li key={id}>Sai a regra: {filterById(id)?.label}</li>)}
                {change.groupChanged && <li>Muda o agrupamento</li>}
              </ul>
            </div>
          )}
          <div className="text-sm">
            <p className="font-medium text-text">Quem será afetado</p>
            <DependentsList dependents={others} />
          </div>
          <Checkbox checked={sharedAck} onChange={setSharedAck} label="Entendo que todos esses itens vão mudar" description="A alteração fica no histórico de cada relatório e pode ser desfeita." />
          {saveError && <Callout tone="danger">{saveError}</Callout>}
        </div>
      </Dialog>
    </div>
  );
}

function footerHint(mode: 'new' | 'edit', hasOthers: boolean, canEdit: boolean) {
  if (mode === 'new') return 'Salvar só para mim não mostra o relatório a ninguém. Publicar pede confirmação.';
  if (!canEdit) return 'Uma cópia sua não muda o original.';
  if (hasOthers) return 'A cópia não afeta ninguém. Alterar o original afeta outros relatórios.';
  return 'Só este relatório muda. Dá para desfazer pelo histórico.';
}

function AddSelect({ label, options, onAdd }: { label: string; options: Array<{ id: string; label: string; disabled?: boolean }>; onAdd: (id: string) => void }) {
  return (
    <div className="mt-2 flex items-center gap-2">
      <Plus className="h-4 w-4 text-text-subtle" aria-hidden />
      <select
        value=""
        onChange={(e) => e.target.value && onAdd(e.target.value)}
        className="h-8 flex-1 rounded-md border border-dashed border-border-strong bg-surface px-2 text-sm text-text-muted hover:border-text-subtle focus:border-primary focus:outline-none"
        aria-label={label}
      >
        <option value="">{label}…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
