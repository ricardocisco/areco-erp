import { cn } from '../../lib/cn';

/** Escolha única entre poucas opções, sempre visíveis. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ id: T; label: string }>;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md border border-border bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'rounded-sm px-2.5 py-1 text-sm transition-colors',
            value === o.id ? 'bg-surface-muted font-medium text-text' : 'text-text-muted hover:text-text',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
