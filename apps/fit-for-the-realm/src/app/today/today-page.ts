/**
 * The Today tab (spec §5, §11): today's track and its three tiers (the Hard card carrying
 * the outlook for the track's next level), "Do something else today", "Log yesterday", and
 * Done, with the optional Too easy / Too much beside it.
 *
 * Logging ends on the reward screen (`RewardModal`), which marks the journal seen.
 *
 * The task's card says how to do it; Done stands at the foot of the screen once a tier is picked, so logging
 * never needs scrolling, with a box to tick for a quest's deed (§7.8).
 *
 * At the top, the hero on the road and the next boss to strive for; tapping it opens the Hero
 * tab, and a button under it opens the duel once that boss waits (§7.6). Under that, a line for each
 * quest carried (§7.8), then the task. What can wait comes after it, one card at a time and the
 * rest behind a tap (§11): each week chest (§9.1), the lit forge (§8.5), the oldest stop on the road (§7.8), each
 * newly unlocked track waiting for placement (§9.3) and the goal offer (§9.2). Playtest mode adds a bar that skips days,
 * opens a practice duel with any boss, the mini-games and another stop on the road, and adds gold for the village.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { ViewWillEnter } from '@ionic/angular';
import { ActionSheetController } from '@ionic/angular/action-sheet-controller';
import { IonButton } from '@ionic/angular/ion-button';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardSubtitle } from '@ionic/angular/ion-card-subtitle';
import { IonCardTitle } from '@ionic/angular/ion-card-title';
import { IonCheckbox } from '@ionic/angular/ion-checkbox';
import { IonContent } from '@ionic/angular/ion-content';
import { IonFooter } from '@ionic/angular/ion-footer';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonSpinner } from '@ionic/angular/ion-spinner';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { ROTATION_ORDER, SLOT_NAMES, TRACKS, ZONES, type TrackId } from '@metrum/fit-for-the-realm-content';
import { DayAlreadyLoggedError, type Chest, type Demand, type GoalOffer, type ChestContents, type Hero, type Item, type JournalEntry, type LogResult, type Quest, type RoadState, type RoadStop, type Session } from '@metrum/fit-for-the-realm-data';
import { addDays, basePower, canFace, canForge, floorOf, heroPower, offersFor, rungLabel, rungLabelAt, type Feel, type Offer, type Tier } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { Duels } from '../fight/duels';
import { ForgeModal } from '../forge/forge-modal';
import type { Fighter } from '../hero/battle';
import { BattleCanvas } from '../hero/battle-canvas';
import { NextGoalBar } from '../hero/next-goal';
import { lookOf, nextGoal, type NextGoal } from '../hero/road';
import type { Look } from '../hero/scene';
import { isPlaytest, lastRoadSeen, rememberRoadSeen, skipDays, switchHero, today } from '../platform/playtest';
import { localInstant, Reminders } from '../platform/reminders';
import { PlacementModal } from '../settings/placement-modal';
import { PracticeModal } from '../minigames/practice-modal';
import { giftText, questText, stopText } from '../road/road-text';
import { StopModal } from '../road/stop-modal';
import { GOLD_USE, TOKEN_USE } from '../shared/gear-text';
import { RewardModal } from './reward-modal';

interface View {
  readonly date: string;
  readonly due: TrackId | null;
  readonly levels: Readonly<Partial<Record<TrackId, number>>>;
  readonly available: readonly TrackId[];
  readonly todaySession: Session | null;
  readonly yesterdayOpen: boolean;
  readonly comebacks: readonly JournalEntry[];
  /** Hard days to the next level per available track; null at the ceiling. */
  readonly outlooks: Readonly<Partial<Record<TrackId, number | null>>>;
  /** Unlocked tracks waiting for their first placement (§9.3), in rotation order. */
  readonly unplaced: readonly TrackId[];
  /** Closed weeks whose chest waits (§9.1). */
  readonly chests: readonly Chest[];
  /** The worn items the lit forge can work (§8.5); null while there is no fire. */
  readonly forge: readonly Item[] | null;
  readonly goalOffer: GoalOffer | null;
  readonly road: RoadState;
  /** The tavern's tokens for each quest (§3.5). */
  readonly tavernTokens: number;
  readonly realm: { readonly hero: Hero; readonly look: Look; readonly goal: NextGoal | null; readonly floor: number; readonly fighter: Fighter } | null;
}

/** Something that can wait, each a card under the task. */
type Wait =
  | { readonly kind: 'opened'; readonly key: string; readonly chest: ChestContents }
  | { readonly kind: 'chest'; readonly key: string; readonly chest: Chest }
  | { readonly kind: 'forge'; readonly key: string; readonly items: readonly Item[] }
  | { readonly kind: 'stop'; readonly key: string; readonly stop: RoadStop }
  | { readonly kind: 'unlock'; readonly key: string; readonly trackId: TrackId }
  | { readonly kind: 'goal'; readonly key: string; readonly offer: GoalOffer };

const TIER_NAMES: Record<Tier, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
/** The optional answers beside Done, which logs `right` (§5.4). */
const FEELS: readonly { feel: Feel; text: string }[] = [
  { feel: 'easy', text: 'Too easy' },
  { feel: 'much', text: 'Too much' },
];

@Component({
  selector: 'ffr-today-page',
  imports: [BattleCanvas, NextGoalBar, IonHeader, IonToolbar, IonTitle, IonContent, IonFooter, IonCheckbox, IonSpinner, IonButton, IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Today</ion-title>
        @if (playtest) {
          <span slot="end" class="playtest-date">{{ view()?.date }}</span>
        }
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (failure()) {
        <div class="empty-state" role="alert"><p class="error">{{ failure() }}</p></div>
      } @else if (view(); as v) {
        @if (playtest) {
          <div class="playtest-bar" role="group" aria-label="Playtest">
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="skip(1)">Skip day</ion-button>
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="skip(7)">Skip week</ion-button>
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="practise()">Duels</ion-button>
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="openPractice()">Mini-games</ion-button>
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="giveStop()">+1 road stop</ion-button>
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="giveGold()">+1000 gold</ion-button>
            <ion-button size="small" fill="outline" [disabled]="busy()" (click)="switchHero()">My daily hero</ion-button>
          </div>
        }
        @if (v.realm; as r) {
          <button type="button" class="realm" (click)="openHero()">
            <ffr-battle-canvas [fighter]="r.fighter" [covered]="covered()" />
            <p class="place"><strong>Floor {{ r.floor }}</strong> · {{ zoneName(r.hero.zone) }}</p>
            @if (r.goal; as g) {
              <ffr-next-goal [goal]="g" />
            }
          </button>
          @if (r.goal; as g) {
            @if (g.ready) {
              <ion-button class="fight" expand="block" color="danger" [disabled]="busy()" (click)="fight(r.hero.zone)">Fight {{ g.boss }}</ion-button>
            } @else if (trainFor(v, g); as d) {
              <ion-button class="train" expand="block" fill="outline" (click)="train(d.trackId)">
                Train {{ trackName(d.trackId) }} today for {{ d.stat }}
              </ion-button>
            }
          }
        }
        @if (v.road.quests.length) {
          <ul class="quests" aria-label="Quests">
            @for (q of v.road.quests; track q.id) {
              @let t = questText(q);
              <li>
                <button type="button" (click)="openQuest(v, q)">
                  <span class="glyph" aria-hidden="true">{{ t.glyph }}</span>
                  <span class="what"><strong>{{ t.choice.text }}</strong><small>{{ t.goal }}</small></span>
                  <span class="count">{{ q.progress }} of {{ t.choice.goal.count }}</span>
                </button>
              </li>
            }
          </ul>
        }
        @for (entry of v.comebacks; track entry.id) {
          <ion-card color="light">
            <ion-card-content>
              <p>{{ entry.payload['message'] }}</p>
              <ion-button size="small" fill="clear" (click)="dismiss(entry.id)">OK</ion-button>
            </ion-card-content>
          </ion-card>
        }

        @if (pickingDate(); as date) {
          @if (trackId(); as id) {
            <section class="task">
              @if (date !== v.date) {
                <p class="mode">Logging yesterday</p>
              }
              <h1>{{ trackName(id) }}</h1>
              @if (demandedBy(v, id); as boss) {
                <p class="demand">{{ boss }} demands this. Hard counts most.</p>
              }
              @for (line of questLines(v, id); track line) {
                <p class="demand">{{ line }}</p>
              }
              <p class="unit">{{ unitNote(id) }}</p>
              @for (offer of offers(); track offer.tier) {
                <ion-card button class="tier" [class.selected]="selected() === offer.tier" (click)="selected.set(offer.tier)">
                  <ion-card-header>
                    <ion-card-subtitle>
                      {{ tierName(offer.tier) }}
                      @if (offer.tier === 'hard' && outlookText(id); as o) {
                        <span class="outlook">· {{ o }}</span>
                      }
                    </ion-card-subtitle>
                    <ion-card-title>{{ label(id, offer) }}</ion-card-title>
                  </ion-card-header>
                  @if (selected() === offer.tier) {
                    <ion-card-content>{{ cue(id, offer) }}</ion-card-content>
                  }
                </ion-card>
              }
              @if (!selected()) {
                <p class="pick">Pick one, do it, then tap Done.</p>
              }
              @if (routine(id); as stretches) {
                <h2 class="stretches">The {{ stretches.length }} stretches, in order</h2>
                <ol class="routine">
                  @for (s of stretches; track s.name) {
                    <li><strong>{{ s.name }}.</strong> {{ s.cue }}</li>
                  }
                </ol>
              }
              <div class="links">
                @if (v.available.length > 1) {
                  <ion-button fill="clear" size="small" (click)="swap(v)">Do something else today</ion-button>
                }
                @if (date !== v.date) {
                  <ion-button fill="clear" size="small" (click)="cancelYesterday()">Back to today</ion-button>
                }
              </div>
            </section>
          } @else {
            <div class="empty-state"><p>No task is ready. Place a track in Settings to start.</p></div>
          }
        } @else {
          <section class="task">
            @if (v.todaySession; as s) {
              <p class="mode">Done today</p>
              <h1>{{ trackName(s.trackId) }}</h1>
              <p>{{ tierName(s.tier) }}: {{ sessionLabel(s) }}</p>
            }
            @if (v.due; as next) {
              <p class="tomorrow">Tomorrow: {{ trackName(next) }}</p>
            }
          </section>
        }

        @if (v.yesterdayOpen && pickingDate() !== yesterday(v)) {
          <ion-button fill="outline" expand="block" class="yesterday" (click)="logYesterday()">Log yesterday</ion-button>
        }

        @for (w of showAll() ? waits() : waits().slice(0, 1); track w.key) {
          @switch (w.kind) {
            @case ('opened') {
              <ion-card class="chest opened">
                <ion-card-header>
                  <ion-card-subtitle>Chest opened</ion-card-subtitle>
                  <ion-card-title>+{{ w.chest.tokens }} effort tokens · +{{ w.chest.gold }} gold</ion-card-title>
                </ion-card-header>
                <ion-card-content>
                  <p><strong>Effort tokens:</strong> {{ tokenUse }}</p>
                  <p><strong>Gold:</strong> {{ goldUse }}</p>
                  <ion-button size="small" fill="clear" (click)="opened.set(null)">OK</ion-button>
                </ion-card-content>
              </ion-card>
            }
            @case ('chest') {
              <ion-card class="chest">
                <ion-card-header>
                  <ion-card-subtitle>Week chest</ion-card-subtitle>
                  <ion-card-title>Week of {{ weekName(w.chest.weekStart) }}</ion-card-title>
                </ion-card-header>
                <ion-card-content>
                  <p>{{ w.chest.activeDays }} active days, goal {{ w.chest.goal }}. It holds {{ w.chest.holds.tokens }} effort tokens and {{ w.chest.holds.gold }} gold.</p>
                  <ion-button size="small" [disabled]="busy()" (click)="openChest(w.chest.weekStart)">Open it</ion-button>
                </ion-card-content>
              </ion-card>
            }
            @case ('forge') {
              <ion-card class="forge">
                <ion-card-header>
                  <ion-card-subtitle>You reached your weekly goal</ion-card-subtitle>
                  <ion-card-title>The forge is lit</ion-card-title>
                </ion-card-header>
                <ion-card-content>
                  @if (w.items.length) {
                    <p>Work one piece of your gear, once. A Masterwork makes it stronger for free.</p>
                    <ion-button size="small" [disabled]="busy()" (click)="openForge(w.items)">Go to the forge</ion-button>
                  } @else {
                    <p>There is nothing to work yet: a Hard task drops your first piece of gear.</p>
                  }
                </ion-card-content>
              </ion-card>
            }
            @case ('stop') {
              @let t = stopText(w.stop);
              <ion-card class="stop">
                <ion-card-header>
                  <ion-card-subtitle>{{ t.kicker }}</ion-card-subtitle>
                  <ion-card-title><span aria-hidden="true">{{ t.glyph }}</span> {{ t.title }}</ion-card-title>
                </ion-card-header>
                <ion-card-content>
                  <ion-button size="small" [disabled]="busy()" (click)="visit(w.stop)">{{ t.action }}</ion-button>
                </ion-card-content>
              </ion-card>
            }
            @case ('unlock') {
              <ion-card class="unlock">
                <ion-card-header>
                  <ion-card-subtitle>New track</ion-card-subtitle>
                  <ion-card-title>{{ trackName(w.trackId) }}</ion-card-title>
                </ion-card-header>
                <ion-card-content>
                  <p>{{ unlockNote(w.trackId) }}</p>
                  <ion-button size="small" (click)="place(w.trackId)">Place {{ trackName(w.trackId) }}</ion-button>
                </ion-card-content>
              </ion-card>
            }
            @case ('goal') {
              <ion-card color="light">
                <ion-card-content>
                  <p>You've beaten your goal four weeks running. Raise it to {{ w.offer.raiseTo }}?</p>
                  <div class="card-actions">
                    <ion-button size="small" (click)="answerGoal(true)">Raise to {{ w.offer.raiseTo }}</ion-button>
                    <ion-button size="small" fill="clear" (click)="answerGoal(false)">Keep {{ w.offer.goal }}</ion-button>
                  </div>
                </ion-card-content>
              </ion-card>
            }
          }
        }
        @if (waits().length > 1) {
          <ion-button class="more" expand="block" fill="clear" size="small" (click)="showAll.set(!showAll())">
            {{ showAll() ? 'Show one at a time' : waits().length - 1 + ' more can wait. Show' + (waits().length > 2 ? ' them' : ' it') }}
          </ion-button>
        }
      } @else {
        <div class="empty-state" aria-busy="true"><ion-spinner /></div>
      }
    </ion-content>
    @if (selected() && pickingDate(); as date) {
      @if (trackId(); as id) {
        <ion-footer>
          <ion-toolbar>
            <div class="dock">
              @if (deed(); as d) {
                <ion-checkbox labelPlacement="end" justify="start" [checked]="deedDone()" (ionChange)="deedDone.set($event.detail.checked)">For your quest: did you {{ d }}?</ion-checkbox>
              }
              <ion-button expand="block" class="done" [disabled]="busy()" (click)="didIt(date, id, 'right')">Done: {{ doing() }}</ion-button>
              <div class="feel">
                <span>Or it felt</span>
                @for (f of feels; track f.feel) {
                  <ion-button fill="clear" size="small" [disabled]="busy()" (click)="didIt(date, id, f.feel)">{{ f.text }}</ion-button>
                }
              </div>
            </div>
          </ion-toolbar>
        </ion-footer>
      }
    }
  `,
  styles: `
    .task h1 { margin: 4px 0 4px; font-size: 1.6rem; }
    .unit, .mode, .tomorrow { color: var(--ion-color-medium); margin: 0 0 12px; }
    .mode { text-transform: uppercase; font-size: 0.8rem; letter-spacing: 0.06em; color: var(--ion-color-primary); }
    .tier { margin: 0 0 12px; border: 2px solid transparent; }
    .tier.selected { border-color: var(--ion-color-primary); }
    .tier ion-card-header { padding-top: 12px; padding-bottom: 12px; }
    .outlook { color: var(--ion-color-primary); font-weight: 600; text-transform: none; letter-spacing: 0; }
    .dock { padding: 6px 16px 2px; }
    .dock ion-checkbox { width: 100%; margin: 4px 0 8px; }
    .dock ion-checkbox::part(label) { white-space: normal; }
    .done { margin: 0; }
    .feel { display: flex; align-items: center; justify-content: center; gap: 2px; color: var(--ion-color-medium); }
    .pick { margin: 0 0 4px; color: var(--ion-color-medium); text-align: center; }
    .stretches { margin: 16px 0 4px; font-size: 1.05rem; }
    .more { text-transform: none; letter-spacing: 0; }
    .links { display: flex; flex-wrap: wrap; justify-content: center; margin-top: 4px; }
    .yesterday { margin-top: 24px; }
    .realm { --battle-height: 140px; }
    .realm { all: unset; box-sizing: border-box; display: block; width: 100%; margin-bottom: 18px; cursor: pointer; }
    .realm:focus-visible { outline: 2px solid var(--ion-color-primary); border-radius: 12px; }
    .fight { margin: -6px 0 20px; text-transform: none; letter-spacing: 0; font-weight: 700; }
    .train { margin: -6px 0 20px; text-transform: none; letter-spacing: 0; }
    .demand { margin: -4px 0 6px; color: var(--ion-color-warning); font-weight: 600; }
    .place { margin: 6px 0 0; color: var(--ion-color-medium); }
    .place strong { color: var(--ion-text-color); }
    .routine { margin: 0; padding-left: 1.4em; }
    .routine li { margin-bottom: 4px; }
    .playtest-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
    .playtest-bar ion-button { margin: 0; white-space: nowrap; --padding-start: 8px; --padding-end: 8px; }
    .playtest-date { padding: 0 12px; font-size: 0.8rem; color: var(--ion-color-medium); }
    .error { color: var(--ion-color-danger); }
    .card-actions { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
    .chest { border-left: 4px solid var(--ion-color-primary); }
    .chest.opened ion-card-title { font-size: 1.1rem; }
    .forge { border-left: 4px solid #e0601e; }
    .stop { border-left: 4px solid #f2b134; }
    .quests { list-style: none; margin: 0 0 20px; padding: 0; border: 1px solid #f2b134; border-radius: 12px; }
    .quests li + li { border-top: 1px solid var(--ion-color-light); }
    .quests button { all: unset; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 1.8em 1fr auto; gap: 8px; align-items: center; padding: 10px 12px; cursor: pointer; }
    .quests button:focus-visible { outline: 2px solid var(--ion-color-primary); border-radius: 12px; }
    .quests .glyph { font-size: 1.3rem; }
    .quests .what { display: flex; flex-direction: column; min-width: 0; }
    .quests small { color: var(--ion-color-medium); }
    .quests .count { font-weight: 700; font-variant-numeric: tabular-nums; }
    .unlock { border-left: 4px solid var(--ion-color-success); }
  `,
})
export class TodayPage implements ViewWillEnter {
  private readonly store = inject(Store);
  private readonly sheets = inject(ActionSheetController);
  private readonly modals = inject(ModalController);
  private readonly reminders = inject(Reminders);
  private readonly router = inject(Router);
  private readonly duels = inject(Duels);

  protected readonly playtest = isPlaytest();
  protected readonly feels = FEELS;
  protected readonly tokenUse = TOKEN_USE;
  protected readonly goldUse = GOLD_USE;
  protected readonly stopText = stopText;
  protected readonly questText = questText;
  protected readonly view = signal<View | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** Something full screen is open over the page, so the road's fighting can stop. */
  protected readonly covered = signal(false);
  protected readonly selected = signal<Tier | null>(null);
  /** The chest just opened, shown until dismissed. */
  protected readonly opened = signal<ChestContents | null>(null);
  /** Every waiting card, not only the first. */
  protected readonly showAll = signal(false);
  /** The player says they did what their quest asks besides the task. */
  protected readonly deedDone = signal(false);
  protected readonly switchHero = switchHero;
  /** A track swapped in for today only (§5.2); not stored. */
  private readonly swapped = signal<{ date: string; trackId: TrackId } | null>(null);
  /** Set while logging yesterday (§5.5). */
  private readonly loggingYesterday = signal(false);

  /** The day being picked for, or null when there is nothing to pick. */
  protected readonly pickingDate = computed(() => {
    const v = this.view();
    if (!v) return null;
    if (this.loggingYesterday() && v.yesterdayOpen) return this.yesterday(v);
    return v.todaySession ? null : v.date;
  });

  protected readonly trackId = computed<TrackId | null>(() => {
    const v = this.view();
    if (!v) return null;
    const swap = this.swapped();
    return swap && swap.date === this.pickingDate() ? swap.trackId : v.due;
  });

  protected readonly offers = computed<readonly Offer[]>(() => {
    const id = this.trackId();
    const level = id ? this.view()?.levels[id] : undefined;
    return id && level !== undefined ? offersFor(id, level) : [];
  });

  /** The tier picked, for the button that logs it: its card may be off the screen. */
  protected readonly doing = computed(() => {
    const id = this.trackId();
    const offer = this.offers().find((o) => o.tier === this.selected());
    return id && offer ? this.label(id, offer) : '';
  });

  /** What can wait, in the order it is shown: quick to take first, and nothing that can't be done yet ahead of what can. */
  protected readonly waits = computed<readonly Wait[]>(() => {
    const v = this.view();
    if (!v) return [];
    const opened = this.opened();
    const forge: Wait[] = v.forge ? [{ kind: 'forge', key: 'forge', items: v.forge }] : [];
    return [
      ...(opened ? [{ kind: 'opened', key: 'opened', chest: opened } as const] : []),
      ...v.chests.map((chest) => ({ kind: 'chest', key: chest.weekStart, chest }) as const),
      ...(v.forge?.length ? forge : []),
      ...v.road.waiting.map((stop) => ({ kind: 'stop', key: stop.id, stop }) as const),
      ...v.unplaced.map((trackId) => ({ kind: 'unlock', key: trackId, trackId }) as const),
      ...(v.goalOffer ? [{ kind: 'goal', key: 'goal', offer: v.goalOffer } as const] : []),
      ...(v.forge?.length ? [] : forge),
    ];
  });

  /** What a quest asks besides the task being picked for, if this task could count toward it. */
  protected readonly deed = computed<string | null>(() => {
    const id = this.trackId();
    const goals = this.view()?.road.quests.map((q) => questText(q).choice.goal) ?? [];
    return goals.find((g) => g.deed && (!g.track || g.track === id))?.deed ?? null;
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected yesterday(v: View): string {
    return addDays(v.date, -1);
  }

  protected trackName(id: TrackId): string {
    return TRACKS[id].name;
  }

  protected unitNote(id: TrackId): string {
    return TRACKS[id].unitNote;
  }

  protected tierName(tier: Tier): string {
    return TIER_NAMES[tier];
  }

  protected label(id: TrackId, offer: Offer): string {
    return rungLabel(TRACKS[id], offer.rung);
  }

  protected cue(id: TrackId, offer: Offer): string {
    return TRACKS[id].variants[offer.rung.variant]?.cue ?? '';
  }

  protected zoneName(k: number): string {
    return ZONES[k - 1].name;
  }

  protected routine(id: TrackId) {
    return TRACKS[id].routine ?? null;
  }

  protected openHero(): void {
    void this.router.navigateByUrl('/hero');
  }

  /** Playtest mode: moves the game's clock on, and runs what opening the app that day would. */
  protected async skip(days: number): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      skipDays(days);
      await this.store.onOpen();
      await this.load();
    } finally {
      this.busy.set(false);
    }
  }

  /** §7.6: the boss the hero is camped before. */
  protected async fight(zone: number): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.over(() => this.duels.fight(zone, 'real'));
      await this.load();
    } finally {
      this.busy.set(false);
    }
  }

  /** Runs something full screen over the page, with the road's fighting stopped meanwhile. */
  private async over<T>(open: () => Promise<T>): Promise<T> {
    this.covered.set(true);
    try {
      return await open();
    } finally {
      this.covered.set(false);
    }
  }

  /** Playtest mode: gold to try the village's later levels with. */
  protected async giveGold(): Promise<void> {
    await (await this.store.ready()).playtestGold(1000);
    await this.load();
  }

  /** Playtest mode: a stop on the road without a session. */
  protected async giveStop(): Promise<void> {
    await (await this.store.ready()).playtestStop();
    await this.load();
  }

  /** A quest's own menu (§7.8): what it pays, today's task swapped to the track it asks for, or letting it go. */
  protected async openQuest(v: View, q: Quest): Promise<void> {
    const { choice, goal } = questText(q);
    const track = choice.goal.track;
    const canTrain = track !== undefined && this.pickingDate() !== null && track !== this.trackId() && v.available.includes(track);
    const sheet = await this.sheets.create({
      header: choice.text,
      subHeader: `${goal}, ${q.progress} of ${choice.goal.count} done. Pays ${giftText(choice.gift, q.zone, v.tavernTokens)}.`,
      buttons: [
        ...(canTrain ? [{ text: `Train ${TRACKS[track].name} today`, handler: () => this.train(track) }] : []),
        { text: 'Let this quest go', role: 'destructive', data: 'let-go' },
        { text: 'Close', role: 'cancel' },
      ],
    });
    await sheet.present();
    if ((await sheet.onDidDismiss<string>()).data !== 'let-go') return;
    await (await this.store.ready()).letQuestGo(q.id);
    await this.load();
  }

  /** What today's task would do for the quests that ask for something in particular. */
  protected questLines(v: View, id: TrackId): string[] {
    return v.road.quests.flatMap((q) => {
      const { text, goal } = questText(q).choice;
      if (goal.track && goal.track !== id) return [];
      if (goal.deed) return [`For your quest, ${goal.deed}.`];
      if (!goal.track && !goal.hard) return [];
      return [`${goal.hard ? 'The Hard one counts' : 'This counts'} toward your quest: ${text}.`];
    });
  }

  /** §7.8: a meeting or a landmark. */
  protected async visit(stop: RoadStop): Promise<void> {
    const v = this.view();
    if (!v?.realm) return;
    const { hero, look } = v.realm;
    const modal = await this.modals.create({
      component: StopModal,
      componentProps: {
        stop,
        road: v.road,
        tavernTokens: v.tavernTokens,
        position: hero.zone === stop.zone ? hero.position : 0,
        look,
        boss: ZONES[hero.bossesCleared]?.boss,
      },
    });
    await this.over(async () => {
      await modal.present();
      await modal.onDidDismiss();
    });
    await this.load();
  }

  /** §8.5: one session at the forge. */
  protected async openForge(items: readonly Item[]): Promise<void> {
    const modal = await this.modals.create({ component: ForgeModal, componentProps: { items } });
    await this.over(async () => {
      await modal.present();
      await modal.onDidDismiss();
    });
    await this.load();
  }

  /** Playtest mode: the mini-games, to practise. */
  protected async openPractice(): Promise<void> {
    const modal = await this.modals.create({ component: PracticeModal });
    await this.over(async () => {
      await modal.present();
      await modal.onDidDismiss();
    });
  }

  /** Playtest mode: any boss, at its own power at least, with nothing saved. */
  protected async practise(): Promise<void> {
    const sheet = await this.sheets.create({
      header: 'Practice duel',
      buttons: [...ZONES.map((z) => ({ text: `${z.k}. ${z.boss}`, data: z.k })), { text: 'Cancel', role: 'cancel' }],
    });
    await sheet.present();
    const { data } = await sheet.onDidDismiss<number>();
    if (data) await this.over(() => this.duels.fight(data, 'practice'));
  }

  protected sessionLabel(s: Session): string {
    return rungLabelAt(s.trackId, s.rungIndex);
  }

  /** "Week of 2 Mar" in the device's locale. */
  protected weekName(weekStart: string): string {
    return localInstant(weekStart, '12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  protected unlockNote(id: TrackId): string {
    const t = TRACKS[id];
    return `Your hero gains ${t.stat} and an empty ${SLOT_NAMES[t.slot].toLowerCase()} slot. Place it to add it to the rotation.`;
  }

  /** §9.3: the unlocked track's first placement (§5.3). */
  protected async place(trackId: TrackId): Promise<void> {
    const modal = await this.modals.create({ component: PlacementModal, componentProps: { trackId, first: true } });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<number | null>();
    if (role !== 'confirm' || data === undefined) return;
    await (await this.store.ready()).place(trackId, data);
    void this.reminders.reschedule();
    await this.load();
  }

  /** §9.1. */
  protected async openChest(weekStart: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      this.opened.set(await (await this.store.ready()).openChest(weekStart));
      await this.load();
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  /** §9.2: either answer resets the run; accepting raises the goal from this week. */
  protected async answerGoal(accept: boolean): Promise<void> {
    await (await this.store.ready()).answerGoalOffer(accept, today());
    await this.load();
  }

  protected logYesterday(): void {
    this.selected.set(null);
    this.loggingYesterday.set(true);
  }

  protected cancelYesterday(): void {
    this.selected.set(null);
    this.loggingYesterday.set(false);
  }

  protected async dismiss(id: string): Promise<void> {
    await (await this.store.ready()).markSeen([id]);
    await this.load();
  }

  protected async swap(v: View): Promise<void> {
    const date = this.pickingDate();
    const current = this.trackId();
    if (!date) return;
    const sheet = await this.sheets.create({
      header: 'Do something else today',
      buttons: [
        ...v.available
          .filter((id) => id !== current)
          .map((id) => ({
            text: TRACKS[id].name,
            handler: () => {
              this.swapped.set({ date, trackId: id });
              this.selected.set(null);
            },
          })),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  /**
   * §7.7 with §5.2's swap: the first stat the next boss still demands whose track isn't today's,
   * when there is a task to pick and that track is in the rotation.
   */
  protected trainFor(v: View, goal: NextGoal): Demand | null {
    if (!this.pickingDate()) return null;
    return goal.needs.find((d) => !d.met && d.trackId !== this.trackId() && v.available.includes(d.trackId)) ?? null;
  }

  /** Swaps today's task to the demanded track (§5.2: today only). */
  protected train(trackId: TrackId): void {
    const date = this.pickingDate();
    if (!date) return;
    this.swapped.set({ date, trackId });
    this.selected.set(null);
  }

  /** The boss whose unmet demand this track's task works toward, if any (§7.7). */
  protected demandedBy(v: View, id: TrackId): string | null {
    const g = v.realm?.goal;
    return g && g.needs.some((d) => !d.met && d.trackId === id) ? g.boss : null;
  }

  protected outlookText(id: TrackId): string | null {
    const n = this.view()?.outlooks[id];
    if (n === null || n === undefined) return null;
    return `about ${n} more to level up`;
  }

  /** §5.4: Done logs the selected tier as `right`; Too easy / Too much log it with that feel. */
  protected async didIt(date: string, trackId: TrackId, feel: Feel): Promise<void> {
    const tier = this.selected();
    if (!tier || this.busy()) return;
    this.busy.set(true);
    try {
      const game = await this.store.ready();
      const wasLit = this.view()?.forge !== null;
      const r = await game.logSession({ localDate: date, trackId, tier, feel, yesterday: date !== this.view()?.date, deed: this.deed() !== null && this.deedDone() });
      // A Sunday logged on Monday can close last week (§9), and today's reminder is now moot (§10).
      await game.closeWeeks(today());
      void this.reminders.reschedule();
      this.selected.set(null);
      this.deedDone.set(false);
      this.swapped.set(null);
      this.loggingYesterday.set(false);
      await this.load();
      await this.showRewards(r, date !== this.view()?.date, !wasLit && this.view()?.forge !== null);
    } catch (error) {
      this.failure.set(error instanceof DayAlreadyLoggedError ? 'That day already has a task logged.' : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  /** §11 reward screen; closing it marks "While you were away" seen. */
  private async showRewards(result: LogResult, yesterday: boolean, forgeLit: boolean): Promise<void> {
    const game = await this.store.ready();
    const [away, hero, outlook, items, demands] = await Promise.all([
      game.unseenJournal(),
      game.hero(),
      game.promotionOutlook(result.session.trackId),
      game.items(),
      game.demands(),
    ]);
    const roadTo = hero ? { zone: hero.zone, position: hero.position } : null;
    const camped = hero !== null && hero.bossBlockedK === hero.zone;
    const bossReady = camped && canFace(hero.zone, result.power.after, demands);
    const modal = await this.modals.create({
      component: RewardModal,
      componentProps: {
        result,
        yesterday,
        away,
        purse: hero?.gold ?? 0,
        outlook,
        roadFrom: lastRoadSeen() ?? result.simulated.from,
        roadTo,
        look: lookOf(items),
        bossesCleared: hero?.bossesCleared ?? 0,
        camped,
        bossReady,
        forgeLit,
      },
    });
    const { role } = await this.over(async () => {
      await modal.present();
      return modal.onDidDismiss();
    });
    await game.markSeen(away.map((e) => e.id));
    if (roadTo) rememberRoadSeen(roadTo);
    if (role === 'fight' && hero) await this.over(() => this.duels.fight(hero.zone, 'real'));
    await this.load();
    if (role === 'stop' && result.stop) await this.visit(result.stop);
  }

  private async load(): Promise<void> {
    try {
      const game = await this.store.ready();
      await this.store.settled();
      const date = today();
      const [due, tracks, available, todaySession, yesterdaySession, comebacks, chests, goalOffer, hero, gear, items, demands, forge, road, boons] = await Promise.all([
        game.dueTrack(),
        game.tracks(),
        game.available(),
        game.sessionOn(date),
        game.sessionOn(addDays(date, -1)),
        game.unseenJournal('comeback'),
        game.chests(),
        game.goalOffer(),
        game.hero(),
        game.gear(),
        game.items(),
        game.demands(),
        game.forge(date),
        game.road(),
        game.boons(),
      ]);
      const outlooks = Object.fromEntries(await Promise.all(available.map(async (id) => [id, await game.promotionOutlook(id)] as const)));
      if (this.view() && this.view()?.date !== date) {
        // The day changed under the page (midnight, or a playtest skip): start the day fresh.
        this.swapped.set(null);
        this.selected.set(null);
        this.loggingYesterday.set(false);
      }
      const power = hero ? heroPower(basePower(tracks.filter((t) => t.placedAt !== null)), gear, hero.conditioning) : 0;
      this.view.set({
        date,
        due,
        levels: Object.fromEntries(tracks.map((t) => [t.trackId, t.level])),
        available,
        todaySession,
        yesterdayOpen: yesterdaySession === null,
        comebacks,
        outlooks,
        unplaced: ROTATION_ORDER.filter((id) => tracks.some((t) => t.trackId === id && t.placedAt === null)),
        chests,
        forge: forge === null ? null : items.filter((i) => i.equipped && canForge(i)),
        goalOffer,
        road,
        tavernTokens: boons.questTokens,
        realm: hero && {
          hero,
          look: lookOf(items),
          goal: nextGoal(hero, power, tracks.find((t) => t.trackId === 'walk')?.level ?? 1, demands),
          floor: floorOf(hero.zone, hero.position),
          fighter: {
            zone: hero.zone,
            progress: hero.position / ZONES[hero.zone - 1].length,
            power,
            look: lookOf(items),
            atBoss: hero.bossBlockedK === hero.zone,
          },
        },
      });
      this.failure.set(null);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}

