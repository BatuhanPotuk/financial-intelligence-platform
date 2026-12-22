import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useDataset } from '@/context/DatasetContext';
import { useHealthStatus } from '@/hooks/useHealthStatus';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useStressMode } from '@/hooks/useStressMode';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';
import { cn } from '@/lib/utils';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

export interface AppShellProps {
  children?: ReactNode;
  datasetLabel?: string | null;
}

export function AppShell({ children, datasetLabel }: AppShellProps) {
  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const healthState = useHealthStatus({ autoCheck: true });
  const datasetState = useDataset();
  const { isStressMode: rawStressMode, hasStressParam, setStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;

  useEffect(() => {
    if (isDesktop && isSidebarOpen) {
      setIsSidebarOpen(false);
    }
  }, [isDesktop, isSidebarOpen]);

  // Reset scroll position on route change so PageHeader never sits clipped under the sticky Navbar
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const effectiveDatasetLabel =
    datasetLabel ??
    (isStressMode
      ? DEV_STRESS_FIXTURE.datasetName
      : datasetState.selectedDataset
        ? `#${datasetState.selectedDataset.id} · ${datasetState.selectedDataset.name}`
        : datasetState.loading
          ? 'Loading datasets…'
          : undefined);

  return (
    <div className="flex min-h-dvh w-full bg-canvas text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-button focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>

      <Sidebar
        isOpen={isSidebarOpen}
        isDesktop={isDesktop}
        onClose={() => setIsSidebarOpen(false)}
        returnFocusRef={menuButtonRef}
        healthState={healthState}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          onOpenSidebar={() => setIsSidebarOpen(true)}
          isSidebarOpen={isSidebarOpen}
          menuButtonRef={menuButtonRef}
          datasetLabel={effectiveDatasetLabel}
          healthState={healthState}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 focus:outline-none"
        >
          <div className="mx-auto w-full max-w-[1440px] min-w-0">{children ?? <Outlet />}</div>
        </main>
      </div>

      {import.meta.env.DEV && hasStressParam && (
        <div
          role="region"
          aria-label="Developer stress mode toggle"
          className="fixed bottom-3 left-1/2 z-[70] -translate-x-1/2 flex items-center gap-1 rounded-full border border-border-strong bg-surface/95 p-1 text-xs shadow-lg"
        >
          <span className="px-2 font-mono text-[11px] text-text-secondary">break-ui:</span>
          <button
            type="button"
            onClick={() => setStressMode('default')}
            aria-pressed={!isStressMode}
            className={cn(
              'rounded-full px-2.5 py-1 font-medium cursor-pointer',
              !isStressMode ? 'bg-text-primary text-canvas' : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Default
          </button>
          <button
            type="button"
            onClick={() => setStressMode('worst')}
            aria-pressed={isStressMode}
            className={cn(
              'rounded-full px-2.5 py-1 font-medium cursor-pointer',
              isStressMode ? 'bg-status-warning text-canvas' : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Worst Case
          </button>
        </div>
      )}
    </div>
  );
}
