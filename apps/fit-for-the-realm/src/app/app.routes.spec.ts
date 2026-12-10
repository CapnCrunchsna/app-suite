import { appRoutes } from './app.routes';

describe('appRoutes', () => {
  it('has exactly the four §11 tabs, landing on Today', () => {
    const children = appRoutes[0].children ?? [];
    expect(children.filter((r) => r.loadComponent).map((r) => r.path)).toEqual(['today', 'hero', 'progress', 'settings']);
    expect(children.find((r) => r.path === '')?.redirectTo).toBe('today');
  });
});
