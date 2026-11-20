'use client';

import { PrefetchLink } from '@/components/ui/prefetch-link';
import { usePathname } from 'next/navigation';
import { ChevronRight, X } from 'lucide-react';

import { BrandLogo } from '@/features/auth/components/brand-logo';
import type { NavSection } from '@/constants/navigation';
import { ROLE_LABELS, type RoleCode } from '@/constants/roles';
import { dashboardHomeFor, ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useSidebarNavigationMotion } from './use-sidebar-navigation-motion';
import { useSidebarPanelMotion } from './use-sidebar-panel-motion';

type AppSidebarProps = {
  sections: NavSection[];
  role: RoleCode | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed?: boolean;
};

function isActivePath(pathname: string, href: string): boolean {
  if (href === '/dashboard/manager/inventory' && /^\/dashboard\/manager\/(stock-movements|purchases|vendors)(\/|$)/.test(pathname)) return true;
  if (pathname === href) return true;
  if (href.endsWith('/super_admin') || href.match(/\/dashboard\/[^/]+$/)) {
    return pathname === href;
  }
  return pathname.startsWith(`${href}/`);
}

type SidebarNavProps = {
  sections: NavSection[];
  role: RoleCode | null;
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
};

function SidebarNav({
  sections,
  role,
  pathname,
  collapsed,
  onNavigate,
  onCloseMobile,
}: SidebarNavProps) {
  const homeHref = role ? dashboardHomeFor(role) : ROUTES.dashboard.root;
  const { rootRef, animateLink } = useSidebarNavigationMotion(pathname, collapsed, Boolean(onCloseMobile));

  return (
    <div ref={rootRef} className="relative z-10 flex h-full min-h-0 flex-col">
      <div data-sidebar-enter className="h-36 shrink-0 overflow-hidden px-3 pt-4 pb-3">
        {collapsed ? (
          <div className="flex w-12 flex-col items-center">
            <PrefetchLink
              href={homeHref}
              onClick={onNavigate}
              aria-label="Go to dashboard"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7B00]"
            >
              <BrandLogo
                variant="light"
                size="compact"
                src="/billvyapp_w_logo.png"
                className="h-10 w-10 shrink-0 bg-sidebar [&_img]:object-center [&_img]:mix-blend-multiply"
                priority
              />
            </PrefetchLink>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <PrefetchLink
                href={homeHref}
                onClick={onNavigate}
                aria-label="Go to dashboard"
                className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7B00]"
              >
                <BrandLogo
                  variant="light"
                  size="compact"
                  src="/billvyapp_w_logo.png"
                  className="h-20 w-28 shrink-0 bg-sidebar [&_img]:object-left [&_img]:mix-blend-multiply"
                  priority
                />
              </PrefetchLink>
              <p className="mt-1.5 px-0.5 text-[11px] leading-4 font-medium tracking-[0.14em] text-[#80623f] uppercase">
                {role ? ROLE_LABELS[role] : 'BillVyApp'}
              </p>
            </div>

            {onCloseMobile ? (
              <button
                type="button"
                className="rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7B00] lg:hidden"
                onClick={onCloseMobile}
                aria-label="Close navigation"
              >
                <X className="size-5" />
              </button>
            ) : null}
          </div>
        )}
      </div>

      <nav
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-1',

        )}
        aria-label="Primary"
      >
        <ul data-sidebar-list className="relative isolate flex flex-col gap-0.5 pb-2">
          <li aria-hidden className="pointer-events-none absolute inset-0">
            <span data-sidebar-indicator className="app-sidebar-nav-active absolute top-0 left-0 block rounded-xl opacity-0" />
          </li>
          {sections.flatMap((section) =>
            section.items.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(pathname, item.href);

              return (
                <li key={item.id}>
                  <PrefetchLink
                    data-sidebar-link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    onPointerEnter={event => { if (event.pointerType === 'mouse') animateLink(event.currentTarget, true); }}
                    onPointerLeave={event => animateLink(event.currentTarget, false)}
                    onFocus={event => animateLink(event.currentTarget, true)}
                    onBlur={event => animateLink(event.currentTarget, false)}
                    className={cn(
                      'group relative z-10 flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7B00] focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
                      active
                        ? 'font-semibold text-sidebar-accent-foreground'
                        : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
            
                    )}
                    title={item.label}
                  >
                    <Icon
                      data-sidebar-icon
                      className={cn(
                        'size-[1.05rem] shrink-0',

                        active
                          ? 'text-brand-orange'
                          : 'text-[#8a7456] group-hover:text-[#72552f]',
                      )}
                      aria-hidden
                    />
                    <>
                        <span data-sidebar-label className={cn('pointer-events-none absolute left-10 whitespace-nowrap transition-opacity duration-150 motion-reduce:transition-none', collapsed ? 'invisible opacity-0' : 'visible opacity-100')}>{item.label}</span>
                        {active && !collapsed ? (
                          <ChevronRight
                            className="ml-auto size-3.5 shrink-0 text-brand-orange"
                            aria-hidden
                          />
                        ) : null}
                    </>
                  </PrefetchLink>
                </li>
              );
            }),
          )}
        </ul>
      </nav>

      {!collapsed && role !== 'MANAGER' && role !== 'ADMIN' ? (
        <div data-sidebar-enter className="relative z-10 shrink-0 border-t border-sidebar-border p-3">
          <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/40 px-3 py-2.5 backdrop-blur-sm">
            <p className="text-sm font-semibold text-sidebar-foreground">Need Help?</p>
            <p className="mt-0.5 text-xs leading-relaxed text-sidebar-foreground/70">
              Reach platform support for franchise onboarding.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppSidebar({
  sections,
  role,
  mobileOpen,
  onCloseMobile,
  collapsed = false,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { desktopRef, drawerRef, backdropRef } = useSidebarPanelMotion(collapsed, mobileOpen, onCloseMobile);

  return (
    <>
      <aside
        ref={desktopRef}
        data-sidebar-desktop
        className={cn(
          'app-sidebar-panel relative hidden h-full shrink-0 overflow-hidden text-sidebar-foreground lg:flex lg:flex-col',
          collapsed ? 'lg:w-16' : 'app-sidebar-expanded lg:w-64',
        )}
      >
        <SidebarNav
          sections={sections}
          role={role}
          pathname={pathname}
          collapsed={collapsed}
        />
      </aside>

      <div
        inert={!mobileOpen}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label={mobileOpen ? 'Navigation menu' : undefined}
        className={cn(
          'fixed inset-0 z-50 lg:hidden',
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none',
        )}
      >
        <button
          ref={backdropRef}
          style={{ opacity: 0 }}
          type="button"
          aria-label="Close navigation overlay"
          className="absolute inset-0 bg-black/55"
          onClick={onCloseMobile}
        />
        <aside
          ref={drawerRef}
          data-sidebar-mobile
          style={{ transform: 'translateX(-105%)' }}
          className={cn(
            'app-sidebar-panel absolute inset-y-0 left-0 flex h-full w-[min(18rem,88vw)] flex-col overflow-hidden shadow-2xl',
          )}
          aria-hidden={!mobileOpen}
        >
              <SidebarNav
            sections={sections}
            role={role}
            pathname={pathname}
            collapsed={false}
            onNavigate={onCloseMobile}
            onCloseMobile={onCloseMobile}
          />
        </aside>
      </div>
    </>
  );
}
