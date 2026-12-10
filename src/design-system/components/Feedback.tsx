import type { ReactNode } from 'react';
import { AlertTriangle, Info, CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

/** Bloco cinza animado que ocupa o lugar do conteúdo enquanto ele carrega. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-sm bg-surface-muted', className)} />;
}

/** Estado vazio: diz por que não há nada e qual é o próximo passo. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted text-text-muted">
        {icon}
      </div>
      <p className="text-lg font-semibold text-text">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

type CalloutTone = 'info' | 'warning' | 'danger' | 'success';

const calloutStyle: Record<CalloutTone, { box: string; icon: ReactNode }> = {
  info: { box: 'bg-primary-soft border-primary/20 text-text', icon: <Info className="h-4 w-4 text-primary" /> },
  warning: {
    box: 'bg-warning-soft border-warning/25 text-text',
    icon: <AlertTriangle className="h-4 w-4 text-warning" />,
  },
  danger: { box: 'bg-danger-soft border-danger/25 text-text', icon: <XCircle className="h-4 w-4 text-danger" /> },
  success: {
    box: 'bg-success-soft border-success/25 text-text',
    icon: <CheckCircle2 className="h-4 w-4 text-success" />,
  },
};

/** Aviso dentro do conteúdo. Usado para erro, risco e confirmação de resultado. */
export function Callout({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: CalloutTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const style = calloutStyle[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-md border px-3 py-2.5', style.box, className)}
    >
      <span className="mt-0.5 shrink-0">{style.icon}</span>
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-text-muted">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
