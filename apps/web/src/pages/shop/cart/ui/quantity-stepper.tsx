import { useId, useState } from 'react';
import { MinusIcon, PlusIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

interface QuantityStepperProps {
  /** Names the control for assistive tech, such as the product name. */
  subject: string;
  value: number;
  max: number;
  onChange: (quantity: number) => void;
}

/**
 * Quantity control: a minus button, a number field and a plus button, all labelled. Typing
 * commits when the field loses focus or on Enter, and the value always stays between 1 and `max`.
 */
export function QuantityStepper({ subject, value, max, onChange }: QuantityStepperProps) {
  const inputId = useId();
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) return;
    const parsed = Number.parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(parsed)) onChange(Math.min(Math.max(parsed, 1), max));
  }

  return (
    <div role="group" aria-label={`Quantity of ${subject}`} className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className="size-10"
        aria-label={`Decrease quantity of ${subject}`}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <Label htmlFor={inputId} className="sr-only">
        Quantity of {subject}
      </Label>
      <Input
        id={inputId}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        className="h-10 w-14 text-center text-base tabular-nums"
      />
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className="size-10"
        aria-label={`Increase quantity of ${subject}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
