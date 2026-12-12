import { View } from 'react-native';
import { formatOrgDate, formatPlainDate } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { Text } from '../../primitives/text.tsx';

interface OrgDateProps {
  value: string;
  kind: 'date' | 'datetime';
  daysOverdue?: number;
}

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

function OrgTz() {
  const { t, orgTimeZone } = useCopy();
  return <Text variant="caption">{t('common.date.orgTz', { timezone: orgTimeZone })}</Text>;
}

// DS-031: a calendar date (YYYY-MM-DD) never shifts; an instant is shown in the organization zone,
// never the device zone. "N days overdue" is counted by the domain and passed in.
function OrgDateRoot({ value, kind, daysOverdue }: OrgDateProps) {
  const { t, locale, orgTimeZone } = useCopy();
  const text = PLAIN_DATE.test(value) ? formatPlainDate(value, locale) : formatOrgDate(value, orgTimeZone, kind === 'date' ? 'date' : 'dateTime', locale);
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <View>
      <Text>{text}</Text>
      {daysOverdue === undefined ? null : <Text variant="caption">{t('common.date.daysOverdue', { count: daysOverdue })}</Text>}
      {deviceZone === orgTimeZone ? null : <OrgTz />}
    </View>
  );
}

export const OrgDate = Object.assign(OrgDateRoot, { Tz: OrgTz });
