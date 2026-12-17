import { FlashList } from '@shopify/flash-list';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useCopy } from '../../copy/copy-provider.tsx';
import { Text } from '../../primitives/text.tsx';

export type RecordListRow<T> =
  | { kind: 'header'; id: string; copyKey: string }
  | { kind: 'item'; id: string; item: T };

interface RecordListProps<T> {
  rows: readonly RecordListRow<T>[];
  renderItem: (item: T) => ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
}

function SectionHeader({ copyKey }: { copyKey: string }) {
  const { t } = useCopy();
  return (
    <Text variant="label" accessibilityRole="header" className="px-4 pt-4 text-muted-foreground">
      {t(copyKey)}
    </Text>
  );
}

// STD-RN-12, STD-RN-13: FlashList with stable keys; the rows arrive already ordered and grouped by the
// SDK query, so nothing here sorts or filters. Section headers are labels, never draggable lanes.
export function RecordList<T>({ rows, renderItem, header, footer, empty }: RecordListProps<T>) {
  const { t } = useCopy();
  const count = rows.filter((row) => row.kind === 'item').length;
  return (
    <View accessible={false} accessibilityRole="list" accessibilityLabel={t('common.table.rows', { count })} className="flex-1">
      <FlashList
        data={rows}
        keyExtractor={(row) => row.id}
        getItemType={(row) => row.kind}
        renderItem={({ item: row }) => (row.kind === 'header' ? <SectionHeader copyKey={row.copyKey} /> : <>{renderItem(row.item)}</>)}
        ListHeaderComponent={header === undefined ? null : <View>{header}</View>}
        ListFooterComponent={footer === undefined ? null : <View>{footer}</View>}
        ListEmptyComponent={empty === undefined ? null : <View>{empty}</View>}
      />
    </View>
  );
}
