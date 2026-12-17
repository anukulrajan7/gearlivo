import { createContext, use, useId, useRef } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { useT } from '../../lib/ui-context.tsx';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../../primitives/alert-dialog.tsx';
import { Button } from '../../primitives/button.tsx';

interface ConfirmState {
  onConfirm: () => void;
  needsConnection: boolean;
  reasonId: string;
}

const ConfirmContext = createContext<ConfirmState | undefined>(undefined);

function useConfirm(): ConfirmState {
  const value = use(ConfirmContext);
  if (value === undefined) throw new Error('ConfirmDangerous parts live inside <ConfirmDangerous>.');
  return value;
}

export interface ConfirmDangerousProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  needsConnection?: boolean;
  children: ReactNode;
}

// DS-029: Radix AlertDialog gives role=alertdialog, a focus trap, Esc to cancel and focus on Cancel first.
function ConfirmDangerousRoot({ open, onOpenChange, onConfirm, needsConnection = false, children }: ConfirmDangerousProps) {
  const reasonId = useId();
  const opener = useRef<HTMLElement | null>(null);
  return (
    <ConfirmContext value={{ onConfirm, needsConnection, reasonId }}>
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent
          className="flex flex-wrap items-center justify-end gap-2"
          onOpenAutoFocus={() => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            const target = opener.current;
            if (target === null || !target.isConnected || target === document.body) return;
            event.preventDefault();
            target.focus();
          }}
        >
          {children}
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext>
  );
}

function ConfirmDangerousTitle(props: ComponentProps<typeof AlertDialogTitle>) {
  return <AlertDialogTitle className="w-full" {...props} />;
}

function ConfirmDangerousConsequence(props: ComponentProps<typeof AlertDialogDescription>) {
  return <AlertDialogDescription className="mb-2 w-full" {...props} />;
}

function ConfirmDangerousCancel({ children, ...props }: ComponentProps<typeof AlertDialogCancel>) {
  const t = useT();
  return <AlertDialogCancel {...props}>{children ?? t('common.confirm.cancel')}</AlertDialogCancel>;
}

function ConfirmDangerousConfirm({ className, children, ...props }: Omit<ComponentProps<typeof Button>, 'onClick'>) {
  const t = useT();
  const { onConfirm, needsConnection, reasonId } = useConfirm();
  return (
    <>
      {needsConnection ? (
        <p id={reasonId} className="text-caption text-muted-foreground">
          {t('common.offline.needsConnection')}
        </p>
      ) : null}
      <Button
        variant="destructive"
        className={cn(className)}
        aria-disabled={needsConnection ? true : undefined}
        aria-describedby={needsConnection ? reasonId : undefined}
        onClick={() => {
          if (!needsConnection) onConfirm();
        }}
        {...props}
      >
        {children}
      </Button>
    </>
  );
}

export const ConfirmDangerous = Object.assign(ConfirmDangerousRoot, {
  Title: ConfirmDangerousTitle,
  Consequence: ConfirmDangerousConsequence,
  Confirm: ConfirmDangerousConfirm,
  Cancel: ConfirmDangerousCancel,
});
