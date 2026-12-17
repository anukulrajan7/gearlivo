import { Children, isValidElement } from 'react';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { lookupState } from '@gearlivo/tokens';
import { useCopy } from '../../copy/copy-provider.tsx';
import { cn } from '../../lib/cn.ts';
import { Text } from '../../primitives/text.tsx';
import { OrgDate } from '../org-date/org-date.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

interface AssetCardProps {
  variant?: 'row' | 'compact' | 'selected' | 'unit';
  title: string;
  serial: string;
  state: { group: string; value: string };
  onPress: () => void;
  children?: ReactNode;
}

function CardImage({ children }: { children: ReactNode }) {
  return <View className="h-12 w-12 overflow-hidden rounded-md bg-muted">{children}</View>;
}

function CardTitle({ children }: { children: string }) {
  return <Text variant="titleCard">{children}</Text>;
}

// DS-075: on the unit card the last four serial characters are large mono so a unit is told apart at
// arm's length. Everywhere else the full serial is small mono.
function CardSerial({ serial, large = false }: { serial: string; large?: boolean }) {
  if (large) {
    return (
      <View>
        <Text variant="monoXl">{serial.slice(-4)}</Text>
        <Text variant="monoSm">{serial}</Text>
      </View>
    );
  }
  return <Text variant="monoSm">{serial}</Text>;
}

function CardState({ group, value }: { group: string; value: string }) {
  return <StateBadge group={group} value={value} context="row" size="sm" />;
}

function CardCustodian({ children }: { children: string }) {
  return <Text variant="caption">{children}</Text>;
}

function CardDue({ value }: { value: string }) {
  return <OrgDate value={value} kind="date" />;
}

function CardAction({ children }: { children: ReactNode }) {
  return <View className="min-h-lg justify-center">{children}</View>;
}

// DS-019: the card is one button, not nested buttons, and its name is title, serial and state. The Action
// slot sits beside the button, never inside it.
function AssetCardRoot({ variant = 'row', title, serial, state, onPress, children }: AssetCardProps) {
  const { t } = useCopy();
  const entry = lookupState(state.group, state.value);
  const name = `${title}, ${serial}, ${t(entry.copyKey)}`;
  const parts = Children.toArray(children);
  const action = parts.filter((part) => isValidElement(part) && part.type === CardAction);
  const inside = parts.filter((part) => !(isValidElement(part) && part.type === CardAction));
  return (
    <View className={cn('flex-row items-center gap-2 rounded-lg border border-border bg-card', variant === 'selected' && 'border-ring bg-accent')}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} className={cn('min-h-lg flex-1 gap-2', variant === 'compact' ? 'p-2' : 'p-4')}>
        <CardTitle>{title}</CardTitle>
        <CardSerial serial={serial} large={variant === 'unit'} />
        <CardState group={state.group} value={state.value} />
        {inside}
      </Pressable>
      {action}
    </View>
  );
}

export const AssetCard = Object.assign(AssetCardRoot, {
  Image: CardImage,
  Title: CardTitle,
  Serial: CardSerial,
  State: CardState,
  Custodian: CardCustodian,
  Due: CardDue,
  Action: CardAction,
});
