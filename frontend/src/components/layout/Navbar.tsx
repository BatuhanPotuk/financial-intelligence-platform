import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Menu,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { useDataset } from '@/context/DatasetContext';
import type { UseHealthStatusResult } from '@/hooks/useHealthStatus';
import { getNavItemByPath } from '@/lib/navigation';
import { cn, formatNumber } from '@/lib/utils';

export interface NavbarProps {
  onOpenSidebar: () => void;
  isSidebarOpen: boolean;
  menuButtonRef?: React.RefObject<HTMLButtonElement>;
  datasetLabel?: string | null;
  healthState: UseHealthStatusResult;
}

type PopoverKey = 'dataset' | 'notifications' | 'profile';

export function Navbar({
  onOpenSidebar,
  isSidebarOpen,
  menuButtonRef,
  datasetLabel,
  healthState,
}: NavbarProps) {
  const location = useLocation();
  const {
    datasets,
    selectedDatasetId,
    setSelectedDatasetId,
    loading: datasetsLoading,
    error: datasetsError,
    refreshDatasets,
  } = useDataset();
  const [activePopover, setActivePopover] = useState<PopoverKey | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const datasetTriggerRef = useRef<HTMLButtonElement | null>(null);
  const notificationsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const profileTriggerRef = useRef<HTMLButtonElement | null>(null);

  const normalizedPath =
    location.pathname.length > 1
      ? location.pathname.replace(/\/+$/, '') || '/'
      : location.pathname;
  const currentNav = getNavItemByPath(normalizedPath);
  const pageTitle = currentNav?.title ?? 'Page Not Found';
  const breadcrumbLabel = currentNav?.label ?? '404';
  const resolvedDatasetLabel = datasetLabel?.trim() || 'No dataset loaded — Awaiting API';

  useEffect(() => {
    setActivePopover(null);
  }, [location.pathname]);

  useEffect(() => {
    if (activePopover === null) {
      return;
    }

    const handlePointerDown = (event: PointerEvent): void => {
      if (!actionsRef.current?.contains(event.target as Node)) {
        setActivePopover(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        const closingPopover = activePopover;
        setActivePopover(null);

        if (closingPopover === 'dataset') {
          datasetTriggerRef.current?.focus();
        } else if (closingPopover === 'notifications') {
          notificationsTriggerRef.current?.focus();
        } else if (closingPopover === 'profile') {
          profileTriggerRef.current?.focus();
        }
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePopover]);

  const togglePopover = (key: PopoverKey): void => {
    setActivePopover((prev) => (prev === key ? null : key));
  };

  return (
    <header className="sticky top-0 z-30 flex h-navbar w-full min-w-0 shrink-0 items-center justify-between gap-2 border-b border-navbar-border bg-navbar/95 px-3 backdrop-blur-sm sm:gap-4 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation"
          aria-expanded={isSidebarOpen}
          aria-controls="app-sidebar"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-button border border-border-subtle bg-surface text-text-primary hover:bg-elevated press-feedback lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden={true} />
        </button>

        <div className="min-w-0">
          <div className="hidden items-center gap-1.5 text-[11px] font-medium text-text-secondary md:flex">
            <span>Workspace</span>
            <ChevronRight className="h-3 w-3 shrink-0" aria-hidden={true} />
            <span className="truncate text-accent-text">{breadcrumbLabel}</span>
          </div>
          <p className="truncate font-display text-sm font-semibold tracking-tight text-text-primary sm:text-base">
            {pageTitle}
          </p>
        </div>
      </div>

      <div ref={actionsRef} className="relative flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        <div className="flex min-w-0 items-center sm:relative">
          <button
            ref={datasetTriggerRef}
            type="button"
            onClick={() => togglePopover('dataset')}
            aria-label={`Active dataset: ${resolvedDatasetLabel}`}
            aria-expanded={activePopover === 'dataset'}
            aria-haspopup="dialog"
            title={resolvedDatasetLabel}
            className="inline-flex h-11 sm:h-10 min-w-0 max-w-[96px] min-[420px]:max-w-[136px] sm:max-w-[220px] md:max-w-[280px] items-center gap-2 rounded-button border border-border-subtle bg-elevated px-2.5 sm:px-3 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text-primary press-feedback cursor-pointer"
          >
            <Database className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden={true} />
            <span className="min-w-0 truncate">{resolvedDatasetLabel}</span>
            <ChevronDown className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden={true} />
          </button>

          <div
            role="dialog"
            aria-label="Dataset status"
            aria-hidden={activePopover !== 'dataset'}
            className={cn(
              'absolute right-0 top-[calc(100%+0.5rem)] z-40 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-card border border-border-subtle bg-surface p-3.5 shadow-xl surface-transition',
              activePopover === 'dataset'
                ? 'opacity-100 scale-100 visible pointer-events-auto'
                : 'opacity-0 scale-[0.96] invisible pointer-events-none',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Dataset Selector
              </p>
              <span className="rounded-badge border border-border bg-elevated px-2 py-0.5 text-[11px] font-medium text-text-secondary tabular-nums">
                {datasetsLoading
                  ? 'Loading'
                  : datasets.length > 0
                    ? `${datasets.length} available`
                    : 'Offline'}
              </span>
            </div>

            {datasets.length > 0 ? (
              <div className="mt-2.5 space-y-1.5" role="listbox" aria-label="Available datasets">
                {datasets.map((item) => {
                  const isSelected = item.id === selectedDatasetId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedDatasetId(item.id);
                        setActivePopover(null);
                      }}
                      className={cn(
                        'flex w-full items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                        isSelected
                          ? 'border-accent/40 bg-accent/10 text-text-primary'
                          : 'border-border-subtle bg-elevated/40 text-text-secondary hover:border-border-strong hover:text-text-primary',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-text-primary truncate" title={item.name}>
                          #{item.id} · {item.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-text-secondary tabular-nums">
                          {formatNumber(item.record_count, { maximumFractionDigits: 0 })} rows ·{' '}
                          {item.analysis_status}
                        </p>
                      </div>
                      {isSelected && (
                        <Check
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2 space-y-1.5">
                <p className="text-sm font-medium text-text-primary [overflow-wrap:anywhere]">
                  {resolvedDatasetLabel}
                </p>
                <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                  {datasetsError
                    ? datasetsError.message
                    : 'No datasets registered yet. Upload a CSV dataset via /api/v1/datasets/upload.'}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                void refreshDatasets();
              }}
              className="mt-3 inline-flex min-h-[36px] w-full items-center justify-center gap-2 rounded-button border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary hover:border-border-strong press-feedback cursor-pointer"
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  datasetsLoading && 'motion-safe:animate-spin motion-reduce:animate-none',
                )}
                aria-hidden={true}
              />
              <span>Refresh Datasets</span>
            </button>
          </div>
        </div>

        <div className="flex items-center sm:relative">
          <button
            ref={notificationsTriggerRef}
            type="button"
            onClick={() => togglePopover('notifications')}
            aria-label="Notifications"
            aria-expanded={activePopover === 'notifications'}
            aria-haspopup="dialog"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-button border border-border-subtle bg-surface text-text-secondary hover:bg-elevated hover:text-text-primary press-feedback cursor-pointer"
          >
            <Bell className="h-4 w-4" aria-hidden={true} />
          </button>

          <div
            role="dialog"
            aria-label="Notifications"
            aria-hidden={activePopover !== 'notifications'}
            className={cn(
              'absolute right-0 top-[calc(100%+0.5rem)] z-40 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-card border border-border-subtle bg-surface p-4 shadow-xl surface-transition',
              activePopover === 'notifications'
                ? 'opacity-100 scale-100 visible pointer-events-auto'
                : 'opacity-0 scale-[0.96] invisible pointer-events-none',
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
              <p className="text-sm font-semibold text-text-primary">Notifications</p>
              <button
                type="button"
                onClick={() => {
                  setActivePopover(null);
                  notificationsTriggerRef.current?.focus();
                }}
                aria-label="Close notifications"
                className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-button text-text-secondary hover:bg-elevated hover:text-text-primary press-feedback cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>
            <div className="flex flex-col items-center py-5 text-center">
              <span
                className="mb-2 flex h-9 w-9 items-center justify-center rounded-card border border-border bg-elevated text-text-secondary"
                aria-hidden="true"
              >
                <BellOff className="h-4 w-4" aria-hidden={true} />
              </span>
              <p className="text-sm font-medium text-text-primary">No notifications</p>
              <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                System and anomaly alerts will appear here once a dataset is analyzed.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center sm:relative">
          <button
            ref={profileTriggerRef}
            type="button"
            onClick={() => togglePopover('profile')}
            aria-label="Workspace menu"
            aria-expanded={activePopover === 'profile'}
            aria-haspopup="dialog"
            className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-button border border-border-subtle bg-surface px-2.5 text-text-primary hover:bg-elevated press-feedback cursor-pointer"
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent-text"
              aria-hidden="true"
            >
              <User className="h-4 w-4" aria-hidden={true} />
            </span>
            <span className="hidden text-xs font-medium text-text-primary md:inline">Workspace</span>
          </button>

          <div
            role="dialog"
            aria-label="Workspace details"
            aria-hidden={activePopover !== 'profile'}
            className={cn(
              'absolute right-0 top-[calc(100%+0.5rem)] z-40 w-64 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-card border border-border-subtle bg-surface p-3.5 shadow-xl surface-transition',
              activePopover === 'profile'
                ? 'opacity-100 scale-100 visible pointer-events-auto'
                : 'opacity-0 scale-[0.96] invisible pointer-events-none',
            )}
          >
            <div className="space-y-1 border-b border-border-subtle pb-3">
              <p className="font-display text-sm font-semibold text-text-primary">
                Financial Intelligence
              </p>
              <p className="text-xs text-text-secondary tabular-nums">Capability Showcase · v0.5.0</p>
              <p className="text-xs text-text-secondary">Mode: Demo (No Authentication)</p>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs">
              <span className="text-text-secondary">API Status</span>
              <span className="font-medium capitalize text-text-primary">{healthState.status}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                void healthState.refresh();
              }}
              className="mt-3 inline-flex min-h-[44px] sm:min-h-[36px] w-full items-center justify-center gap-2 rounded-button border border-border bg-elevated px-3 py-2 text-xs font-medium text-text-primary hover:border-border-strong press-feedback cursor-pointer"
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  healthState.status === 'checking' &&
                    'motion-safe:animate-spin motion-reduce:animate-none',
                )}
                aria-hidden={true}
              />
              <span>Refresh API Check</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
