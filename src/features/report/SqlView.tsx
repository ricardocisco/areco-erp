import { useState } from 'react';
import { Code2, ChevronDown } from 'lucide-react';
import type { DraftSpec } from '../../data/types';
import { cn } from '../../lib/cn';
import { toSql } from '../../lib/sql';

/**
 * Modo avançado: mostra a consulta equivalente, só para leitura.
 * Fica fechado por padrão (revelação progressiva) e serve ao consultor
 * e a quem quer conferir. A edição livre de SQL continua no editor atual.
 */
export function SqlView({ spec, fieldIds }: { spec: DraftSpec; fieldIds: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border border-border">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-text-muted hover:text-text"
      >
        <Code2 className="h-4 w-4" />
        Ver como consulta (modo avançado, só leitura)
        <ChevronDown className={cn('ml-auto h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <pre className="overflow-x-auto border-t border-border bg-surface-muted/60 px-3 py-3 font-mono text-xs leading-5 text-text">
          {toSql(spec, fieldIds)}
        </pre>
      )}
    </div>
  );
}
