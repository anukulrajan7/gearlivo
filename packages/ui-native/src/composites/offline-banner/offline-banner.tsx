import { WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { CopyText } from '../../copy/copy-text.tsx';
import { useCopy } from '../../copy/copy-provider.tsx';
import { Icon } from '../../lib/theme.tsx';
import { cn } from '../../lib/cn.ts';
import { Button } from '../../primitives/button.tsx';

const WHAT_WORKS_KEY = 'common.offline.whatWorks';
const WHAT_WORKS_BODY_KEY = 'common.offline.whatWorksBody';

interface OfflineBannerProps {
  variant: 'app' | 'inline' | 'compact';
  visible: boolean;
  children?: ReactNode;
}

function BannerMessage({ copyKey }: { copyKey: string }) {
  return <CopyText copyKey={copyKey} variant="label" className="flex-1" accessibilityLiveRegion="polite" />;
}

function BannerAction({ copyKey, onPress }: { copyKey: string; onPress: () => void }) {
  const { t } = useCopy();
  return <Button variant="outline" label={t(copyKey)} onPress={onPress} />;
}

// DS-056: compact is one short message plus a "What works?" toggle. It announces once per connectivity
// change and never on toggle. Offline is expected, so it uses the neutral role, not danger red.
function OfflineBannerRoot({ variant, visible, children }: OfflineBannerProps) {
  const { t } = useCopy();
  const [expanded, setExpanded] = useState(false);
  const messageKey = variant === 'compact' ? 'common.offline.bannerCompact' : 'common.offline.banner';
  const message = t(messageKey);
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (wasVisible.current === visible) return;
    wasVisible.current = visible;
    if (visible) AccessibilityInfo.announceForAccessibility(message);
  }, [visible, message]);

  if (!visible) return null;
  return (
    <View className={cn('gap-2 border-b border-border bg-neutral-subtle p-4', variant === 'inline' && 'rounded-md border')}>
      <View className="flex-row items-center gap-2">
        <Icon glyph={WifiOff} color="neutral-icon" size={20} />
        <BannerMessage copyKey={messageKey} />
        {children}
      </View>
      {variant === 'compact' ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(WHAT_WORKS_KEY)}
            accessibilityState={{ expanded }}
            className="min-h-lg justify-center"
            onPress={() => {
              setExpanded((current) => !current);
            }}
          >
            <CopyText copyKey={WHAT_WORKS_KEY} variant="label" className="text-link" />
          </Pressable>
          {expanded ? <CopyText copyKey={WHAT_WORKS_BODY_KEY} /> : null}
        </>
      ) : null}
    </View>
  );
}

export const OfflineBanner = Object.assign(OfflineBannerRoot, { Message: BannerMessage, Action: BannerAction });
