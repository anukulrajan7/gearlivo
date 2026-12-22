import { Undo2 } from 'lucide-react';
import { Icon } from './icon.tsx';

// DS-041: a reversed entry is marked with an icon and words, never by colour or strike-through alone.
export function ReversedMark({ label }: { readonly label: string }) {
  return (
    <span data-reversed="" className="inline-flex items-center gap-2 text-caption text-muted-foreground">
      <Icon as={Undo2} size={16} />
      {label}
    </span>
  );
}
