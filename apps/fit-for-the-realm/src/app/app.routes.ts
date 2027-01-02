import type { Routes } from '@angular/router';
import { firstRunDone, firstRunPending, heroNotChosen } from './data/store';
import { TabsPage } from './tabs/tabs-page';

/**
 * §11: four tabs and no other top-level navigation. Today is the landing tab. First run
 * (welcome, name, reminder time, placement) is outside the tabs, shown until it has been
 * finished once, and so is the choice of hero, on the Playtest Hub only.
 */
export const appRoutes: Routes = [
  {
    path: '',
    component: TabsPage,
    canActivate: [firstRunDone],
    children: [
      { path: 'today', loadComponent: () => import('./today/today-page').then((m) => m.TodayPage) },
      { path: 'hero', loadComponent: () => import('./hero/hero-page').then((m) => m.HeroPage) },
      { path: 'progress', loadComponent: () => import('./progress/progress-page').then((m) => m.ProgressPage) },
      { path: 'settings', loadComponent: () => import('./settings/settings-page').then((m) => m.SettingsPage) },
      { path: '', redirectTo: 'today', pathMatch: 'full' },
    ],
  },
  {
    path: 'welcome',
    canActivate: [firstRunPending],
    loadComponent: () => import('./welcome/welcome-page').then((m) => m.WelcomePage),
  },
  {
    path: 'choose',
    canActivate: [heroNotChosen],
    loadComponent: () => import('./welcome/choose-page').then((m) => m.ChoosePage),
  },
  { path: '**', redirectTo: 'today' },
];
