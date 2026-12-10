/*
 * Componentes do domínio reaproveitados em várias telas.
 */
import type { ReactNode } from 'react';
import { Archive, BadgeCheck, FileClock, Lock, Sparkles } from 'lucide-react';
import { Badge } from '../../design-system';
import { MODULE_LABEL } from '../../data/catalog';
import { userById } from '../../data/seed';
import type { Report } from '../../data/types';
import { cn } from '../../lib/cn';

export function Avatar({ userId, size = 'sm' }: { userId: string; size?: 'sm' | 'md' }) {
  const user = userById(userId);
  return (
    <span
      title={user?.name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-surface-muted font-semibold text-text-muted',
        size === 'sm' ? 'h-6 w-6 text-xs' : 'h-8 w-8 text-sm',
      )}
    >
      {user?.initials ?? '?'}
    </span>
  );
}

export function ReportBadges({ report, similarCount = 0 }: { report: Report; similarCount?: number }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge>{MODULE_LABEL[report.module]}</Badge>
      {report.official && (
        <Badge tone="success" icon={<BadgeCheck className="h-3 w-3" />}>
          Oficial
        </Badge>
      )}
      {report.status === 'rascunho' && (
        <Badge tone="warning" icon={<FileClock className="h-3 w-3" />}>
          Rascunho pessoal
        </Badge>
      )}
      {report.status === 'arquivado' && (
        <Badge icon={<Archive className="h-3 w-3" />}>Arquivado</Badge>
      )}
      {similarCount > 0 && <Badge tone="warning">{similarCount} parecido{similarCount > 1 ? 's' : ''}</Badge>}
    </span>
  );
}

/** Marca o que veio do agente e ainda não foi tocado pela pessoa. */
export function AiMark({ label = 'Sugerido pelo agente' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ai" title={label}>
      <Sparkles className="h-3 w-3" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Bloqueio explicado: o que não pode, por quê e o caminho para conseguir. */
export function PermissionLock({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-start gap-1.5 text-sm text-text-muted', className)}>
      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
      <span>{children}</span>
    </span>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h4 className="text-sm font-semibold uppercase tracking-wide text-text-subtle">{children}</h4>
      {aside}
    </div>
  );
}
