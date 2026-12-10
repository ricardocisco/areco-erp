import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, EyeOff, Search, SearchX, Sparkles } from 'lucide-react';
import { Button, Callout, Card, EmptyState, Input, Segmented, Skeleton } from '../../design-system';
import { MODULE_LABEL } from '../../data/catalog';
import { userById } from '../../data/seed';
import type { ModuleId, Report } from '../../data/types';
import { relativeTime } from '../../lib/format';
import { canViewReport } from '../../lib/permissions';
import { findSimilarReports, normalize } from '../../lib/similarity';
import { useNav } from '../../state/nav';
import { useStore } from '../../state/store';
import { useAgent } from '../agent/AgentContext';
import { Avatar, ReportBadges } from '../shared/domain';

type Scope = 'todos' | 'oficiais' | 'meus' | 'arquivados';

export function CatalogView({ initialModule }: { initialModule?: ModuleId }) {
  const { reports, user } = useStore();
  const { go } = useNav();
  const agent = useAgent();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  // O módulo vem do menu lateral, que é o único lugar onde ele muda.
  const module: ModuleId | 'todos' = initialModule ?? 'todos';
  const [scope, setScope] = useState<Scope>('todos');
  const [ask, setAsk] = useState('');

  // Carregamento simulado ao entrar e ao trocar de perfil.
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 650);
    return () => clearTimeout(t);
  }, [user.id]);

  const visible = useMemo(() => reports.filter((r) => canViewReport(user, r)), [reports, user]);
  const hiddenCount = reports.filter((r) => r.status === 'publicado' && !canViewReport(user, r)).length;
  const active = visible.filter((r) => r.status !== 'arquivado');

  const similar = useMemo(() => {
    const map = new Map<string, Report[]>();
    for (const r of active) map.set(r.id, findSimilarReports(r, active));
    return map;
  }, [active]);

  // Maior grupo de relatórios parecidos, para o aviso de duplicatas.
  const biggestCluster = useMemo(() => {
    let best: Report | undefined;
    for (const r of active) {
      const n = similar.get(r.id)?.length ?? 0;
      if (n >= 2 && (!best || n > (similar.get(best.id)?.length ?? 0) || (n === similar.get(best.id)?.length && r.official)))
        best = r;
    }
    return best ? { anchor: best, count: (similar.get(best.id)?.length ?? 0) + 1 } : undefined;
  }, [active, similar]);

  const term = normalize(search.trim());
  const rows = visible
    .filter((r) => (scope === 'arquivados' ? r.status === 'arquivado' : r.status !== 'arquivado'))
    .filter((r) => scope !== 'oficiais' || r.official)
    .filter((r) => scope !== 'meus' || r.ownerId === user.id)
    .filter((r) => module === 'todos' || r.module === module)
    .filter((r) => !term || normalize(`${r.title} ${r.code}`).includes(term))
    .sort((a, b) => Number(b.official) - Number(a.official) || b.updatedAt.localeCompare(a.updatedAt));

  const askAgent = (text: string) => {
    agent.send(text);
    setAsk('');
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-5">
      <header className="mb-5">
        <h1 className="text-2xl font-semibold text-text">
          Relatórios avançados{module !== 'todos' && <span className="font-normal text-text-muted"> · {MODULE_LABEL[module]}</span>}
        </h1>
        <p className="mt-0.5 text-base text-text-muted">
          Encontre, entenda e crie relatórios de qualquer módulo. Descreva o que precisa e o agente procura antes de criar.
        </p>
      </header>

      {/* Pergunta direta ao agente: o caminho principal para quem não é técnico. */}
      <form
        className="mb-4 flex items-center gap-2 rounded-lg border border-ai-border bg-ai-soft/60 p-1.5 pl-3 focus-within:border-ai focus-within:ring-2 focus-within:ring-ai/15"
        onSubmit={(e) => {
          e.preventDefault();
          askAgent(ask);
        }}
      >
        <Sparkles className="h-4 w-4 shrink-0 text-ai" aria-hidden />
        <label htmlFor="ask" className="sr-only">
          Descreva o relatório de que você precisa
        </label>
        <input
          id="ask"
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
          placeholder="Do que você precisa? Ex.: pedidos atrasados por cliente"
          className="h-9 min-w-0 flex-1 bg-transparent text-base text-text placeholder:text-text-subtle focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        <Button type="submit" variant="ai" disabled={!ask.trim()} icon={<ArrowRight className="h-4 w-4" />}>
          Perguntar
        </Button>
      </form>

      {biggestCluster && scope !== 'arquivados' && (
        <Callout
          tone="warning"
          className="mb-4"
          title={`${biggestCluster.count} relatórios parecidos com "${biggestCluster.anchor.title}"`}
          action={
            <button className="text-sm font-medium text-warning underline-offset-2 hover:underline" onClick={() => setSearch(biggestCluster.anchor.title.split(' ').slice(0, 2).join(' '))}>
              Ver os parecidos
            </button>
          }
        >
          Antes de criar outro, veja se algum já atende. Relatórios duplicados costumam mostrar números diferentes para a mesma pergunta.
        </Callout>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="w-72">
          <Input
            leading={<Search className="h-4 w-4" />}
            placeholder="Buscar por nome ou código"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar relatórios"
          />
        </div>
        <Segmented
          label="Situação"
          value={scope}
          onChange={setScope}
          options={[
            { id: 'todos', label: 'Ativos' },
            { id: 'oficiais', label: 'Oficiais' },
            { id: 'meus', label: 'Meus' },
            { id: 'arquivados', label: 'Arquivados' },
          ]}
        />
      </div>

      <Card>
        <div className="grid grid-cols-[1fr_200px_150px_110px] gap-4 rounded-t-lg border-b border-border bg-surface-muted px-4 py-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
          <span>Relatório</span>
          <span>Situação</span>
          <span>Dono</span>
          <span className="text-right">Atualizado</span>
        </div>

        {loading ? (
          <div aria-busy="true" aria-label="Carregando relatórios">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="grid grid-cols-[1fr_200px_150px_110px] items-center gap-4 border-b border-border px-4 py-3 last:border-0">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-28" />
                <Skeleton className="ml-auto h-4 w-16" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          search ? (
            <EmptyState
              icon={<SearchX className="h-5 w-5" />}
              title={`Nenhum relatório encontrado para "${search}"`}
              description="Talvez ele ainda não exista, ou exista com outro nome. O agente procura pelo significado, não só pelo nome."
              action={
                <Button variant="ai" icon={<Sparkles className="h-4 w-4" />} onClick={() => askAgent(search)}>
                  Perguntar ao agente
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title={scope === 'meus' ? 'Você ainda não tem relatórios' : scope === 'arquivados' ? 'Nenhum relatório arquivado' : 'Nada por aqui'}
              description={scope === 'meus' ? 'Descreva o que precisa no campo acima e o agente monta um rascunho para você revisar.' : undefined}
            />
          )
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="border-b border-border last:border-0 even:bg-surface-muted/50">
                <button
                  onClick={() => go({ name: 'report', id: r.id })}
                  className="grid w-full grid-cols-[1fr_200px_150px_110px] items-center gap-4 px-4 py-2 text-left transition-colors hover:bg-primary-soft/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-base font-semibold text-primary">{r.title}</span>
                    <span className="block text-xs text-text-subtle">Código {r.code}</span>
                  </span>
                  <ReportBadges report={r} similarCount={similar.get(r.id)?.length ?? 0} />
                  <span className="flex min-w-0 items-center gap-2 text-sm text-text-muted">
                    <Avatar userId={r.ownerId} />
                    <span className="truncate">{r.ownerId === user.id ? 'Você' : userById(r.ownerId)?.name.split(' ')[0]}</span>
                  </span>
                  <span className="text-right text-sm text-text-muted">{relativeTime(r.updatedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!loading && hiddenCount > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-text-subtle">
          <EyeOff className="h-3.5 w-3.5" />
          {hiddenCount} relatório{hiddenCount > 1 ? 's' : ''} de outros grupos não aparece{hiddenCount > 1 ? 'm' : ''} para você.
        </p>
      )}
    </div>
  );
}

