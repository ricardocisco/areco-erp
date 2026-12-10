import { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '../../design-system';

export function AskAgentField({
  id,
  label,
  placeholder,
  buttonLabel,
  onAsk,
  className,
}: {
  id: string;
  label: string;
  placeholder: string;
  buttonLabel: string;
  onAsk: (text: string) => void;
  className?: string;
}) {
  const [text, setText] = useState('');

  return (
    <form
      className={`flex items-center gap-2 rounded-md border border-border-strong bg-surface p-1 pl-3 transition-colors hover:border-text-subtle focus-within:border-ai focus-within:ring-2 focus-within:ring-ai/20 ${className ?? ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        onAsk(text);
        setText('');
      }}
    >
      <Sparkles className="h-4 w-4 shrink-0 text-ai" aria-hidden />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="h-9 min-w-0 flex-1 bg-transparent text-base text-text placeholder:text-text-subtle focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      <Button type="submit" variant="ai" disabled={!text.trim()} icon={<ArrowRight className="h-4 w-4" />}>
        {buttonLabel}
      </Button>
    </form>
  );
}
