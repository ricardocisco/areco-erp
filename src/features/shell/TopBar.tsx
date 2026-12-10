import { Bell, Building2, Check, ChevronDown, FlaskConical, HelpCircle, RotateCcw, Sparkles } from 'lucide-react';
import { Button, Checkbox, Popover, useClearToasts, useToast } from '../../design-system';
import { SWITCHABLE_USERS, userById } from '../../data/seed';
import { cn } from '../../lib/cn';
import { useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { useAgent } from '../agent/AgentContext';

const WHAT_CHANGES: Record<string, string> = {
  u_marina: 'Cria relatórios e automações do Comercial. Não vê margem nem custo nem o fechamento.',
  u_paulo: 'Vê o fechamento e libera acessos financeiros. Aprova os envios do Agente financeiro.',
  u_rafael: 'Vê tudo, marca relatórios oficiais, conecta integrações e libera qualquer acesso.',
  u_joao: 'Só consulta relatórios e pede explicações. Contatos mascarados e sem automações.',
};

/** Barra superior escura, no padrão de ERP: produto, empresa, ferramentas e usuário. */
export function TopBar() {
  const { user, setUserId, demo, setDemo, resetData } = useStore();
  const { go } = useNav();
  const agent = useAgent();
  const toast = useToast();
  const clearToasts = useClearToasts();

  const chromeButton = 'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-chrome-muted transition-colors hover:bg-chrome-hover hover:text-chrome-text';

  return (
    <header className="flex h-11 shrink-0 items-center gap-3 bg-chrome px-3 text-chrome-text">
      <button onClick={() => go({ name: 'catalog' })} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-chrome-hover" aria-label="Ir para o início">
        <span className="flex h-6 w-6 items-center justify-center rounded-sm bg-primary text-xs font-bold">P</span>
        <span className="text-lg font-semibold tracking-tight">Areco ERP</span>
      </button>
      <span className="h-5 w-px bg-chrome-hover" aria-hidden />
      <span className="flex items-center gap-1.5 text-sm text-chrome-muted">
        <Building2 className="h-3.5 w-3.5" />
        Empresa Exemplo Ltda · Matriz
      </span>

      <div className="ml-auto flex items-center gap-1">
        {!agent.open && (
          <button className={cn(chromeButton, 'text-chrome-text')} onClick={() => agent.setOpen(true)}>
            <Sparkles className="h-4 w-4 text-ai-border" /> Assistente
          </button>
        )}

        <Popover
          width="w-80"
          trigger={({ toggle, open }) => (
            <button className={chromeButton} onClick={toggle} aria-expanded={open}>
              <FlaskConical className="h-4 w-4" /> Demonstração
            </button>
          )}
        >
          {(close) => (
            <div className="space-y-3 p-2 text-text">
              <p className="text-xs text-text-subtle">Simule falhas para ver como a interface se comporta.</p>
              <Checkbox checked={demo.agentFails} onChange={(v) => setDemo({ agentFails: v })} label="Agente falha no meio da tarefa" description="Mostra o estado de erro do agente." />
              <Checkbox checked={demo.saveFails} onChange={(v) => setDemo({ saveFails: v })} label="Salvar falha" description="Mostra o erro ao salvar sem perder o rascunho." />
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => {
                  resetData();
                  agent.clear();
                  go({ name: 'catalog' });
                  close();
                  toast({ message: 'Dados de demonstração restaurados.' });
                }}
              >
                Restaurar dados iniciais
              </Button>
            </div>
          )}
        </Popover>

        <button className={chromeButton} aria-label="Ajuda" title="Ajuda (fora do protótipo)">
          <HelpCircle className="h-4 w-4" />
        </button>
        <button className={chromeButton} aria-label="Notificações" title="Notificações (fora do protótipo)">
          <Bell className="h-4 w-4" />
        </button>

        <Popover
          width="w-80"
          trigger={({ toggle, open }) => (
            <button onClick={toggle} aria-expanded={open} aria-label="Trocar perfil de demonstração" className="ml-1 flex items-center gap-2 rounded-md px-2 py-1 hover:bg-chrome-hover">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-chrome-hover text-xs font-semibold">{user.initials}</span>
              <span className="text-left">
                <span className="block text-sm font-semibold leading-4">{user.name}</span>
                <span className="block text-xs text-chrome-muted">{user.roleLabel}</span>
              </span>
              <ChevronDown className="h-4 w-4 text-chrome-muted" />
            </button>
          )}
        >
          {(close) => (
            <div className="text-text">
              <p className="px-2 pb-1.5 pt-1 text-xs text-text-subtle">Ver como (perfis fictícios)</p>
              {SWITCHABLE_USERS.map((id) => {
                const u = userById(id)!;
                const active = u.id === user.id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      clearToasts();
                      if (!active) agent.clear();
                      setUserId(id);
                      go({ name: 'catalog' });
                      close();
                      if (!active) toast({ message: `Agora você está vendo como ${u.name.split(' ')[0]} (${u.roleLabel.toLowerCase()}).` });
                    }}
                    className={cn('flex w-full items-start gap-2.5 rounded-md p-2 text-left hover:bg-surface-muted', active && 'bg-surface-muted')}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-sm font-semibold text-text-muted">{u.initials}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-text">
                        {u.name} · <span className="font-normal text-text-muted">{u.roleLabel}</span>
                      </span>
                      <span className="block text-xs text-text-muted">{WHAT_CHANGES[id]}</span>
                    </span>
                    {active && <Check className="mt-1 h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}
