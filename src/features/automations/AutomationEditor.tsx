import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Lock, Sparkles } from 'lucide-react';
import { Button, Callout, Card, CardHeader, Checkbox, EmptyState, Input, Label, Segmented, Textarea, useToast } from '../../design-system';
import { MODULE_LABEL } from '../../data/catalog';
import type { AutomationEvent, DeliveryFormat, IntegrationId, ModuleId, Trigger, Weekday } from '../../data/types';
import {
  EVENT_LABEL,
  FORMAT_LABEL,
  WEEKDAY_LABEL,
  checkAutomation,
  describeNextRun,
  describeTrigger,
  hasBlockingIssue,
  previewRun,
  suggestAgent,
  suggestName,
  type AutomationDraft,
} from '../../lib/automation';
import { canCreateAutomation, canEditAutomation, canViewReport } from '../../lib/permissions';
import { useNav, type AutomationEditSession } from '../../state/nav';
import { useStore } from '../../state/store';
import { RequestAccessButton } from '../permissions/RequestAccessDialog';
import { IssueList, Page, PageHeader, SelectField, joinList } from '../platform/shared';
import { AiMark } from '../shared/domain';

const MODULES: ModuleId[] = ['comercial', 'financeiro', 'estoque'];
const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const EVENTS = Object.keys(EVENT_LABEL) as AutomationEvent[];

const defaultTrigger = (kind: Trigger['kind'], current: Trigger): Trigger => {
  const time = current.kind === 'evento' ? '08:00' : current.time;
  if (kind === 'diaria') return { kind, time };
  if (kind === 'semanal') return { kind, weekday: 1, time };
  if (kind === 'mensal') return { kind, day: 1, time };
  return { kind: 'evento', event: 'titulos_vencidos' };
};

export function AutomationEditor({ session }: { session: AutomationEditSession }) {
  const store = useStore();
  const { go } = useNav();
  const toast = useToast();
  const [draft, setDraft] = useState<AutomationDraft>(session.draft);
  const [aiKeys, setAiKeys] = useState(session.aiKeys);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const existing = draft.id ? store.automations.find((a) => a.id === draft.id) : undefined;
  const owner = existing ? store.people.find((p) => p.id === existing.ownerId) ?? store.user : store.user;
  const decision = existing ? canEditAutomation(store.user, existing) : canCreateAutomation(store.user);

  const issues = useMemo(
    () => checkAutomation(draft, { owner, people: store.people, agents: store.agents, integrations: store.integrations, reports: store.reports, queries: store.queries }),
    [draft, owner, store.people, store.agents, store.integrations, store.reports, store.queries],
  );

  const report = store.reportById(draft.reportId);
  const integration = store.integrations.find((i) => i.id === draft.integrationId);
  const agentDef = store.agents.find((a) => a.id === draft.agentId);
  const reportOptions = store.reports
    .filter((r) => r.status === 'publicado' && canViewReport(owner, r))
    .sort((a, b) => Number(b.official) - Number(a.official) || a.title.localeCompare(b.title, 'pt-BR'));
  const automationAgents = store.agents.filter((a) => !a.builtin);

  const touch = (key: keyof AutomationDraft) => setAiKeys((keys) => keys.filter((k) => k !== key));
  const patch = (change: Partial<AutomationDraft>) => {
    (Object.keys(change) as Array<keyof AutomationDraft>).forEach(touch);
    setDraft((d) => ({ ...d, ...change }));
  };
  const mark = (key: keyof AutomationDraft) => (aiKeys.includes(key) ? <AiMark /> : null);

  const chooseReport = (reportId: string) => {
    const next = store.reportById(reportId);
    const change: Partial<AutomationDraft> = { reportId };
    if (next && (!agentDef || !agentDef.modules.includes(next.module))) {
      const suggestion = suggestAgent(next, store.agents, draft.integrationId);
      if (suggestion) change.agentId = suggestion.id;
    }
    if (!draft.name.trim()) change.name = suggestName(next, draft.trigger);
    patch(change);
  };

  const backTo = () => (existing ? go({ name: 'automation', id: existing.id }) : go({ name: 'automations' }));

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const saved = await store.saveAutomation(draft);
      toast({
        message: existing ? `"${saved.name}" atualizada.` : `"${saved.name}" ativada. ${saved.trigger.kind === 'evento' ? 'Ela roda quando o evento acontecer.' : `Próxima execução: ${describeNextRun(saved.trigger)}.`}`,
      });
      go({ name: 'automation', id: saved.id });
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  if (!decision.allowed) {
    return (
      <Page narrow>
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title={existing ? 'Você não pode alterar esta automação' : 'Você não pode criar automações'}
          description={decision.reason}
          action={existing ? <Button onClick={backTo}>Voltar</Button> : <RequestAccessButton capability="criar_automacoes" size="md" />}
        />
      </Page>
    );
  }

  const blocking = hasBlockingIssue(issues);
  const preview = report && integration && report.status === 'publicado' ? previewRun(draft, report, integration) : undefined;

  return (
    <Page>
      <button onClick={backTo} className="mb-3 inline-flex items-center gap-1 text-sm text-text-muted hover:text-primary">
        <ArrowLeft className="h-3.5 w-3.5" /> {existing ? existing.name : 'Automações'}
      </button>
      <PageHeader
        title={existing ? 'Editar automação' : 'Nova automação'}
        description="Escolha o que enviar, quando, qual agente faz e quem recebe. A verificação ao lado diz o que impede ativar, antes de você salvar."
      />

      {draft.origin === 'agente' && !existing && (
        <div className="mb-4 rounded-lg border border-ai-border bg-ai-soft/60 px-4 py-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold text-ai">
            <Sparkles className="h-4 w-4" aria-hidden /> Rascunho do agente. Nada foi ativado.
          </p>
          {session.prompt && <p className="mt-1 text-text">"{session.prompt}"</p>}
          {session.assumptions.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-text-muted">
              {session.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 text-text-muted">Os campos marcados com ✦ foram preenchidos pelo agente. Ao mudar um campo, a marca some.</p>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="O que enviar" />
            <div className="grid gap-4 px-5 py-4">
              <Field label="Relatório" htmlFor="auto-report" ai={mark('reportId')} hint="(só relatórios publicados que você vê)">
                <SelectField id="auto-report" value={draft.reportId} onChange={chooseReport}>
                  <option value="">Escolha um relatório</option>
                  {MODULES.map((module) => {
                    const options = reportOptions.filter((r) => r.module === module);
                    if (options.length === 0) return null;
                    return (
                      <optgroup key={module} label={MODULE_LABEL[module]}>
                        {options.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title} · {r.code}
                            {r.official ? ' (oficial)' : ''}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </SelectField>
              </Field>
              <Field label="Formato" ai={mark('format')}>
                <Segmented<DeliveryFormat>
                  label="Formato"
                  value={draft.format}
                  onChange={(format) => patch({ format })}
                  options={[
                    { id: 'resumo', label: FORMAT_LABEL.resumo },
                    { id: 'resumo_planilha', label: FORMAT_LABEL.resumo_planilha },
                  ]}
                />
              </Field>
              <Field label="Nome da automação" htmlFor="auto-name" ai={mark('name')}>
                <Input id="auto-name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Ex.: Fechamento do mês para a diretoria" />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Quando" />
            <div className="space-y-4 px-5 py-4">
              <Field label="Frequência" ai={mark('trigger')}>
                <Segmented<Trigger['kind']>
                  label="Frequência"
                  value={draft.trigger.kind}
                  onChange={(kind) => patch({ trigger: defaultTrigger(kind, draft.trigger) })}
                  options={[
                    { id: 'diaria', label: 'Todo dia' },
                    { id: 'semanal', label: 'Toda semana' },
                    { id: 'mensal', label: 'Todo mês' },
                    { id: 'evento', label: 'Quando algo acontecer' },
                  ]}
                />
              </Field>
              <TriggerFields trigger={draft.trigger} onChange={(trigger) => patch({ trigger })} />
              <p className="text-sm text-text-muted">
                {describeTrigger(draft.trigger)}
                {draft.trigger.kind !== 'evento' && ` · próxima: ${describeNextRun(draft.trigger)}`}
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Quem faz e por onde" description="O agente lê o relatório em modo somente leitura e entrega pelo canal escolhido." />
            <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
              <Field label="Agente" htmlFor="auto-agent" ai={mark('agentId')}>
                <SelectField id="auto-agent" value={draft.agentId} onChange={(agentId) => patch({ agentId })}>
                  <option value="">Escolha um agente</option>
                  {automationAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.status === 'pausado' ? ' (pausado)' : ''} · lê {joinList(a.modules.map((m) => MODULE_LABEL[m]))}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Canal" htmlFor="auto-channel" ai={mark('integrationId')}>
                <SelectField id="auto-channel" value={draft.integrationId} onChange={(id) => patch({ integrationId: id as IntegrationId })}>
                  {store.integrations.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                      {i.status === 'conectada' ? '' : i.status === 'erro' ? ' (com erro)' : ' (desconectado)'}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <div className="md:col-span-2">
                <Field label="Instruções para este envio" htmlFor="auto-instructions" hint="(opcional)">
                  <Textarea
                    id="auto-instructions"
                    rows={2}
                    value={draft.instructions}
                    onChange={(e) => patch({ instructions: e.target.value })}
                    placeholder={agentDef?.instructions || 'Ex.: comece pelos atrasos e cite no máximo 5 clientes'}
                  />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={
                <span className="inline-flex items-center gap-1.5">
                  Quem recebe {mark('recipientIds')}
                </span>
              }
              description="Só aparecem liberadas as pessoas que já veem o relatório. A automação nunca dá acesso por fora da permissão."
            />
            <ul className="grid gap-3 px-5 py-4 md:grid-cols-2">
              {store.people.map((person) => {
                const sees = !report || canViewReport(person, report);
                const checked = draft.recipientIds.includes(person.id);
                return (
                  <li key={person.id}>
                    <Checkbox
                      checked={checked}
                      disabled={!sees && !checked}
                      onChange={(on) => patch({ recipientIds: on ? [...draft.recipientIds, person.id] : draft.recipientIds.filter((id) => id !== person.id) })}
                      label={`${person.name}${person.id === store.user.id ? ' (você)' : ''}`}
                      description={sees ? person.roleLabel : 'Não vê este relatório'}
                    />
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-4">
          <Card>
            <CardHeader title="Verificação" description="Atualiza enquanto você edita." />
            <div className="px-5 py-4">
              <IssueList issues={issues} emptyText="Tudo certo para ativar." />
            </div>
          </Card>
          {preview && (
            <Card>
              <CardHeader title="Prévia do envio" description="Exemplo com os dados de hoje. Nada foi enviado." />
              <div className="px-5 py-4">
                <p className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm text-text">{preview.message}</p>
                <p className="mt-2 text-sm text-text-muted">
                  {agentDef?.approval === 'sempre' ? 'Cada envio espera aprovação.' : agentDef?.approval === 'primeira_vez' ? 'O primeiro envio espera aprovação.' : 'Sai sem aprovação.'}
                </p>
              </div>
            </Card>
          )}
          {error && (
            <Callout tone="danger" title="Não foi possível salvar">
              {error}
            </Callout>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={backTo}>
              Cancelar
            </Button>
            <Button variant="primary" loading={saving} disabled={blocking} onClick={save}>
              {existing ? 'Salvar alterações' : 'Ativar automação'}
            </Button>
          </div>
          {blocking && <p className="text-right text-sm text-text-muted">Resolva os itens marcados com ✕ para ativar.</p>}
        </div>
      </div>
    </Page>
  );
}

function Field({ label, htmlFor, hint, ai, children }: { label: string; htmlFor?: string; hint?: string; ai?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <Label htmlFor={htmlFor} hint={hint}>
        <span className="inline-flex items-center gap-1.5">
          {label}
          {ai}
        </span>
      </Label>
      {children}
    </div>
  );
}

function TriggerFields({ trigger, onChange }: { trigger: Trigger; onChange: (trigger: Trigger) => void }) {
  if (trigger.kind === 'evento') {
    return (
      <Field label="Evento" htmlFor="auto-event">
        <SelectField id="auto-event" value={trigger.event} onChange={(event) => onChange({ kind: 'evento', event: event as AutomationEvent })}>
          {EVENTS.map((event) => (
            <option key={event} value={event}>
              {EVENT_LABEL[event]}
            </option>
          ))}
        </SelectField>
      </Field>
    );
  }
  const time = (
    <Field label="Horário" htmlFor="auto-time">
      <Input id="auto-time" type="time" value={trigger.time} onChange={(e) => onChange({ ...trigger, time: e.target.value })} className="w-32" />
    </Field>
  );
  return (
    <div className="flex flex-wrap items-end gap-4">
      {trigger.kind === 'semanal' && (
        <Field label="Dia da semana" htmlFor="auto-weekday">
          <SelectField id="auto-weekday" value={String(trigger.weekday)} onChange={(value) => onChange({ ...trigger, weekday: Number(value) as Weekday })}>
            {WEEKDAYS.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_LABEL[day]}
              </option>
            ))}
          </SelectField>
        </Field>
      )}
      {trigger.kind === 'mensal' && (
        <Field label="Dia do mês" htmlFor="auto-day" hint="(1 a 28)">
          <Input id="auto-day" type="number" min={1} max={28} value={trigger.day} onChange={(e) => onChange({ ...trigger, day: Number(e.target.value) })} className="w-24" />
        </Field>
      )}
      {time}
    </div>
  );
}
