import { useId, useRef } from 'react';
import type { PointerEvent } from 'react';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { Checkbox } from '../../primitives/checkbox.tsx';
import { Input } from '../../primitives/input.tsx';
import { Label } from '../../primitives/label.tsx';
import { RadioGroup, RadioGroupItem } from '../../primitives/radio-group.tsx';

const DRAW: SignatureMethod = 'draw';
const TYPED: SignatureMethod = 'typed';

export type SignatureMethod = 'draw' | 'typed';

export interface SignaturePadProps {
  method: SignatureMethod;
  onMethodChange: (method: SignatureMethod) => void;
  drawn: boolean;
  onDrawnChange: (dataUrl: string | undefined) => void;
  name: string;
  onNameChange: (name: string) => void;
  confirmed: boolean;
  onConfirmedChange: (confirmed: boolean) => void;
  nameError?: boolean;
  disabled?: boolean;
}

// GP-047: a typed name is an equal method, never a fallback, because a canvas cannot be used by keyboard. The typed path keeps its confirm checkbox.
export function SignaturePad({ method, onMethodChange, drawn, onDrawnChange, name, onNameChange, confirmed, onConfirmedChange, nameError = false, disabled = false }: SignaturePadProps) {
  const t = useT();
  const base = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  function point(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function start(event: PointerEvent<HTMLCanvasElement>): void {
    if (disabled) return;
    const context = canvas.current?.getContext('2d');
    if (context === null || context === undefined) return;
    drawing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.strokeStyle = getComputedStyle(event.currentTarget).color;
    context.beginPath();
    context.moveTo(x, y);
  }

  function move(event: PointerEvent<HTMLCanvasElement>): void {
    if (!drawing.current) return;
    const context = canvas.current?.getContext('2d');
    if (context === null || context === undefined) return;
    const { x, y } = point(event);
    context.lineTo(x, y);
    context.stroke();
  }

  function end(): void {
    if (!drawing.current) return;
    drawing.current = false;
    onDrawnChange(canvas.current?.toDataURL('image/png'));
  }

  function clear(): void {
    const element = canvas.current;
    element?.getContext('2d')?.clearRect(0, 0, element.width, element.height);
    onDrawnChange(undefined);
  }

  return (
    <div data-signature-pad="" className="flex flex-col gap-4">
      <RadioGroup
        aria-label={t('gp.signature.method')}
        orientation="horizontal"
        className="flex flex-wrap gap-4"
        value={method}
        disabled={disabled}
        onValueChange={(next) => {
          if (next === 'draw' || next === 'typed') onMethodChange(next);
        }}
      >
        <div className="flex items-center gap-2">
          <RadioGroupItem value={DRAW} id={`${base}-draw`} />
          <Label htmlFor={`${base}-draw`}>{t('gp.handover.ackSign')}</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value={TYPED} id={`${base}-typed`} />
          <Label htmlFor={`${base}-typed`}>{t('gp.handover.ackTyped')}</Label>
        </div>
      </RadioGroup>
      {method === 'draw' ? (
        <div className="flex flex-col gap-2">
          <canvas
            ref={canvas}
            role="img"
            aria-label={t(drawn ? 'gp.signature.drawn' : 'gp.signature.blank')}
            width={480}
            height={160}
            className="h-40 w-full touch-none rounded-sm border border-input bg-card text-foreground"
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          />
          <div>
            <Button variant="outline" size="sm" disabled={disabled || !drawn} onClick={clear}>
              {t('gp.signature.clear')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-name`} requirement="required">
            {t('gp.handover.ackName')}
          </Label>
          <Input
            id={`${base}-name`}
            value={name}
            autoComplete="name"
            disabled={disabled}
            invalid={nameError}
            {...(nameError ? { describedBy: `${base}-name-error` } : {})}
            onChange={(event) => { onNameChange(event.target.value); }}
          />
          {nameError ? (
            <p id={`${base}-name-error`} role="alert" className="text-caption text-danger-subtle-foreground">
              {t('gp.ack.nameRequired')}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <Checkbox id={`${base}-confirm`} checked={confirmed} disabled={disabled} onCheckedChange={(next) => { onConfirmedChange(next === true); }} />
            <Label htmlFor={`${base}-confirm`}>{t('gp.handover.ackConfirmBox')}</Label>
          </div>
        </div>
      )}
    </div>
  );
}
