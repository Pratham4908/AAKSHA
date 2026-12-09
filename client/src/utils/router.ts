export type AppRoute =
  | '/'
  | '/studio'
  | '/editor'
  | '/dashboard'
  | '/analysis'
  | '/signin'
  | '/poses'
  | '/best-shot'
  | '/before-after'
  | '/golden-hour'
  | '/spots'
  | '/learn'
  | '/settings';

const KNOWN_ROUTES = new Set<AppRoute>([
  '/',
  '/studio',
  '/editor',
  '/dashboard',
  '/analysis',
  '/signin',
  '/poses',
  '/best-shot',
  '/before-after',
  '/golden-hour',
  '/spots',
  '/learn',
  '/settings',
]);

export function normalizePathname(pathname: string): AppRoute {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (KNOWN_ROUTES.has(cleaned as AppRoute)) {
    return cleaned as AppRoute;
  }
  return '/';
}

export function getRouteTitle(route: AppRoute): string {
  switch (route) {
    case '/studio':
      return 'Camera Studio · AAKSHA';
    case '/editor':
      return 'Enhancer & Color · AAKSHA';
    case '/dashboard':
      return 'AI Dashboard · AAKSHA';
    case '/analysis':
      return 'Analysis Lab · AAKSHA';
    case '/signin':
      return 'Sign In · AAKSHA';
    case '/poses':
      return 'Pose & Group Guide · AAKSHA';
    case '/best-shot':
      return 'Best Shot Picker · AAKSHA';
    case '/before-after':
      return 'Before & After · AAKSHA';
    case '/golden-hour':
      return 'Golden Hour Guide · AAKSHA';
    case '/spots':
      return 'Photo Spot Finder · AAKSHA';
    case '/learn':
      return 'Learning Mode · AAKSHA';
    case '/settings':
      return 'Themes & Settings · AAKSHA';
    default:
      return 'AAKSHA — AI Personal Photography Coach';
  }
}
