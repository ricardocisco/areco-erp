import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clock3,
  FileSpreadsheet,
  Info,
  Mail,
  MessageCircle,
  MessagesSquare,
  PauseCircle,
  Plug,
  Webhook,
  XCircle,
} from 'lucide-react';
import { Badge } from '../../design-system';
import type { AgentDef, ApprovalMode, AutomationStatus, IntegrationId, IntegrationStatus, RunStatus } from '../../data/types';
import type { Issue } from '../../lib/automation';
import { cn } from '../../lib/cn';

export function PageHeader({ title, description, actions }: { title: ReactNode; description: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-2xl font-semibold text-text">{title}</h1>
        <p className="mt-0.5 text-base text-text-muted">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <div className={cn('mx-auto px-6 py-5', narrow ? 'max-w-5xl' : 'max-w-6xl')}>{children}</div>;
}

const INTEGRATION_ICON: Record<IntegrationId, ReactNode> = {
  int_email: <Mail className="h-4 w-4" />,
  int_teams: <MessagesSquare className="h-4 w-4" />,
  int_whatsapp: <MessageCircle className="h-4 w-4" />,
  int_planilhas: <FileSpreadsheet className="h-4 w-4" />,
  int_webhook: <Webhook className="h-4 w-4" />,
};

export function IntegrationIcon({ id, className }: { id: IntegrationId; className?: string }) {
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-muted text-text-muted', className)}>
      {INTEGRATION_ICON[id] ?? <Plug className="h-4 w-4" />}
    </span>
  );
}

export function IntegrationStatusBadge({ status }: { status: IntegrationStatus }) {
  if (status === 'conectada') return <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Conectada</Badge>;
  if (status === 'erro') return <Badge tone="danger" icon={<XCircle className="h-3 w-3" />}>Com erro</Badge>;
  return <Badge icon={<CircleDashed className="h-3 w-3" />}>Desconectada</Badge>;
}

export function AgentStatusBadge({ agent }: { agent: AgentDef }) {
  if (agent.status === 'pausado') return <Badge tone="warning" icon={<PauseCircle className="h-3 w-3" />}>Pausado</Badge>;
  return <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Ativo</Badge>;
}

export function AutomationStatusBadge({ status }: { status: AutomationStatus }) {
  if (status === 'ativa') return <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Ativa</Badge>;
  if (status === 'erro') return <Badge tone="danger" icon={<XCircle className="h-3 w-3" />}>Com erro</Badge>;
  return <Badge tone="warning" icon={<PauseCircle className="h-3 w-3" />}>Pausada</Badge>;
}

const RUN_STATUS: Record<RunStatus, { label: string; tone: 'success' | 'danger' | 'warning' | 'neutral'; icon: ReactNode }> = {
  sucesso: { label: 'Enviado', tone: 'success', icon: <CheckCircle2 className="h-3 w-3" /> },
  falha: { label: 'Falhou', tone: 'danger', icon: <XCircle className="h-3 w-3" /> },
  aguardando: { label: 'Esperando aprovação', tone: 'warning', icon: <Clock3 className="h-3 w-3" /> },
  descartada: { label: 'Descartado', tone: 'neutral', icon: <CircleDashed className="h-3 w-3" /> },
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const style = RUN_STATUS[status];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {style.label}
    </Badge>
  );
}

export const APPROVAL_LABEL: Record<ApprovalMode, { label: string; description: string }> = {
  sempre: { label: 'Antes de todo envio', description: 'Quem criou a automação lê e aprova cada envio.' },
  primeira_vez: { label: 'Só no primeiro envio', description: 'O primeiro envio de cada automação espera aprovação; depois segue sozinho.' },
  nunca: { label: 'Não pede', description: 'Para envios internos de rotina, sem dados pessoais.' },
};

const ISSUE_STYLE = {
  erro: { icon: <XCircle className="h-4 w-4 text-danger" />, label: 'Impede ativar' },
  aviso: { icon: <AlertTriangle className="h-4 w-4 text-warning" />, label: 'Atenção' },
  info: { icon: <Info className="h-4 w-4 text-primary" />, label: 'Para saber' },
};

export function IssueList({ issues, emptyText }: { issues: Issue[]; emptyText?: string }) {
  if (issues.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-text-muted">
        <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
        {emptyText ?? 'Tudo certo.'}
      </p>
    );
  }
  const ordered = [...issues].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
  return (
    <ul className="space-y-2">
      {ordered.map((issue) => (
        <li key={issue.text} className="flex gap-2 text-sm">
          <span className="mt-0.5 shrink-0" aria-hidden>
            {ISSUE_STYLE[issue.level].icon}
          </span>
          <span className="min-w-0">
            <span className="sr-only">{ISSUE_STYLE[issue.level].label}: </span>
            <span className={issue.level === 'erro' ? 'text-text' : 'text-text-muted'}>{issue.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const ORDER = { erro: 0, aviso: 1, info: 2 };

export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-text-subtle">{label}</dt>
      <dd className="min-w-0 text-text">{children}</dd>
    </div>
  );
}

export function SelectField({
  id,
  value,
  onChange,
  children,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 w-full rounded-md border border-border-strong bg-surface px-2 text-base text-text hover:border-text-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-surface-muted"
    >
      {children}
    </select>
  );
}

export const joinList = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}` : items[0] ?? '');
