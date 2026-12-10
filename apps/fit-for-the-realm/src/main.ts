import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { readPlaytestFlag } from './app/platform/playtest';

// Before the router starts and rewrites the URL without its query string.
readPlaytestFlag(window.location.search);

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
