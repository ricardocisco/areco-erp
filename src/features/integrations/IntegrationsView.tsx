import { useState } from 'react';
import { Ban, Check, RefreshCw, Unplug } from 'lucide-react';
import { Button, Callout, Card, Checkbox, Dialog, Input, Label, useToast } from '../../design-system';
import { userById } from '../../data/seed';
import type { Integration, IntegrationId } from '../../data/types';
import { formatDateTime } from '../../lib/format';
import { canManagePlatform } from '../../lib/permissions';
import { useStore } from '../../state/store';
import { Detail, IntegrationIcon, IntegrationStatusBadge, Page, PageHeader, joinList } from '../platform/shared';

const DEFAULT_ACCOUNT: Record<IntegrationId, string> = {
  int_email: 'relatorios@exemplo.com.br',
  int_teams: 'Empresa Exemplo · locatário corporativo',
  int_whatsapp: '+55 11 4000-0000 (número oficial)',
  int_planilhas: 'bi@exemplo.com.br',
  int_webhook: 'https://bi.exemplo.com.br/avisos',
};

export function IntegrationsView() {
  const { integrations, user } = useStore();
  const manage = canManagePlatform(user);

  return (
    <Page narrow>
      <PageHeader
        title="Integrações"
        description="Canais por onde os agentes entregam resultados. Cada conexão diz o que pode fazer e o que nunca faz. Conectar não libera nada sozinho: cada agente precisa ter o canal liberado."
      />
      {!manage.allowed && (
        <Callout tone="info" className="mb-4" title="Você está vendo em modo de consulta">
          {manage.reason}
        </Callout>
      )}
      <div className="space-y-3">
        {integrations.map((integration) => (
          <IntegrationCard key={integration.id} integration={integration} canManage={manage.allowed} />
        ))}
      </div>
    </Page>
  );
}

function IntegrationCard({ integration, canManage }: { integration: Integration; canManage: boolean }) {
  const store = useStore();
  const toast = useToast();
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [testing, setTesting] = useState(false);

  const agents = store.agents.filter((a) => a.integrationIds.includes(integration.id));
  const automations = store.automations.filter((a) => a.integrationId === integration.id);

  const test = async () => {
    setTesting(true);
    try {
      await store.testIntegration(integration.id);
      toast({ message: `${integration.name} respondeu. A conexão está funcionando.` });
    } catch (e) {
      toast({ message: (e as Error).message, tone: 'danger' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3 px-5 py-4">
        <IntegrationIcon id={integration.id} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-text">{integration.name}</h2>
            <IntegrationStatusBadge status={integration.status} />
          </div>
          <p className="text-sm text-text-muted">{integration.description}</p>
        </div>
        {canManage && (
          <div className="flex shrink-0 gap-2">
            {integration.status === 'conectada' && (
              <>
                <Button size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={testing} onClick={test}>
                  Testar conexão
                </Button>
                <Button size="sm" variant="ghost" icon={<Unplug className="h-3.5 w-3.5" />} onClick={() => setDisconnecting(true)}>
                  Desconectar
                </Button>
              </>
            )}
            {integration.status === 'erro' && (
              <Button size="sm" variant="primary" onClick={() => setConnecting(true)}>
                Reconectar
              </Button>
            )}
            {integration.status === 'desconectada' && (
              <Button size="sm" variant="primary" onClick={() => setConnecting(true)}>
                Conectar
              </Button>
            )}
          </div>
        )}
      </div>

      {integration.status === 'erro' && integration.error && (
        <Callout tone="danger" className="mx-5 mb-3" title="A conexão parou">
          {integration.error} {automations.length > 0 && `${automations.length === 1 ? 'Uma automação depende' : `${automations.length} automações dependem`} dela.`}
        </Callout>
      )}

      <dl className="border-t border-border px-5 py-3">
        {integration.account && <Detail label="Conta">{integration.account}</Detail>}
        <Detail label="Pode">{joinList(integration.scopes)}</Detail>
        <Detail label="Nunca">
          <span className="inline-flex items-start gap-1.5">
            <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-subtle" aria-hidden />
            {integration.neverDoes}
          </span>
        </Detail>
        <Detail label="Dados pessoais">{integration.personalDataAllowed ? 'Pode receber planilhas com contatos, com finalidade registrada' : 'Não recebe: contatos sempre saem mascarados'}</Detail>
        <Detail label="Agentes liberados">{agents.length ? joinList(agents.map((a) => a.name)) : 'Nenhum'}</Detail>
        <Detail label="Automações">{automations.length ? joinList(automations.map((a) => `"${a.name}"`)) : 'Nenhuma'}</Detail>
        {integration.connectedBy && integration.connectedAt && (
          <Detail label="Conectada por">
            {userById(integration.connectedBy)?.name} em {formatDateTime(integration.connectedAt)}
            {integration.lastCheckAt && <span className="text-text-muted"> · última verificação {formatDateTime(integration.lastCheckAt)}</span>}
          </Detail>
        )}
      </dl>

      {connecting && <ConnectDialog integration={integration} onClose={() => setConnecting(false)} />}
      {disconnecting && <DisconnectDialog integration={integration} automations={automations.filter((a) => a.status !== 'pausada').map((a) => a.name)} onClose={() => setDisconnecting(false)} />}
    </Card>
  );
}

function ConnectDialog({ integration, onClose }: { integration: Integration; onClose: () => void }) {
  const { connectIntegration } = useStore();
  const toast = useToast();
  const [account, setAccount] = useState(integration.account ?? DEFAULT_ACCOUNT[integration.id]);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const connect = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await connectIntegration(integration.id, account);
      toast({ message: `${integration.name} conectado. Libere o canal nos agentes que devem usá-lo.` });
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
      title={`${integration.status === 'erro' ? 'Reconectar' : 'Conectar'} ${integration.name}`}
      description="Na versão real, abre a tela de autorização do provedor. Nesta demonstração, a autorização é simulada."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" loading={saving} disabled={!agreed || !account.trim()} onClick={connect}>
            Autorizar e conectar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="integration-account">Conta usada</Label>
          <Input id="integration-account" value={account} onChange={(e) => setAccount(e.target.value)} />
        </div>
        <div className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
          <p className="font-semibold text-text">O que esta conexão permite</p>
          <ul className="mt-1 space-y-1">
            {integration.scopes.map((scope) => (
              <li key={scope} className="flex gap-1.5 text-text">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden /> {scope}
              </li>
            ))}
            <li className="flex gap-1.5 text-text-muted">
              <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-subtle" aria-hidden /> {integration.neverDoes}
            </li>
          </ul>
        </div>
        <Checkbox
          checked={agreed}
          onChange={setAgreed}
          label="Entendo que os agentes com este canal liberado poderão enviar mensagens por esta conta"
          description="Você pode desconectar a qualquer momento. A conexão fica registrada no histórico."
        />
        {error && <Callout tone="danger">{error}</Callout>}
      </div>
    </Dialog>
  );
}

function DisconnectDialog({ integration, automations, onClose }: { integration: Integration; automations: string[]; onClose: () => void }) {
  const { disconnectIntegration } = useStore();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const disconnect = async () => {
    setSaving(true);
    try {
      const paused = await disconnectIntegration(integration.id);
      toast({ message: paused ? `${integration.name} desconectado. ${paused === 1 ? 'Uma automação foi pausada' : `${paused} automações foram pausadas`}.` : `${integration.name} desconectado.` });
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
      title={`Desconectar ${integration.name}?`}
      description="Os agentes param de enviar por este canal na hora. Nada é apagado."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" loading={saving} onClick={disconnect}>
            Desconectar
          </Button>
        </>
      }
    >
      {automations.length > 0 ? (
        <Callout tone="warning" title={`${automations.length === 1 ? 'Esta automação será pausada' : `Estas ${automations.length} automações serão pausadas`}`}>
          {joinList(automations.map((name) => `"${name}"`))}
        </Callout>
      ) : (
        <p className="text-sm text-text-muted">Nenhuma automação ativa usa este canal.</p>
      )}
      {error && <Callout tone="danger" className="mt-3">{error}</Callout>}
    </Dialog>
  );
}
