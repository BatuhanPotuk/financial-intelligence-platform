import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Bot,
  FileText,
  Landmark,
  LayoutDashboard,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { HealthConnectionStatus, UseHealthStatusResult } from '@/hooks/useHealthStatus';
import { NAV_ITEMS, type NavIconName } from '@/lib/navigation';
import { cn } from '@/lib/utils';

export interface SidebarProps {
  isOpen: boolean;
  isDesktop: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement>;
  healthState: UseHealthStatusResult;
  version?: string;
}

const NAV_ICON_MAP: Record<NavIconName, LucideIcon> = {
  LayoutDashboard,
  ScanSearch,
  ShieldAlert,
  Bot,
  FileText,
};

interface HealthPillStyle {
  label: string;
  dotClass: string;
  pillClass: string;
}

const HEALTH_STATUS_STYLES: Record<HealthConnectionStatus, HealthPillStyle> = {
  standby: {
    label: 'API Standby',
    dotClass: 'bg-text-secondary',
    pillClass: 'border-border-subtle bg-elevated text-text-secondary',
  },
  connected: {
    label: 'API Connected',
    dotClass: 'bg-status-success',
    pillClass: 'border-status-success/30 bg-status-success/15 text-status-success-fg',
  },
  degraded: {
    label: 'API Degraded',
    dotClass: 'bg-status-warning',
    pillClass: 'border-status-warning/30 bg-status-warning/15 text-status-warning-fg',
  },
  checking: {
    label: 'Checking API',
    dotClass: 'bg-accent-secondary animate-pulse motion-reduce:animate-none',
    pillClass: 'border-border-subtle bg-elevated text-text-secondary',
  },
  offline: {
    label: 'API Offline',
    dotClass: 'bg-status-danger',
    pillClass: 'border-status-danger/35 bg-status-danger/10 text-status-danger-fg',
  },
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function Sidebar({
  isOpen,
  isDesktop,
  onClose,
  returnFocusRef,
  healthState,
  version = 'v0.5.0',
}: SidebarProps) {
  const sidebarRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isDesktop || !isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        returnFocusRef?.current?.focus();
        return;
      }

      if (event.key === 'Tab') {
        const container = sidebarRef.current;
        if (!container) {
          return;
        }

        const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (element) => {
            if (element.hasAttribute('disabled') || element.getAttribute('aria-hidden') === 'true') {
              return false;
            }
            const style = window.getComputedStyle(element);
            return style.display !== 'none' && style.visibility !== 'hidden';
          },
        );

        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const firstFocusable = focusables[0];
        const lastFocusable = focusables[focusables.length - 1];
        const activeElement = document.activeElement as HTMLElement | null;

        if (!activeElement || !container.contains(activeElement)) {
          event.preventDefault();
          (event.shiftKey ? lastFocusable : firstFocusable).focus();
          return;
        }

        if (event.shiftKey && activeElement === firstFocusable) {
          event.preventDefault();
          lastFocusable.focus();
        } else if (!event.shiftKey && activeElement === lastFocusable) {
          event.preventDefault();
          firstFocusable.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isDesktop, isOpen, onClose, returnFocusRef]);

  const healthMeta = HEALTH_STATUS_STYLES[healthState.status];
  const healthTooltip = healthState.health
    ? `${healthState.health.app_name} (${healthState.health.environment}) — DB: ${healthState.health.database}`
    : healthState.error ?? 'Backend API health status';

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => {
          onClose();
          returnFocusRef?.current?.focus();
        }}
        className={cn(
          'fixed inset-0 z-40 bg-canvas/80 backdrop-blur-sm transition-opacity duration-drawer ease-out-ui lg:hidden',
          isOpen ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible',
        )}
      />

      <aside
        ref={sidebarRef}
        id="app-sidebar"
        aria-label="Primary navigation"
        aria-hidden={!isDesktop && !isOpen}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-sidebar flex-col border-r border-sidebar-border bg-sidebar text-text-primary drawer-transition',
          'lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:shrink-0 lg:translate-x-0 lg:opacity-100 lg:visible lg:pointer-events-auto',
          isOpen
            ? 'translate-x-0 opacity-100 visible pointer-events-auto'
            : '-translate-x-full opacity-0 invisible pointer-events-none',
        )}
      >
        <div className="flex h-navbar shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-4">
          <Link
            to="/"
            onClick={() => {
              if (!isDesktop) {
                onClose();
              }
            }}
            className="flex min-w-0 items-center gap-3 rounded-button py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground shadow-sm"
              aria-hidden="true"
            >
              <Landmark className="h-5 w-5" aria-hidden={true} />
            </span>
            <span className="min-w-0 truncate font-display text-sm font-bold tracking-tight text-text-primary">
              Financial Intelligence
            </span>
          </Link>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => {
              onClose();
              returnFocusRef?.current?.focus();
            }}
            aria-label="Close navigation"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-button text-text-secondary hover:bg-elevated hover:text-text-primary press-feedback lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden={true} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <p
            id="workspace-nav-label"
            className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-accent-text"
          >
            WORKSPACE
          </p>
          <nav aria-labelledby="workspace-nav-label" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = NAV_ICON_MAP[item.iconName];
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={() => {
                    if (!isDesktop) {
                      onClose();
                    }
                  }}
                  className={({ isActive }) =>
                    cn(
                      'group flex min-h-[44px] items-center gap-3 rounded-button px-3 py-2 text-sm font-medium press-feedback',
                      isActive
                        ? 'bg-nav-pill-bg text-nav-pill-fg shadow-sm'
                        : 'text-text-secondary hover:bg-elevated/80 hover:text-text-primary',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive
                            ? 'text-nav-pill-fg'
                            : 'text-text-secondary group-hover:text-text-primary',
                        )}
                        aria-hidden={true}
                      />
                      <span className="min-w-0 truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="shrink-0 border-t border-sidebar-border px-4 py-3">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="shrink-0 text-xs font-medium text-text-secondary tabular-nums">
              {version}
            </span>
            <button
              type="button"
              onClick={() => {
                void healthState.refresh();
              }}
              aria-label={`Backend status: ${healthMeta.label}. Click to refresh.`}
              title={healthTooltip}
              className={cn(
                'inline-flex min-h-[44px] sm:min-h-[28px] min-w-0 items-center gap-1.5 rounded-badge border px-2.5 py-2 sm:py-1 text-xs font-medium press-feedback cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
                healthMeta.pillClass,
              )}
            >
              <span
                className={cn('h-1.5 w-1.5 shrink-0 rounded-full', healthMeta.dotClass)}
                aria-hidden="true"
              />
              <span className="min-w-0 truncate">{healthMeta.label}</span>
              <RefreshCw
                className={cn(
                  'h-3 w-3 shrink-0 opacity-75',
                  healthState.status === 'checking' &&
                    'motion-safe:animate-spin motion-reduce:animate-none',
                )}
                aria-hidden={true}
              />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
