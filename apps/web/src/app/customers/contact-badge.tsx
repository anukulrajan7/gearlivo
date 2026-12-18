import { Badge, Icon, useT } from '@gearlivo/ui-web';
import { CircleAlert, CircleCheck, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type Tone = 'good' | 'wait' | 'bad';

const toneOf: Readonly<Record<string, Tone>> = {
  'cur.contact.verified': 'good',
  'cur.contact.carried': 'good',
  'cur.contact.pending': 'wait',
  'cur.contact.unverified': 'bad',
  'cur.contact.superseded': 'wait',
  'cur.contact.cancelled': 'wait',
  'cur.contact.expired': 'wait',
  'cur.contact.erased': 'wait',
  'cur.recipient.active': 'good',
  'cur.recipient.inactive': 'wait',
};

const glyphs: Readonly<Record<Tone, LucideIcon>> = { good: CircleCheck, wait: Clock, bad: CircleAlert };

// CUR-039: "Not verified" and "Verified" carry an icon and a word, never colour alone. The spec maps this to StateBadge; the state map has no contact group yet, so this is the Badge primitive with the same rule.
export function ContactBadge({ labelKey }: { readonly labelKey: string }) {
  const t = useT();
  const tone = toneOf[labelKey] ?? 'wait';
  return (
    <Badge variant="outline" data-contact-status={labelKey}>
      <Icon as={glyphs[tone]} size={16} />
      {t(labelKey)}
    </Badge>
  );
}
