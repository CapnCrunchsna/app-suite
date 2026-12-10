import type { Routes } from '@angular/router';
import { TabsPage } from './tabs/tabs-page';

/** §11: four tabs and no other top-level navigation. Today is the landing tab. */
export const appRoutes: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      { path: 'today', loadComponent: () => import('./today/today-page').then((m) => m.TodayPage) },
      { path: 'hero', loadComponent: () => import('./hero/hero-page').then((m) => m.HeroPage) },
      { path: 'progress', loadComponent: () => import('./progress/progress-page').then((m) => m.ProgressPage) },
      { path: 'settings', loadComponent: () => import('./settings/settings-page').then((m) => m.SettingsPage) },
      { path: '', redirectTo: 'today', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: 'today' },
];
