/**
 * The Hero tab (spec §11): the canvas (§12), power with its breakdown, the conditioning
 * bar and its state (§7.2), stats per track, the zone road with the boss hint (§7.5), and
 * the journal. Opening the tab runs the simulation up to now (§7.3).
 *
 * Equipment slots join this page with Phase 3's gear.
 */

import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { ViewWillEnter } from '@ionic/angular';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardSubtitle } from '@ionic/angular/ion-card-subtitle';
import { IonCardTitle } from '@ionic/angular/ion-card-title';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonSpinner } from '@ionic/angular/ion-spinner';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { LEGEND_TITLE, ROTATION_ORDER, TRACKS, ZONES, type Zone } from '@metrum/fit-for-the-realm-content';
import type { Hero } from '@metrum/fit-for-the-realm-data';
import {
  basePower,
  bossHint,
  CONDITIONING_MAX,
  conditioningState,
  floorOf,
  powerBreakdown,
  type BossHint,
  type PowerBreakdown,
} from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { appClock, roadView } from '../platform/playtest';
import { journalText, journalWhen } from '../shared/journal-text';
import { HeroCanvas } from './hero-canvas';

type RoadMark = 'cleared' | 'current' | 'frontier' | 'locked' | 'reached';

interface RoadStop {
  readonly zone: Zone;
  readonly mark: RoadMark;
  readonly cleared: boolean;
}

interface View {
  readonly name: string;
  readonly legend: boolean;
  readonly hero: Hero;
  readonly zone: Zone;
  readonly camped: boolean;
  readonly power: PowerBreakdown;
  readonly conditioningPct: number;
  readonly conditioningText: string;
  readonly hint: (BossHint & { readonly boss: string; readonly bossPower: number }) | null;
  readonly stats: readonly { readonly id: string; readonly stat: string; readonly track: string; readonly level: number }[];
  readonly road: readonly RoadStop[];
  /** Set while the hero waits at the end of a cleared zone for power to hold the next. */
  readonly waitingFor: Zone | null;
  /** The floors view (a playtest option): ten floors a zone, a boss every tenth. */
  readonly floors: boolean;
  readonly floor: number;
  readonly journal: readonly { readonly id: string; readonly when: string; readonly text: string }[];
}

@Component({
  selector: 'ffr-hero-page',
  imports: [
    DecimalPipe,
    HeroCanvas,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSpinner,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Hero</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (failure()) {
        <div class="empty-state" role="alert"><p>{{ failure() }}</p></div>
      } @else if (view(); as v) {
        <header class="who">
          <h1>{{ v.name }}</h1>
          @if (v.legend) {
            <p class="title">{{ legendTitle }}</p>
          }
        </header>

        <ffr-hero-canvas [zone]="v.hero.zone" [position]="v.hero.position" [bossBeaten]="v.hero.zone <= v.hero.bossesCleared" [camped]="v.camped" [floors]="v.floors" />
        <p class="where">
          @if (v.floors) {
            <strong>Floor {{ v.floor }}</strong> · {{ v.zone.name }}
          } @else {
            <strong>{{ v.zone.name }}</strong>
          }
          @if (v.camped) {
            · camped before {{ v.zone.boss }}
          } @else if (v.waitingFor; as next) {
            · at the border; {{ next.name }} needs power {{ next.holdAt }}
          } @else {
            @if (!v.floors) {
              · {{ (100 * v.hero.position) / v.zone.length | number: '1.0-0' }}% of the way
            }
          }
        </p>

        @if (v.hint; as h) {
          <ion-card class="hint">
            <ion-card-header>
              <ion-card-subtitle>The road is held</ion-card-subtitle>
              <ion-card-title>{{ h.boss }}</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <p>Needs power {{ h.bossPower }}. Your hero has {{ v.power.power }}.</p>
              <p>At full conditioning: {{ h.fullPower }}.</p>
              <p>About {{ h.promotionsAway }} {{ h.promotionsAway === 1 ? 'promotion' : 'promotions' }} away.</p>
            </ion-card-content>
          </ion-card>
        }

        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>Power</ion-card-subtitle>
            <ion-card-title class="power">{{ v.power.power }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            <p class="breakdown">
              Base {{ v.power.base }} × gear {{ v.power.gear | number: '1.2-2' }} × conditioning {{ v.power.conditioning | number: '1.2-2' }}
            </p>
            <div class="bar" role="progressbar" aria-label="Conditioning" [attr.aria-valuenow]="v.hero.conditioning" aria-valuemin="0" [attr.aria-valuemax]="max">
              <div class="fill" [style.width.%]="v.conditioningPct"></div>
            </div>
            <p class="state">Conditioning {{ v.conditioningPct | number: '1.0-0' }}% — {{ v.conditioningText }}</p>
            <ul class="stats">
              @for (s of v.stats; track s.id) {
                <li><span>{{ s.stat }}</span> {{ s.level }} <small>({{ s.track }})</small></li>
              }
            </ul>
            <p class="purse">{{ v.hero.gold }} gold · {{ v.hero.tokens }} effort {{ v.hero.tokens === 1 ? 'token' : 'tokens' }}</p>
            <p class="later">Gold will build your village, and effort tokens temper your gear, in later builds.</p>
          </ion-card-content>
        </ion-card>

        <ion-card>
          <ion-card-header><ion-card-subtitle>The road</ion-card-subtitle></ion-card-header>
          <ion-card-content>
            <ol class="road">
              @for (r of v.road; track r.zone.k) {
                <li [class]="r.mark">
                  <span class="mark" aria-hidden="true">{{ markIcon(r.mark) }}</span>
                  <span class="zone">
                    @if (v.floors) {
                      <small>{{ (r.zone.k - 1) * 10 + 1 }}–{{ r.zone.k * 10 }}</small>
                    }
                    {{ r.zone.name }}
                  </span>
                  <span class="note">{{ markText(r) }}</span>
                </li>
              }
            </ol>
          </ion-card-content>
        </ion-card>

        <ion-card>
          <ion-card-header><ion-card-subtitle>Journal</ion-card-subtitle></ion-card-header>
          <ion-card-content>
            <ul class="journal">
              @for (j of v.journal; track j.id) {
                <li><span class="when">{{ j.when }}</span> {{ j.text }}</li>
              } @empty {
                <li class="empty">Log your first task and your hero sets out.</li>
              }
            </ul>
          </ion-card-content>
        </ion-card>
      } @else {
        <div class="empty-state" aria-busy="true"><ion-spinner /></div>
      }
    </ion-content>
  `,
  styles: `
    .who h1 { margin: 0; font-size: 1.6rem; }
    .who .title { margin: 2px 0 0; color: var(--ion-color-primary); font-weight: 700; }
    .who { margin-bottom: 12px; }
    .where { margin: 8px 4px 4px; color: var(--ion-color-medium); }
    .where strong { color: var(--ion-text-color); }
    ion-card { margin: 12px 0; }
    .power { font-size: 2.2rem; }
    .breakdown, .state, .purse { margin: 0 0 8px; }
    .later { margin: 0; color: var(--ion-color-medium); font-size: 0.85rem; }
    .road .zone small { color: var(--ion-color-medium); font-variant-numeric: tabular-nums; margin-right: 4px; }
    .bar { height: 10px; border-radius: 5px; background: var(--ion-color-light); overflow: hidden; margin-bottom: 6px; }
    .fill { height: 100%; background: var(--ion-color-primary); }
    .stats { list-style: none; padding: 0; margin: 8px 0; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; }
    .stats span { font-weight: 600; }
    .stats small { color: var(--ion-color-medium); }
    .road { list-style: none; padding: 0; margin: 0; }
    .road li { display: grid; grid-template-columns: 1.6em 1fr auto; gap: 6px; padding: 4px 0; align-items: baseline; }
    .road .note { color: var(--ion-color-medium); font-size: 0.85rem; text-align: right; }
    .road .current .zone { font-weight: 700; color: var(--ion-color-primary); }
    .road .locked { color: var(--ion-color-medium); }
    .road .cleared .mark { color: var(--ion-color-success); }
    .journal { list-style: none; padding: 0; margin: 0; }
    .journal li { padding: 4px 0; border-bottom: 1px solid var(--ion-color-light); }
    .journal .when { color: var(--ion-color-medium); font-size: 0.8rem; display: block; }
    .journal .empty { color: var(--ion-color-medium); border: 0; }
    .hint ion-card-title { color: var(--ion-color-primary); }
    .hint p { margin: 0 0 4px; }
  `,
})
export class HeroPage implements ViewWillEnter {
  private readonly store = inject(Store);
  protected readonly view = signal<View | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly legendTitle = LEGEND_TITLE;
  protected readonly max = CONDITIONING_MAX;

  ionViewWillEnter(): void {
    void this.load();
  }

  protected markIcon(mark: RoadMark): string {
    return { cleared: '✓', current: '➤', frontier: '•', reached: '•', locked: '·' }[mark];
  }

  protected markText(stop: RoadStop): string {
    if (stop.cleared) return `${stop.zone.boss} beaten`;
    return stop.mark === 'locked' ? `power ${stop.zone.holdAt}+` : stop.zone.boss;
  }

  private async load(): Promise<void> {
    try {
      // §7.3: the Hero tab opening is one of the points the simulation runs.
      await this.store.catchUp();
      const game = await this.store.ready();
      const [settings, hero, tracks, gear, journal] = await Promise.all([game.settings(), game.hero(), game.tracks(), game.gear(), game.journal()]);
      if (!settings || !hero) {
        this.view.set(null);
        this.failure.set('Finish first run to meet your hero.');
        return;
      }
      const placed = tracks.filter((t) => t.placedAt !== null);
      const base = basePower(placed.map((t) => t.level));
      const zone = ZONES[hero.zone - 1];
      const camped = hero.bossBlockedK === hero.zone;
      this.view.set({
        name: settings.heroName,
        legend: hero.bossesCleared >= ZONES.length,
        hero,
        zone,
        camped,
        power: powerBreakdown(base, gear, hero.conditioning),
        conditioningPct: (100 * hero.conditioning) / CONDITIONING_MAX,
        conditioningText: stateText(hero.conditioning, hero.lastSessionAt, appClock.now()),
        hint: camped ? { ...bossHint(zone.bossPower, base, gear, hero.conditioning), boss: zone.boss, bossPower: zone.bossPower } : null,
        stats: ROTATION_ORDER.flatMap((id) => {
          const t = placed.find((p) => p.trackId === id);
          return t ? [{ id, stat: TRACKS[id].stat, track: TRACKS[id].name, level: t.level }] : [];
        }),
        road: ZONES.map((z) => ({ zone: z, mark: roadMark(z.k, hero), cleared: z.k <= hero.bossesCleared })),
        floors: roadView() === 'floors',
        floor: floorOf(hero.zone, hero.position),
        waitingFor:
          hero.zone <= hero.bossesCleared && hero.zone < ZONES.length && hero.position >= zone.length ? ZONES[hero.zone] : null,
        journal: journal.map((j) => ({ id: j.id, when: journalWhen(j.at), text: journalText(j) })),
      });
      this.failure.set(null);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}

function roadMark(k: number, hero: Hero): RoadMark {
  if (k === hero.zone) return 'current';
  if (k <= hero.bossesCleared) return 'cleared';
  if (k === hero.frontierZone) return 'frontier';
  return k < hero.frontierZone ? 'reached' : 'locked';
}

function stateText(conditioning: number, lastSessionAt: string | null, now: string): string {
  const s = conditioningState(conditioning, lastSessionAt, now);
  switch (s.kind) {
    case 'empty':
      return 'Empty';
    case 'fading':
      return 'Fading';
    case 'fresh':
      return s.drainStartsInDays === null
        ? 'Fresh'
        : `Fresh — drain starts in ${s.drainStartsInDays} ${s.drainStartsInDays === 1 ? 'day' : 'days'}`;
  }
}
