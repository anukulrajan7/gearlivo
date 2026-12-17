// Reduced shadcn/ui Sidebar (new-york-v4 names): fixed-width navigation, no mobile sheet, no cookie. SHL-S03 owns the frame.
import { Slot } from 'radix-ui';
import { createContext, use, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';

interface SidebarState {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

const SidebarContext = createContext<SidebarState | undefined>(undefined);

export function useSidebar(): SidebarState {
  const value = use(SidebarContext);
  if (value === undefined) throw new Error('useSidebar needs <SidebarProvider>.');
  return value;
}

export function SidebarProvider({ defaultCollapsed = false, children }: { defaultCollapsed?: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return <SidebarContext value={{ collapsed, setCollapsed }}>{children}</SidebarContext>;
}

export function Sidebar({ className, ...props }: ComponentProps<'nav'>) {
  const { collapsed } = useSidebar();
  return (
    <nav
      data-slot="sidebar"
      data-collapsed={collapsed}
      className={cn('flex h-full w-64 shrink-0 flex-col border-r border-border bg-card text-card-foreground data-[collapsed=true]:w-16', className)}
      {...props}
    />
  );
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sidebar-header" className={cn('flex flex-col gap-2 p-4', className)} {...props} />;
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sidebar-content" className={cn('flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-2', className)} {...props} />;
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sidebar-footer" className={cn('flex flex-col gap-2 p-4', className)} {...props} />;
}

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sidebar-group" className={cn('flex flex-col gap-2', className)} {...props} />;
}

export function SidebarGroupLabel({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="sidebar-group-label" className={cn('px-2 text-caption text-muted-foreground', className)} {...props} />;
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>) {
  return <ul data-slot="sidebar-menu" className={cn('flex flex-col gap-2', className)} {...props} />;
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<'li'>) {
  return <li data-slot="sidebar-menu-item" className={cn('relative', className)} {...props} />;
}

export function SidebarMenuButton({
  asChild = false,
  isActive = false,
  className,
  ...props
}: ComponentProps<'button'> & { asChild?: boolean; isActive?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="sidebar-menu-button"
      data-active={isActive}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex min-h-8 w-full items-center gap-2 rounded-sm px-2 text-body text-foreground outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[active=true]:border-l-2 data-[active=true]:border-nav-marker data-[active=true]:bg-accent',
        className,
      )}
      {...props}
    />
  );
}
