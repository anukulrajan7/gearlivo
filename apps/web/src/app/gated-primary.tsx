import { DisabledReason, PrimaryActionBar, useT } from '@gearlivo/ui-web';
import type { Button } from '@gearlivo/ui-web';
import type { ComponentProps, ReactNode } from 'react';

interface GatedPrimaryProps extends Omit<ComponentProps<typeof Button>, 'children'> {
  readonly reasonKey: string | undefined;
  readonly pendingLabel: string | undefined;
  readonly children: ReactNode;
}

// DS-027, DS-028, STD-WEB-06: the one primary action; when it cannot run the reason is words next to it and the button stays focusable.
export function GatedPrimary({ reasonKey, pendingLabel, children, ...props }: GatedPrimaryProps) {
  const t = useT();
  return (
    <PrimaryActionBar variant="inline-top">
      <PrimaryActionBar.Reason disabled={reasonKey !== undefined}>
        <DisabledReason.Target>
          <PrimaryActionBar.Primary {...(pendingLabel === undefined ? {} : { pending: pendingLabel })} {...props}>
            {children}
          </PrimaryActionBar.Primary>
        </DisabledReason.Target>
        <DisabledReason.Text>{reasonKey === undefined ? '' : t(reasonKey)}</DisabledReason.Text>
      </PrimaryActionBar.Reason>
    </PrimaryActionBar>
  );
}
