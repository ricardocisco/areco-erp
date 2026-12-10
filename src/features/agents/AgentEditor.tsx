import { useState } from 'react';
import { ArrowLeft, Bot, Lock, PauseCircle, PlayCircle, ShieldCheck } from 'lucide-react';
import { Button, Callout, Card, CardHeader, Checkbox, Dialog, EmptyState, Input, Label, Textarea, useToast } from '../../design-system';
import { MODULE_LABEL } from '../../data/catalog';
import type { AgentDef, ApprovalMode, ModuleId } from '../../data/types';
import { canCreateAutomation, canGiveAgentModule, canManageAgent, canSeePersonalData } from '../../lib/permissions';
import { useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { APPROVAL_LABEL, AgentStatusBadge, IntegrationStatusBadge, Page, PageHeader, joinList } from '../platform/shared';
import { PermissionLock } from '../shared/domain';

const MODULES: ModuleId[] = ['comercial', 'financeiro', 'estoque'];
const APPROVALS: ApprovalMode[] = ['sempre', 'primeira_vez', 'nunca'];

const blankAgent = (ownerId: string): AgentDef => ({
  id: 'novo',
  name: '',
  purpose: '',
  ownerId,
  status: 'ativo',
  modules: [],
  personalData: false,
  integrationIds: [],
  approval: 'sempre',
  instructions: '',
});

export function AgentEditor({ id }: { id: string }) {
  const store = useStore();
  const { go } = useNav();
  const toast = useToast();
  const original = id === 'novo' ? undefined : store.agents.find((a) => a.id === id);
  const [form, setForm] = useState<AgentDef>(() => (original ? structuredClone(original) : blankAgent(store.user.id)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [pausing, setPausing] = useState(false);

  if (id !== 'novo' && !original) {
    return (
      <Page narrow>
        <EmptyState icon={<Bot className="h-5 w-5" />} title="Agente não encontrado" action={<Button onClick={() => go({ name: 'agents' })}>Voltar para agentes</Button>} />
      </Page>
    );
  }

  const decision = original ? canManageAgent(store.user, original) : canCreateAutomation(store.user);
  const readOnly = !decision.allowed;
  const patch = (change: Partial<AgentDef>) => setForm((f) => ({ ...f, ...change }));

  const toggleIn = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

  const broken = original
    ? store.automations.filter((a) => {
        if (a.agentId !== original.id) return false;
        const report = store.reportById(a.reportId);
        return (report && !form.modules.includes(report.module)) || !form.integrationIds.includes(a.integrationId);
      })
    : [];

  const problems: string[] = [];
  if (!form.name.trim()) problems.push('Dê um nome ao agente.');
  if (form.modules.length === 0) problems.push('Escolha pelo menos um módulo que o agente pode ler.');
  if (form.personalData && form.approval === 'nunca') problems.push('Um agente que lê dados pessoais precisa pedir aprovação antes de enviar.');

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const saved = await store.saveAgent(form);
      toast({ message: original ? `"${saved.name}" atualizado.` : `"${saved.name}" criado. Agora ele pode ser usado em automações.` });
      go({ name: 'agents' });
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const reactivate = async () => {
    try {
      await store.setAgentStatus(form.id, 'ativo');
      setForm((f) => ({ ...f, status: 'ativo', pausedReason: undefined }));
      toast({ message: `"${form.name}" reativado.` });
    } catch (e) {
      toast({ message: (e as Error).message, tone: 'danger' });
    }
  };

  if (original?.builtin) return <BuiltinAgent agent={original} />;

  return (
    <Page narrow>
      <button onClick={() => go({ name: 'agents' })} className="mb-3 inline-flex items-center gap-1 text-sm text-text-muted hover:text-primary">
        <ArrowLeft className="h-3.5 w-3.5" /> Agentes
      </button>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {original ? original.name : 'Novo agente'}
            {original && <AgentStatusBadge agent={{ ...original, status: form.status }} />}
          </span>
        }
        description={original ? original.purpose : 'Um agente é quem executa automações: lê relatórios em modo somente leitura e entrega o resultado por um canal conectado.'}
        actions={
          original && !readOnly ? (
            form.status === 'ativo' ? (
              <Button icon={<PauseCircle className="h-4 w-4" />} onClick={() => setPausing(true)}>
                Pausar agente
              </Button>
            ) : (
              <Button icon={<PlayCircle className="h-4 w-4" />} onClick={reactivate}>
                Reativar
              </Button>
            )
          ) : undefined
        }
      />

      {readOnly && (
        <Callout tone="info" className="mb-4" title="Somente leitura para você">
          {decision.reason}
        </Callout>
      )}
      {original?.status === 'pausado' && form.status === 'pausado' && (
        <Callout tone="warning" className="mb-4" title="Agente pausado">
          {original.pausedReason ?? 'Sem motivo registrado.'} As automações dele não executam até ele ser reativado.
        </Callout>
      )}

      <div className="space-y-4">
        <Card>
          <CardHeader title="Identificação" description="Como o agente aparece nas automações e como ele escreve." />
          <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
            <div>
              <Label htmlFor="agent-name">Nome</Label>
              <Input id="agent-name" value={form.name} disabled={readOnly} onChange={(e) => patch({ name: e.target.value })} placeholder="Ex.: Agente de compras" />
            </div>
            <div>
              <Label htmlFor="agent-purpose">Para que serve</Label>
              <Input id="agent-purpose" value={form.purpose} disabled={readOnly} onChange={(e) => patch({ purpose: e.target.value })} placeholder="Ex.: Avisa compras sobre materiais parados" />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="agent-instructions" hint="(muda só o texto, nunca o que ele pode acessar)">
                Instruções de escrita
              </Label>
              <Textarea id="agent-instructions" rows={3} value={form.instructions} disabled={readOnly} onChange={(e) => patch({ instructions: e.target.value })} />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="O que pode ler" description="O agente nunca vê mais do que o responsável por ele. Você só libera módulos que você mesmo vê." />
          <div className="space-y-3 px-5 py-4">
            {MODULES.map((module) => {
              const had = !!original?.modules.includes(module);
              const give = canGiveAgentModule(store.user, module);
              const locked = readOnly || (!give.allowed && !had);
              return (
                <Checkbox
                  key={module}
                  checked={form.modules.includes(module)}
                  disabled={locked}
                  onChange={(on) => patch({ modules: toggleIn(form.modules, module, on) })}
                  label={`Relatórios do ${MODULE_LABEL[module]}`}
                  description={!give.allowed && !had && !readOnly ? give.reason : undefined}
                />
              );
            })}
            <div className="border-t border-border pt-3">
              <Checkbox
                checked={form.personalData}
                disabled={readOnly || (!form.personalData && !canSeePersonalData(store.user).allowed)}
                onChange={(on) => patch({ personalData: on, approval: on && form.approval === 'nunca' ? 'sempre' : form.approval })}
                label="Ler contatos de clientes (dados pessoais)"
                description="Sem isso, nome, telefone e e-mail chegam mascarados ao agente. Com isso, todo envio com planilha pede finalidade e fica registrado (LGPD)."
              />
            </div>
            <p className="flex items-center gap-1.5 text-sm text-text-muted">
              <ShieldCheck className="h-4 w-4 text-success" aria-hidden />
              Sempre somente leitura: nenhum agente grava, altera ou apaga dados do ERP. Isso não é configurável.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Por onde pode enviar" description="Só canais conectados em Integrações funcionam. Liberar um canal aqui não conecta nada." />
          <ul className="divide-y divide-border">
            {store.integrations.map((integration) => (
              <li key={integration.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <Checkbox
                  checked={form.integrationIds.includes(integration.id)}
                  disabled={readOnly}
                  onChange={(on) => patch({ integrationIds: toggleIn(form.integrationIds, integration.id, on) })}
                  label={integration.name}
                  description={`${integration.destination}. ${integration.personalDataAllowed ? 'Aceita dados pessoais.' : 'Não recebe dados pessoais.'}`}
                />
                <IntegrationStatusBadge status={integration.status} />
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Aprovação humana" description="Quando uma pessoa precisa ler o envio antes de ele sair." />
          <div role="radiogroup" aria-label="Aprovação humana" className="space-y-2 px-5 py-4">
            {APPROVALS.map((mode) => {
              const blocked = mode === 'nunca' && form.personalData;
              return (
                <label key={mode} className={blocked || readOnly ? 'flex cursor-not-allowed items-start gap-3 opacity-60' : 'flex cursor-pointer items-start gap-3'}>
                  <input
                    type="radio"
                    name="approval"
                    className="mt-0.5 h-4 w-4 accent-primary"
                    checked={form.approval === mode}
                    disabled={blocked || readOnly}
                    onChange={() => patch({ approval: mode })}
                  />
                  <span>
                    <span className="block text-base text-text">{APPROVAL_LABEL[mode].label}</span>
                    <span className="block text-sm text-text-muted">{blocked ? 'Indisponível: o agente lê dados pessoais.' : APPROVAL_LABEL[mode].description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </Card>

        {broken.length > 0 && (
          <Callout tone="warning" title={`${broken.length === 1 ? 'Uma automação vai parar' : `${broken.length} automações vão parar`} com esta mudança`}>
            {joinList(broken.map((a) => `"${a.name}"`))} {broken.length === 1 ? 'usa' : 'usam'} um módulo ou canal que você está tirando. Elas não executam até serem ajustadas.
          </Callout>
        )}
        {error && <Callout tone="danger" title="Não foi possível salvar">{error}</Callout>}

        {!readOnly && (
          <div className="flex items-center justify-end gap-3 pb-6">
            {problems.length > 0 && <PermissionLock>{problems[0]}</PermissionLock>}
            <Button variant="ghost" onClick={() => go({ name: 'agents' })}>
              Cancelar
            </Button>
            <Button variant="primary" loading={saving} disabled={problems.length > 0} onClick={save}>
              {original ? 'Salvar alterações' : 'Criar agente'}
            </Button>
          </div>
        )}
      </div>

      {pausing && original && (
        <PauseDialog
          agent={original}
          affected={store.automations.filter((a) => a.agentId === original.id && a.status === 'ativa').map((a) => a.name)}
          onClose={() => setPausing(false)}
          onPaused={(reason) => setForm((f) => ({ ...f, status: 'pausado', pausedReason: reason }))}
        />
      )}
    </Page>
  );
}

function PauseDialog({ agent, affected, onClose, onPaused }: { agent: AgentDef; affected: string[]; onClose: () => void; onPaused: (reason: string) => void }) {
  const { setAgentStatus } = useStore();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const pause = async () => {
    setSaving(true);
    try {
      await setAgentStatus(agent.id, 'pausado', reason);
      onPaused(reason);
      toast({ message: `"${agent.name}" pausado. Nenhuma automação dele vai executar.` });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Pausar "${agent.name}"?`}
      description="O agente para na hora. Nada é apagado e você pode reativar quando quiser."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={saving} onClick={pause}>
            Pausar agente
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {affected.length > 0 && (
          <Callout tone="warning" title={`${affected.length === 1 ? 'Uma automação deixa' : `${affected.length} automações deixam`} de executar`}>
            {joinList(affected.map((name) => `"${name}"`))}
          </Callout>
        )}
        <div>
          <Label htmlFor="pause-reason" hint="(aparece para quem usa o agente)">
            Motivo
          </Label>
          <Textarea id="pause-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: revisando o texto dos resumos" />
        </div>
        {error && <Callout tone="danger">{error}</Callout>}
      </div>
    </Dialog>
  );
}

function BuiltinAgent({ agent }: { agent: AgentDef }) {
  const { go } = useNav();
  return (
    <Page narrow>
      <button onClick={() => go({ name: 'agents' })} className="mb-3 inline-flex items-center gap-1 text-sm text-text-muted hover:text-primary">
        <ArrowLeft className="h-3.5 w-3.5" /> Agentes
      </button>
      <PageHeader title={agent.name} description={agent.purpose} />
      <Card>
        <CardHeader title="Como ele funciona" description="Este agente não tem permissões próprias para liberar." />
        <ul className="space-y-2.5 px-5 py-4 text-sm text-text">
          {[
            'Age em nome de quem conversa com ele: vê só o que essa pessoa vê, com as mesmas máscaras.',
            'Só tem ferramentas de leitura: encontrar, explicar e rascunhar relatórios, consultar dados e rascunhar automações.',
            'Não salva, não publica, não exporta e não envia nada. Toda decisão fica com a pessoa.',
            'Quando falta acesso, explica o motivo e oferece o pedido de acesso. Nunca procura os dados por outro caminho.',
          ].map((text) => (
            <li key={text} className="flex gap-2">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-subtle" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
