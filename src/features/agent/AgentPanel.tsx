import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Button } from '../../design-system';
import { cn } from '../../lib/cn';
import { useAgent } from './AgentContext';
import { EXAMPLE_PROMPTS } from './parse';
import { ReplyView } from './replies';

export const AGENT_WIDTH = 360;

export function AgentPanel() {
  const agent = useAgent();
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [agent.messages.length, agent.pending?.current]);

  if (!agent.open) return null;

  const busy = !!agent.pending;
  const submit = () => {
    if (!busy && agent.draftText.trim()) agent.send(agent.draftText);
  };

  return (
    <aside aria-label="Assistente de relatórios" className="flex h-full shrink-0 flex-col border-l border-border bg-surface" style={{ width: AGENT_WIDTH }}>
      <header className="flex items-start gap-3 border-b border-border bg-surface-muted px-4 py-2.5">
        <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-md bg-ai-soft text-ai">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-text">Assistente de relatórios</h2>
          <p className="text-xs text-text-muted">Procura, explica, consulta e prepara rascunhos. Nada é salvo sem você.</p>
        </div>
        <button onClick={() => agent.setOpen(false)} className="rounded-sm p-1 text-text-subtle hover:bg-surface-muted hover:text-text" aria-label="Fechar agente">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {agent.messages.length === 0 && !busy && <Intro onPick={(p) => agent.send(p)} />}

        {agent.messages.map((m) =>
          m.from === 'person' ? (
            <div key={m.id} className="ml-8 rounded-lg rounded-br-sm bg-surface-muted px-3 py-2 text-base text-text">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className="animate-slide-up">
              {m.reply && <ReplyView reply={m.reply} />}
            </div>
          ),
        )}

        {agent.pending && (
          <div className="rounded-lg border border-ai-border bg-ai-soft/50 p-3" role="status">
            <ol className="space-y-1.5">
              {agent.pending.steps.map((step, i) => {
                const state = i < agent.pending!.current ? 'done' : i === agent.pending!.current ? 'doing' : 'todo';
                return (
                  <li key={step} className={cn('flex items-center gap-2 text-sm', state === 'todo' ? 'text-text-subtle' : 'text-text')}>
                    {state === 'done' && <Check className="h-3.5 w-3.5 text-success" />}
                    {state === 'doing' && <Loader2 className="h-3.5 w-3.5 animate-spin text-ai" />}
                    {state === 'todo' && <span className="h-3.5 w-3.5 rounded-full border border-border-strong" />}
                    {step}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      <form
        className="border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-end gap-2 rounded-lg border border-border-strong bg-surface p-2 focus-within:border-ai focus-within:ring-2 focus-within:ring-ai/15">
          <label htmlFor="agent-input" className="sr-only">
            Mensagem para o agente
          </label>
          <textarea
            id="agent-input"
            ref={input}
            rows={2}
            value={agent.draftText}
            onChange={(e) => agent.setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Descreva o relatório ou os dados de que precisa…"
            className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-1 text-base text-text placeholder:text-text-subtle focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <Button type="submit" variant="ai" size="sm" disabled={busy || !agent.draftText.trim()} aria-label="Enviar" icon={<ArrowUp className="h-4 w-4" />} />
        </div>
        <p className="mt-1.5 px-1 text-xs text-text-subtle">O agente vê só os dados que você pode ver.</p>
      </form>
    </aside>
  );
}

function Intro({ onPick }: { onPick: (prompt: string) => void }) {
  const [limitsOpen, setLimitsOpen] = useState(false);
  return (
    <div className="space-y-4">
      <div className="text-base text-text">
        <p>Me diga de quais dados você precisa, do jeito que falaria com um colega.</p>
        <p className="mt-1 text-sm text-text-muted">
          Primeiro procuro um relatório que já exista. Se nenhum servir, monto um rascunho para você revisar. Também trago dados prontos dos relatórios oficiais, só para leitura, e rascunho envios recorrentes feitos por um agente.
        </p>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">Experimente</p>
        {EXAMPLE_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => onPick(p)}
            className="block w-full rounded-md border border-border px-3 py-2 text-left text-sm text-text transition-colors hover:border-ai-border hover:bg-ai-soft/50"
          >
            {p}
          </button>
        ))}
      </div>
      <div className="rounded-md border border-border">
        <button onClick={() => setLimitsOpen((o) => !o)} aria-expanded={limitsOpen} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-text-muted hover:text-text">
          <ShieldCheck className="h-4 w-4 text-success" />O que o agente não faz
          <ChevronDown className={cn('ml-auto h-4 w-4 transition-transform', limitsOpen && 'rotate-180')} />
        </button>
        {limitsOpen && (
          <ul className="space-y-1 border-t border-border px-3 py-2 text-sm text-text-muted">
            <li>· Não salva nem publica: isso é sempre um clique seu.</li>
            <li>· Não altera permissões nem libera dados.</li>
            <li>· Não mostra dados que você não pode ver.</li>
            <li>· Não grava nada no banco da empresa: relatórios só leem.</li>
            <li>· Não altera consultas usadas por outras pessoas.</li>
            <li>· Não exporta arquivos: exportar é sempre você, com confirmação e registro.</li>
            <li>· Não ativa automações: eu rascunho, você confere e ativa.</li>
            <li>· Não inventa números: fechamentos e saldos vêm dos relatórios oficiais.</li>
          </ul>
        )}
      </div>
    </div>
  );
}
