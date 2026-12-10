/*
 * Respostas do agente. Cada tipo de resposta tem um formato próprio,
 * com a decisão seguinte sempre nas mãos da pessoa.
 */
import { useState } from 'react';
import { ArrowRight, FileText, Lock, RotateCcw, Sparkles, Table2, ThumbsDown, ThumbsUp, Workflow } from 'lucide-react';
import { Badge, Button, Callout } from '../../design-system';
import { fieldById, filterById } from '../../data/catalog';
import { cn } from '../../lib/cn';
import { nextDataKey, useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { RequestAccessButton } from '../permissions/RequestAccessDialog';
import { PermissionLock } from '../shared/domain';
import { useAgent } from './AgentContext';
import type { AgentReply } from './types';

export function ReplyView({ reply }: { reply: AgentReply }) {
  switch (reply.type) {
    case 'matches':
      return <MatchesReply reply={reply} />;
    case 'explain':
      return <ExplainReply reply={reply} />;
    case 'clarify':
      return <ClarifyReply reply={reply} />;
    case 'draft-ready':
      return (
        <AgentBubble>
          <p>
            Montei o rascunho <strong className="font-medium">"{reply.title}"</strong> ao lado. Nada foi salvo.
          </p>
          <p className="mt-1 text-text-muted">
            Confira os itens marcados com ✦, veja a prévia e decida se salva só para você ou publica.
            {reply.lockedCount > 0 && ' Deixei de fora o que você não tem permissão para ver.'}
          </p>
        </AgentBubble>
      );
    case 'error':
      return (
        <Callout
          tone="danger"
          title="Algo deu errado"
          action={
            <Button size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={reply.retry}>
              Tentar de novo
            </Button>
          }
        >
          {reply.text}
        </Callout>
      );
    case 'info':
      return <AgentBubble>{reply.text}</AgentBubble>;
    case 'data-ready':
      return <DataReadyReply reply={reply} />;
    case 'denied':
      return (
        <div role="status" className="rounded-md border border-warning/25 bg-warning-soft px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-text">
            <Lock className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            {reply.title}
          </p>
          <p className="mt-1 text-sm text-text-muted">{reply.reason}</p>
          <p className="mt-1.5 text-sm text-text-muted">Não contornei a permissão nem procurei os dados por outro caminho.</p>
          {reply.capability && (
            <div className="mt-2">
              <RequestAccessButton capability={reply.capability} />
            </div>
          )}
        </div>
      );
    case 'automation-draft':
      return <AutomationDraftReply reply={reply} />;
  }
}

function DataReadyReply({ reply }: { reply: Extract<AgentReply, { type: 'data-ready' }> }) {
  const { go } = useNav();
  return (
    <div className="space-y-2">
      <AgentBubble>{reply.text}</AgentBubble>
      <Button size="sm" variant="primary" icon={<Table2 className="h-3.5 w-3.5" />} onClick={() => go({ name: 'data', key: nextDataKey(), query: reply.query })}>
        Ver resultado
      </Button>
    </div>
  );
}

function AutomationDraftReply({ reply }: { reply: Extract<AgentReply, { type: 'automation-draft' }> }) {
  const { go } = useNav();
  return (
    <div className="space-y-2">
      <AgentBubble>
        <p>{reply.text}</p>
        {reply.session.assumptions.length > 0 && (
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-text-muted">
            {reply.session.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
      </AgentBubble>
      <Button size="sm" icon={<Workflow className="h-3.5 w-3.5" />} onClick={() => go({ name: 'automation-edit', session: reply.session })}>
        Abrir rascunho
      </Button>
    </div>
  );
}

function AgentBubble({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('text-base leading-relaxed text-text', className)}>{children}</div>;
}

function MatchesReply({ reply }: { reply: Extract<AgentReply, { type: 'matches' }> }) {
  const store = useStore();
  const { go } = useNav();
  const agent = useAgent();
  const best = reply.matches[0];
  const covers = best && best.score >= 0.9;

  return (
    <div className="space-y-3">
      <AgentBubble>
        {reply.matches.length === 0 ? (
          <p>Não encontrei nenhum relatório que atenda a esse pedido entre os que você pode ver.</p>
        ) : covers ? (
          <p>Encontrei um relatório que já atende ao que você pediu.</p>
        ) : (
          <p>
            Encontrei {reply.matches.length} relatório{reply.matches.length > 1 ? 's' : ''} parecido{reply.matches.length > 1 ? 's' : ''}, mas nenhum cobre tudo:
          </p>
        )}
      </AgentBubble>

      {reply.matches.length > 0 && (
        <ul className="space-y-2">
          {reply.matches.map((m) => {
            const r = store.reportById(m.reportId);
            if (!r) return null;
            const pct = Math.round(m.score * 100);
            return (
              <li key={m.reportId} className="rounded-md border border-border p-3">
                <div className="flex items-start gap-2">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-text-subtle" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-text">
                      {r.title} {r.official && <Badge tone="success">Oficial</Badge>}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                        <div className={cn('h-full rounded-full', pct >= 90 ? 'bg-success' : 'bg-warning')} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-text-muted">cobre {pct}% do pedido</span>
                    </div>
                    {m.missing.length > 0 && <p className="mt-1 text-xs text-text-muted">Falta: {m.missing.join('; ')}</p>}
                    {m.copies > 0 && (
                      <p className="mt-1 text-xs text-warning">
                        + {m.copies} cópia{m.copies > 1 ? 's' : ''} com os mesmos dados e outro nome
                      </p>
                    )}
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => go({ name: 'report', id: r.id })}>
                    Abrir
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="rounded-md border border-ai-border bg-ai-soft/40 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ai">
          <Sparkles className="h-3 w-3" /> Entendi assim
        </p>
        <div className="flex flex-wrap gap-1.5">
          {reply.spec.fieldIds.map((id) => (
            <Badge key={id} tone={reply.lockedFieldIds.includes(id) ? 'neutral' : 'ai'} className={reply.lockedFieldIds.includes(id) ? 'line-through' : ''}>
              {fieldById(id)?.label}
            </Badge>
          ))}
        </div>
        {reply.spec.filterIds.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-sm text-text">
            {reply.spec.filterIds.map((id) => (
              <li key={id}>· {filterById(id)?.label}</li>
            ))}
          </ul>
        )}
        {reply.spec.groupBy && <p className="mt-1 text-sm text-text">· Agrupado por {fieldById(reply.spec.groupBy)?.label.toLowerCase()}</p>}
        {reply.assumptions.map((a) => (
          <p key={a} className="mt-2 text-sm text-text-muted">
            <strong className="font-medium text-text">Suposição:</strong> {a}
          </p>
        ))}
        {reply.lockedFieldIds.length > 0 && (
          <PermissionLock className="mt-2">
            {reply.lockedFieldIds.length > 1 ? 'Os campos' : 'O campo'} {reply.lockedFieldIds.map((id) => fieldById(id)?.label).join(' e ')}{' '}
            {reply.lockedFieldIds.length > 1 ? 'são restritos' : 'é restrito'} a outros grupos. Vou deixar de fora; um consultor pode liberar.
          </PermissionLock>
        )}
      </div>

      {reply.canCreate.allowed ? (
        <div className="flex flex-wrap gap-2">
          {covers ? (
            <>
              <Button size="sm" variant="primary" onClick={() => go({ name: 'report', id: best.reportId })}>
                Usar o existente
              </Button>
              <Button size="sm" onClick={() => agent.buildDraft(reply.spec, reply.prompt)}>
                Montar um novo mesmo assim
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ai" icon={<ArrowRight className="h-3.5 w-3.5" />} disabled={!!agent.pending} onClick={() => agent.buildDraft(reply.spec, reply.prompt)}>
              {reply.matches.length ? 'Nenhum serve: montar rascunho' : 'Montar rascunho'}
            </Button>
          )}
        </div>
      ) : (
        <PermissionLock>{reply.canCreate.reason}</PermissionLock>
      )}
    </div>
  );
}

function ExplainReply({ reply }: { reply: Extract<AgentReply, { type: 'explain' }> }) {
  const store = useStore();
  const { go } = useNav();
  const [feedback, setFeedback] = useState<null | 'ok' | 'wrong'>(null);
  const report = store.reportById(reply.reportId);
  const e = reply.explanation;
  if (!report) return null;

  return (
    <div className="space-y-2 text-base text-text">
      <p className="font-medium">{report.title}</p>
      <p>{e.summary}</p>
      <div>
        <p className="text-sm font-medium text-text-muted">Para cada linha, mostra:</p>
        <ul className="mt-0.5 space-y-0.5 text-sm">
          {e.shows.map((s) => (
            <li key={s}>· {s}</li>
          ))}
        </ul>
      </div>
      {e.hidden.length > 0 && <PermissionLock>{e.hidden.join(' e ')} também faz parte, mas está oculto para você.</PermissionLock>}
      {(e.sharedWith.reports > 0 || e.sharedWith.automations.length > 0) && (
        <p className="text-sm text-text-muted">
          A mesma consulta alimenta {e.sharedWith.reports > 0 && `${e.sharedWith.reports} outro(s) relatório(s)`}
          {e.sharedWith.reports > 0 && e.sharedWith.automations.length > 0 && ' e '}
          {e.sharedWith.automations.length > 0 && `a automação "${e.sharedWith.automations.map((a) => a.name).join('", "')}"`}. Mudanças nela afetam todos.
          <button className="ml-1 text-primary hover:underline" onClick={() => go({ name: 'report', id: report.id, tab: 'dependencias' })}>
            Ver quais
          </button>
        </p>
      )}
      <p className="text-sm text-text-muted">Visível para: {e.audience || 'só o dono'}.</p>
      <div className="flex items-center gap-1 pt-1">
        {feedback ? (
          <p className="text-xs text-text-subtle">
            {feedback === 'ok' ? 'Obrigado.' : 'Obrigado. A explicação foi marcada para revisão de um consultor.'}
          </p>
        ) : (
          <>
            <span className="mr-1 text-xs text-text-subtle">A explicação está certa?</span>
            <button className="rounded-sm p-1 text-text-subtle hover:bg-surface-muted hover:text-success" aria-label="Sim" onClick={() => setFeedback('ok')}>
              <ThumbsUp className="h-3.5 w-3.5" />
            </button>
            <button className="rounded-sm p-1 text-text-subtle hover:bg-surface-muted hover:text-danger" aria-label="Não" onClick={() => setFeedback('wrong')}>
              <ThumbsDown className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ClarifyReply({ reply }: { reply: Extract<AgentReply, { type: 'clarify' }> }) {
  const agent = useAgent();
  return (
    <div className="space-y-2">
      <AgentBubble>{reply.text}</AgentBubble>
      {reply.suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {reply.suggestions.map((s) => (
            <button key={s} onClick={() => agent.send(s)} className="rounded-full border border-ai-border bg-ai-soft/50 px-3 py-1 text-sm text-text hover:bg-ai-soft">
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
