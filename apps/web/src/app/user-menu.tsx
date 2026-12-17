import { CircleUser } from 'lucide-react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Icon, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { SignOutDialog } from './sign-out-dialog.tsx';

// SHL-020: Profile & sessions and Sign out. No org switcher in v1 (SHL-022 is v1.x); no "Unsynced changes" until its screen exists (plan section 7, point 8).
export function UserMenu({ name }: { readonly name: string }) {
  const t = useT();
  const [signOutOpen, setSignOutOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label={t('shl.userMenu.label', { name })}>
            <Icon as={CircleUser} size={20} />
            <span className="hidden md:inline">{name}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link to="/account">{t('shl.more.profile')}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setSignOutOpen(true);
            }}
          >
            {t('shl.more.signOut')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
    </>
  );
}
