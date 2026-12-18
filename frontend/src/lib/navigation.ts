export type PrimaryRoutePath =
  | '/'
  | '/anomalies'
  | '/decision-support'
  | '/assistant'
  | '/reports';

export type NavIconName =
  | 'LayoutDashboard'
  | 'ScanSearch'
  | 'ShieldAlert'
  | 'Bot'
  | 'FileText';

export interface NavItem {
  path: PrimaryRoutePath;
  label: string;
  title: string;
  description: string;
  iconName: NavIconName;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    path: '/',
    label: 'Dashboard',
    title: 'Dashboard Overview',
    description: 'Executive financial KPIs, activity overview, and platform risk summary.',
    iconName: 'LayoutDashboard',
  },
  {
    path: '/anomalies',
    label: 'Anomaly Detection',
    title: 'Anomaly Detection',
    description: 'Suspicious transaction monitoring, model selection, and detection metrics.',
    iconName: 'ScanSearch',
  },
  {
    path: '/decision-support',
    label: 'Decision Support',
    title: 'Decision Support',
    description: 'Verified findings, model outputs, interpretations, and guarded recommendations.',
    iconName: 'ShieldAlert',
  },
  {
    path: '/assistant',
    label: 'AI Assistant',
    title: 'AI Assistant',
    description: 'Grounded financial intelligence queries backed by RAG document sources.',
    iconName: 'Bot',
  },
  {
    path: '/reports',
    label: 'Reports',
    title: 'Reports & Export Center',
    description: 'Generated risk reports, case studies, and structured dataset exports.',
    iconName: 'FileText',
  },
] as const;

export function getNavItemByPath(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.path === pathname);
}
