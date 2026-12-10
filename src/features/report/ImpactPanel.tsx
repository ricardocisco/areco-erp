import { Bot, FileText } from 'lucide-react';
import { Callout } from '../../design-system';
import type { Dependents } from '../../lib/impact';
import { plural } from '../../lib/format';

/** Lista do que seria afetado. Aparece antes de salvar, não depois. */
export function DependentsList({ dependents }: { dependents: Dependents }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {dependents.reports.map((r) => (
        <li key={r.id} className="flex items-center gap-2 text-sm text-text">
          <FileText className="h-3.5 w-3.5 shrink-0 text-text-subtle" />
          {r.title} <span className="text-text-subtle">· {r.code}</span>
        </li>
      ))}
      {dependents.automations.map((a) => (
        <li key={a.id} className="flex items-center gap-2 text-sm text-text">
          <Bot className="h-3.5 w-3.5 shrink-0 text-text-subtle" />
          {a.name} <span className="text-text-subtle">· automação, {a.schedule.toLowerCase()}</span>
        </li>
      ))}
    </ul>
  );
}

export function ImpactPanel({ others, mode }: { others: Dependents; mode: 'new' | 'edit' }) {
  const total = others.reports.length + others.automations.length;

  if (mode === 'new') {
    return (
      <Callout tone="success" title="Não afeta nada que já existe">
        Este relatório terá uma consulta só dele. Nenhum outro relatório ou automação muda.
      </Callout>
    );
  }

  if (total === 0) {
    return (
      <Callout tone="success" title="Só este relatório muda">
        A consulta não é usada por outros relatórios nem por automações.
      </Callout>
    );
  }

  return (
    <Callout tone="warning" title={`A consulta deste relatório também alimenta ${describe(others)}`}>
      Alterar a consulta muda todos eles ao mesmo tempo. Por isso o caminho padrão é salvar uma cópia sua.
      <DependentsList dependents={others} />
    </Callout>
  );
}

export function describe(d: Dependents) {
  const parts = [];
  if (d.reports.length) parts.push(plural(d.reports.length, 'outro relatório', 'outros relatórios'));
  if (d.automations.length) parts.push(plural(d.automations.length, 'automação', 'automações'));
  return parts.join(' e ');
}

