/**
 * The Hero tab (spec §11): the hero fighting along the road (§12), the next boss to strive for
 * and the way into its duel (§7.6), or the hint when camped short of it (§7.5), the road as one
 * scene per zone with a rematch at each beaten boss, power with its breakdown, the
 * conditioning bar and its state (§7.2), stats per track, what tokens and gold are for, the
 * equipment slots with equip, temper and let go (§8.2–8.4) and the relic worn (§3.6), the duel
 * moves (§7.6), and the journal. Its Village side raises the village with gold (§3.5). Opening the tab runs the simulation up to now (§7.3).
 */

import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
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
import { AlertController } from '@ionic/angular/alert-controller';
import { IonButton } from '@ionic/angular/ion-button';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonSegment } from '@ionic/angular/ion-segment';
import { IonSegmentButton } from '@ionic/angular/ion-segment-button';
import { LEGEND_TITLE, RELICS, type Relic, ROTATION_ORDER, SLOT_NAMES, TRACKS, ZONES, type BuildingId, type Slot, type Zone } from '@metrum/fit-for-the-realm-content';
import type { Built, GameRepo, Hero, Item, JournalEntry, RoadState } from '@metrum/fit-for-the-realm-data';
import {
  basePower,
  bossHint,
  CONDITIONING_MAX,
  conditioningState,
  effectivePower,
  floorOf,
  powerBreakdown,
  temperCost,
  type BossHint,
  type Boons,
  type PowerBreakdown,
} from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { Duels } from '../fight/duels';
import { MovesList } from '../fight/moves-list';
import { appClock } from '../platform/playtest';
import { RoadStrip } from '../road/road-strip';
import { placesOf, type Place } from '../road/road-text';
import { GOLD_USE, powerText, RARITY_NAMES, SLOT_GLYPHS, TOKEN_USE } from '../shared/gear-text';
import { journalDay, journalText, journalWhen } from '../shared/journal-text';
import type { Fighter } from './battle';
import { BattleCanvas } from './battle-canvas';
import { HeroCanvas } from './hero-canvas';
import { NextGoalBar } from './next-goal';
import { fellOn, lookAt, lookOf, nextGoal, type NextGoal } from './road';
import type { Look } from './scene';
import { VillageView } from '../village/village-view';

type RoadMark = 'cleared' | 'current' | 'frontier' | 'locked' | 'reached';

interface RoadStop {
  readonly zone: Zone;
  readonly mark: RoadMark;
  readonly cleared: boolean;
  /** The hero in this scene: as they were when its boss fell, or as they are now. */
  readonly look: Look;
  readonly note: string;
  /** Its landmarks (§7.8), once the hero has reached the zone. */
  readonly places: readonly Place[];
}

interface SlotView {
  readonly slot: Slot;
  readonly track: string;
  readonly equipped: Item | null;
  /** Every owned item for the slot, strongest first. */
  readonly items: readonly Item[];
  /** The items not equipped, which can be let go (§8.4). */
  readonly spares: readonly Item[];
  /** The tokens letting every spare go gives back. */
  readonly spareTokens: number;
}

interface View {
  readonly name: string;
  readonly legend: boolean;
  readonly hero: Hero;
  readonly zone: Zone;
  readonly camped: boolean;
  readonly fighter: Fighter;
  readonly goal: NextGoal | null;
  readonly power: PowerBreakdown;
  readonly conditioningPct: number;
  readonly conditioningText: string;
  readonly hint: (BossHint & { readonly boss: string; readonly bossPower: number }) | null;
  readonly stats: readonly { readonly id: string; readonly stat: string; readonly track: string; readonly level: number; readonly training: number }[];
  /** `G` (§7.1). */
  readonly gear: number;
  readonly slots: readonly SlotView[];
  readonly road: readonly RoadStop[];
  /** The landmarks to the next boss, and what is prepared for it (§7.8). */
  readonly along: RoadState;
  /** Set while the hero waits at the end of a cleared zone for power to hold the next. */
  readonly waitingFor: Zone | null;
  /** The road in floors: ten a zone, the boss on every tenth. */
  readonly floor: number;
  readonly journal: readonly { readonly id: string; readonly when: string; readonly text: string }[];
  readonly look: Look;
  readonly village: readonly Built[];
  readonly boons: Boons;
  /** Every relic won, in boss order. */
  readonly relics: readonly Relic[];
  readonly worn: Relic | null;
  /** The boss that fell in the last day, if one did: the village is still feasting (§3.5). */
  readonly festival: string | null;
}

@Component({
  selector: 'ffr-hero-page',
  imports: [
    DecimalPipe,
    BattleCanvas,
    HeroCanvas,
    NextGoalBar,
    RoadStrip,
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
    IonButton,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    MovesList,
    VillageView,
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

        <ion-segment class="side" [value]="side()" (ionChange)="pickSide($event)">
          <ion-segment-button value="hero"><ion-label>Hero</ion-label></ion-segment-button>
          <ion-segment-button value="village"><ion-label>Village</ion-label></ion-segment-button>
        </ion-segment>

        @if (side() === 'village') {
          <ffr-village
            [built]="v.village"
            [gold]="v.hero.gold"
            [perHour]="v.zone.goldPerHour"
            [look]="v.look"
            [bossesCleared]="v.hero.bossesCleared"
            [festival]="v.festival"
            [busy]="busy()"
            [error]="gearError()"
            (build)="build($event)"
          />
        } @else {
        <ffr-battle-canvas [fighter]="v.fighter" [covered]="fighting()" />
        <p class="where">
          <strong>Floor {{ v.floor }}</strong> · {{ v.zone.name }}
          @if (v.camped) {
            · camped before {{ v.zone.boss }}
          } @else if (v.waitingFor; as next) {
            · at the border; {{ next.name }} needs power {{ next.holdAt }}
          }
        </p>

        @if (v.goal?.ready) {
          <ion-card class="hint">
            <ion-card-header>
              <ion-card-subtitle>It bars the road, and waits for you</ion-card-subtitle>
              <ion-card-title>{{ v.zone.boss }}</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <p>Its power is {{ v.zone.bossPower }}. Your hero has {{ v.power.power }}.</p>
              <ion-button expand="block" [disabled]="busy()" (click)="fight(v.zone.k, 'real')">Fight {{ v.zone.boss }}</ion-button>
            </ion-card-content>
          </ion-card>
        } @else if (v.hint; as h) {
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
        } @else if (v.goal; as g) {
          <ffr-next-goal class="goal" [goal]="g" />
        }
        @if (v.goal) {
          <ffr-road-strip [zone]="v.hero.bossesCleared + 1" [road]="v.along" [progress]="v.hero.zone > v.hero.bossesCleared ? v.fighter.progress : 0" />
        }

        <section class="road">
          <h2>The road so far</h2>
          <ol #strip>
            @for (r of v.road; track r.zone.k) {
              <li [class]="r.mark">
                <ffr-hero-canvas framing="portrait" [height]="130" [zone]="r.zone.k" [bossBeaten]="r.cleared" [look]="r.look" [veiled]="r.mark === 'locked'" />
                <small>Floors {{ (r.zone.k - 1) * 10 + 1 }}–{{ r.zone.k * 10 }}{{ r.mark === 'current' ? ' · here now' : '' }}</small>
                <strong>{{ r.zone.name }}</strong>
                <span class="note">{{ r.note }}</span>
                @if (r.places.length) {
                  <ul class="places">
                    @for (p of r.places; track p.name) {
                      <li [class.seen]="p.state === 'done'">{{ p.state === 'done' ? '✓' : '·' }} {{ p.name }}</li>
                    }
                  </ul>
                }
                @if (r.cleared) {
                  <ion-button size="small" fill="clear" [disabled]="busy()" (click)="fight(r.zone.k, 'rematch')">Rematch</ion-button>
                }
              </li>
            }
          </ol>
        </section>

        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>Power</ion-card-subtitle>
            <ion-card-title class="power">{{ v.power.power }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            <p class="breakdown">
              Stats {{ v.power.base }} × gear {{ v.power.gear | number: '1.2-2' }} × conditioning {{ v.power.conditioning | number: '1.2-2' }}
            </p>
            <h3>Stats</h3>
            <p class="why">10 power a level. Every task trains its stat toward the next one, and power rises as it does.</p>
            <ul class="stats">
              @for (s of v.stats; track s.id) {
                <li>
                  <span>{{ s.stat }}</span> {{ s.level }} <small>({{ s.track }})</small>
                  <div class="bar" role="progressbar" [attr.aria-label]="s.stat + ' training'" [attr.aria-valuenow]="s.training" aria-valuemin="0" aria-valuemax="10">
                    <div class="fill" [style.width.%]="10 * s.training"></div>
                  </div>
                </li>
              }
            </ul>
            <h3>Conditioning</h3>
            <p class="why">How much of that power your hero can use: half when it is empty, all of it when it is full. Any task fills it, and it drains after a few days off.</p>
            <div class="bar" role="progressbar" aria-label="Conditioning" [attr.aria-valuenow]="v.hero.conditioning" aria-valuemin="0" [attr.aria-valuemax]="max">
              <div class="fill" [style.width.%]="v.conditioningPct"></div>
            </div>
            <p class="state">Conditioning {{ v.conditioningPct | number: '1.0-0' }}% — {{ v.conditioningText }}</p>
            <dl class="purse">
              <dt>{{ v.hero.tokens }} effort {{ v.hero.tokens === 1 ? 'token' : 'tokens' }}</dt>
              <dd>{{ tokenUse }}</dd>
              <dt>{{ v.hero.gold }} gold</dt>
              <dd>{{ goldUse }}</dd>
            </dl>
          </ion-card-content>
        </ion-card>

        <ion-card class="gear">
          <ion-card-header>
            <ion-card-subtitle>Equipment · gear power {{ v.gear }}</ion-card-subtitle>
          </ion-card-header>
          <ion-card-content>
            <ul class="slots">
              @for (s of v.slots; track s.slot) {
                <li [class.open]="openSlot() === s.slot">
                  <button type="button" class="slot" [attr.aria-expanded]="openSlot() === s.slot" (click)="toggle(s.slot)">
                    <span class="glyph" aria-hidden="true">{{ glyphs[s.slot] }}</span>
                    <span class="what">
                      <small>{{ slotNames[s.slot] }} · {{ s.track }}</small>
                      @if (s.equipped; as e) {
                        <span class="item-name" [attr.data-rarity]="e.rarity">{{ e.name }}</span>
                      } @else {
                        <span class="none">Empty: a Hard {{ s.track.toLowerCase() }} task drops one</span>
                      }
                    </span>
                    <span class="pow">{{ s.equipped ? powerText(s.equipped) : '' }}</span>
                  </button>
                  @if (openSlot() === s.slot) {
                    @if (s.items.length) {
                      <p class="temper-why">Tempering spends effort tokens to make an item stronger for good: +1 power each time, up to five times.</p>
                    }
                    <ul class="owned">
                      @for (i of s.items; track i.id) {
                        <li>
                          <span class="item-name" [attr.data-rarity]="i.rarity">{{ i.name }}</span>
                          <small>{{ rarities[i.rarity] }} · power {{ powerText(i) }}{{ i.tempers ? ' (tempered ' + i.tempers + '/5)' : '' }}</small>
                          <span class="acts">
                            @if (i.equipped) {
                              <span class="on">Equipped</span>
                            } @else {
                              <ion-button size="small" fill="outline" [disabled]="busy()" (click)="equip(i.id)">Equip</ion-button>
                            }
                            @if (temperCost(i.tempers, v.boons.temperOff); as cost) {
                              <ion-button size="small" fill="clear" [disabled]="busy() || v.hero.tokens < cost" (click)="temper(i.id)">
                                Temper to {{ i.power + i.tempers + 1 }} · {{ cost }} tokens
                              </ion-button>
                            } @else {
                              <span class="maxed">Fully tempered</span>
                            }
                            @if (!i.equipped) {
                              <ion-button size="small" fill="clear" color="medium" [disabled]="busy()" (click)="letGo([i])">Let go · {{ backText(i.tokensSpent) }}</ion-button>
                            }
                          </span>
                        </li>
                      } @empty {
                        <li class="none">Log a Hard {{ s.track.toLowerCase() }} task to find your first {{ slotNames[s.slot].toLowerCase() }}.</li>
                      }
                    </ul>
                    @if (s.spares.length) {
                      <p class="temper-why">Letting go clears your pack. You get back the tokens you spent tempering an item, and nothing for one you never tempered.</p>
                    }
                    @if (s.spares.length > 1) {
                      <ion-button class="clear-out" size="small" fill="outline" color="medium" [disabled]="busy()" (click)="letGo(s.spares)">
                        Let go of all {{ s.spares.length }} spares · {{ backText(s.spareTokens) }}
                      </ion-button>
                    }
                  }
                </li>
              }
              @if (v.relics.length) {
                <li [class.open]="relicsOpen()">
                  <button type="button" class="slot" [attr.aria-expanded]="relicsOpen()" (click)="relicsOpen.set(!relicsOpen())">
                    <span class="glyph" aria-hidden="true">{{ v.worn?.glyph ?? '◌' }}</span>
                    <span class="what">
                      <small>Relic · {{ v.relics.length }} of {{ allRelics }} won</small>
                      @if (v.worn; as r) {
                        <span class="item-name">{{ r.name }}</span>
                        <small>{{ r.does }}</small>
                      } @else {
                        <span class="none">None worn</span>
                      }
                    </span>
                  </button>
                  @if (relicsOpen()) {
                    <p class="temper-why">Each boss leaves one, the first time it falls. Your hero wears one at a time, and can change it whenever you like.</p>
                    <ul class="owned">
                      @for (r of v.relics; track r.zone) {
                        <li>
                          <span class="item-name">{{ r.glyph }} {{ r.name }}</span>
                          <small>{{ r.does }}</small>
                          <span class="acts">
                            @if (r === v.worn) {
                              <span class="on">Worn</span>
                            } @else {
                              <ion-button size="small" fill="outline" [disabled]="busy()" (click)="wear(r.zone)">Wear</ion-button>
                            }
                          </span>
                        </li>
                      }
                    </ul>
                  }
                </li>
              }
            </ul>
            @if (gearError(); as e) {
              <p class="gear-error" role="alert">{{ e }}</p>
            }
          </ion-card-content>
        </ion-card>

        <ion-card>
          <ion-card-header><ion-card-subtitle>Duel moves</ion-card-subtitle></ion-card-header>
          <ion-card-content>
            <p class="why">You take one into each duel, and right answers charge it. A fine showing at sparring teaches you more, and so do some quests.</p>
            <ffr-moves-list />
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
        }
      } @else {
        <div class="empty-state" aria-busy="true"><ion-spinner /></div>
      }
    </ion-content>
  `,
  styles: `
    .who h1 { margin: 0; font-size: 1.6rem; }
    .who .title { margin: 2px 0 0; color: var(--ion-color-primary); font-weight: 700; }
    .who { margin-bottom: 12px; }
    .side { margin-bottom: 12px; }
    .where { margin: 8px 4px 4px; color: var(--ion-color-medium); }
    .where strong { color: var(--ion-text-color); }
    ion-card { margin: 12px 0; }
    .power { font-size: 2.2rem; }
    .breakdown, .state { margin: 0 0 8px; }
    .purse { margin: 12px 0 0; }
    .purse dt { font-weight: 600; color: var(--ion-text-color); }
    .purse dd { margin: 0 0 8px; font-size: 0.85rem; }
    .goal { margin: 10px 4px 0; }
    .bar { height: 10px; border-radius: 5px; background: var(--ion-color-light); overflow: hidden; margin-bottom: 6px; }
    .fill { height: 100%; background: var(--ion-color-primary); }
    .stats { list-style: none; padding: 0; margin: 8px 0; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; }
    .stats span { font-weight: 600; }
    .stats .bar { height: 5px; margin: 3px 0 6px; }
    ion-card-content h3 { margin: 12px 0 2px; font-size: 0.95rem; font-weight: 700; color: var(--ion-text-color); }
    .why { margin: 0 0 6px; font-size: 0.85rem; color: var(--ion-color-medium); }
    .stats small { color: var(--ion-color-medium); }
    .road h2 { font-size: 1rem; margin: 20px 4px 8px; }
    .road ol { position: relative; list-style: none; margin: 0 -16px; padding: 0 16px 8px; display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x proximity; }
    .road li { flex: 0 0 230px; scroll-snap-align: center; display: flex; flex-direction: column; }
    .road small { color: var(--ion-color-medium); margin-top: 6px; font-variant-numeric: tabular-nums; }
    .road .note { color: var(--ion-color-medium); font-size: 0.85rem; }
    .road .places { list-style: none; margin: 4px 0 0; padding: 0; font-size: 0.8rem; color: var(--ion-color-medium); }
    .road .places li { display: block; flex: none; }
    .road .places .seen { color: var(--ion-text-color); }
    .road ion-button { align-self: flex-start; margin: 0; text-transform: none; letter-spacing: 0; --padding-start: 0; }
    .road .current small { color: var(--ion-color-primary); font-weight: 700; }
    .road .current ffr-hero-canvas { outline: 3px solid var(--ion-color-primary); outline-offset: -1px; border-radius: 12px; }
    .road .locked strong { color: var(--ion-color-medium); }
    .journal { list-style: none; padding: 0; margin: 0; }
    .journal li { padding: 4px 0; border-bottom: 1px solid var(--ion-color-light); }
    .journal .when { color: var(--ion-color-medium); font-size: 0.8rem; display: block; }
    .journal .empty { color: var(--ion-color-medium); border: 0; }
    .hint ion-card-title { color: var(--ion-color-primary); }
    .hint p { margin: 0 0 4px; }
    .slots, .owned { list-style: none; padding: 0; margin: 0; }
    .slots > li { border-bottom: 1px solid var(--ion-color-light); }
    .slots > li:last-child { border-bottom: 0; }
    .slot { all: unset; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 2em 1fr auto; gap: 8px; align-items: center; padding: 8px 0; cursor: pointer; }
    .slot:focus-visible { outline: 2px solid var(--ion-color-primary); }
    .slot .glyph { font-size: 1.5rem; text-align: center; }
    .slot .what { display: flex; flex-direction: column; min-width: 0; }
    .slot small, .owned small { color: var(--ion-color-medium); font-size: 0.78rem; }
    .slot .pow { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--ion-text-color); }
    .item-name { font-weight: 600; color: var(--ion-text-color); }
    .item-name[data-rarity='rare'] { color: #2f7de1; }
    .item-name[data-rarity='epic'] { color: #a04de0; }
    .none { color: var(--ion-color-medium); font-size: 0.9rem; }
    .owned { padding: 0 0 8px 8px; }
    .owned li { display: flex; flex-direction: column; padding: 6px 0; border-top: 1px dashed var(--ion-color-light); }
    .owned .acts { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 2px; }
    .owned ion-button, .clear-out { text-transform: none; letter-spacing: 0; --padding-start: 8px; --padding-end: 8px; }
    .owned .on { color: var(--ion-color-success); font-weight: 600; font-size: 0.85rem; margin-right: 8px; }
    .owned .maxed { color: var(--ion-color-medium); font-size: 0.85rem; }
    .temper-why { margin: 0 0 4px 8px; font-size: 0.85rem; color: var(--ion-color-medium); }
    .clear-out { margin: 0 0 12px 8px; }
    .gear-error { color: var(--ion-color-danger); margin: 8px 0 0; }
  `,
})
export class HeroPage implements ViewWillEnter {
  private readonly store = inject(Store);
  private readonly alerts = inject(AlertController);
  private readonly duels = inject(Duels);
  /** A duel is open over the page, so the road's fighting can stop. */
  protected readonly fighting = signal(false);
  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');
  private readonly moves = viewChild(MovesList);
  private shownZone = 0;
  protected readonly view = signal<View | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly legendTitle = LEGEND_TITLE;
  protected readonly max = CONDITIONING_MAX;

  protected readonly glyphs = SLOT_GLYPHS;
  protected readonly rarities = RARITY_NAMES;
  protected readonly slotNames = SLOT_NAMES;
  protected readonly powerText = powerText;
  protected readonly tokenUse = TOKEN_USE;
  protected readonly goldUse = GOLD_USE;
  protected readonly temperCost = temperCost;
  protected readonly allRelics = RELICS.length;
  protected readonly relicsOpen = signal(false);
  protected readonly openSlot = signal<Slot | null>(null);
  protected readonly busy = signal(false);
  protected readonly gearError = signal<string | null>(null);
  protected readonly side = signal<'hero' | 'village'>('hero');

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async fight(zone: number, kind: 'real' | 'rematch'): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.fighting.set(true);
    try {
      await this.duels.fight(zone, kind);
    } finally {
      this.busy.set(false);
      this.fighting.set(false);
    }
    await this.load();
  }

  protected pickSide(event: Event): void {
    const value = (event as CustomEvent<{ value?: unknown }>).detail.value;
    this.side.set(value === 'village' ? 'village' : 'hero');
    this.gearError.set(null);
    const zone = this.view()?.hero.zone;
    if (value !== 'village' && zone) {
      // The road strip is drawn afresh, so bring the hero's scene back to the middle.
      this.shownZone = 0;
      this.centreRoad(zone);
    }
  }

  /** §3.5: gold builds the village. Refusals (not enough gold) show under the list. */
  protected build(id: BuildingId): Promise<void> {
    return this.gearAction((game) => game.build(id));
  }

  protected toggle(slot: Slot): void {
    this.openSlot.update((s) => (s === slot ? null : slot));
  }

  protected backText(tokens: number): string {
    return tokens ? `${tokens} tokens back` : 'nothing back';
  }

  protected equip(itemId: string): Promise<void> {
    return this.gearAction((game) => game.equip(itemId));
  }

  protected wear(zone: number): Promise<void> {
    return this.gearAction((game) => game.wearRelic(zone));
  }

  protected temper(itemId: string): Promise<void> {
    return this.gearAction((game) => game.temper(itemId));
  }

  /** §8.4: asks first, since a let-go item doesn't come back. */
  protected async letGo(items: readonly Item[]): Promise<void> {
    const refund = items.reduce((sum, i) => sum + i.tokensSpent, 0);
    const what = items.length === 1 ? items[0].name : `these ${items.length} items`;
    const alert = await this.alerts.create({
      header: `Let go of ${what}?`,
      message: `${items.length === 1 ? 'It leaves' : 'They leave'} your pack for good.${refund ? ` You get back the ${refund} effort tokens you spent tempering.` : ' You never tempered ' + (items.length === 1 ? 'it' : 'them') + ', so nothing comes back.'}`,
      buttons: [
        { text: 'Keep', role: 'cancel' },
        { text: 'Let go', role: 'confirm' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role === 'confirm') await this.gearAction((game) => game.letGo(items.map((i) => i.id)));
  }

  private async gearAction(act: (game: GameRepo) => Promise<unknown>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await act(await this.store.ready());
      this.gearError.set(null);
    } catch (error) {
      this.gearError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }

  /** Brings the hero's own scene to the middle of the strip, when they have moved zone. */
  private centreRoad(zone: number): void {
    if (zone === this.shownZone) return;
    setTimeout(() => {
      const strip = this.strip()?.nativeElement;
      const here = strip?.children[zone - 1] as HTMLElement | undefined;
      if (!strip || !here?.offsetWidth) return;
      strip.scrollLeft = here.offsetLeft - (strip.clientWidth - here.offsetWidth) / 2;
      this.shownZone = zone;
    });
  }

  private async load(): Promise<void> {
    try {
      // §7.3: the Hero tab opening is one of the points the simulation runs.
      await this.store.catchUp();
      const game = await this.store.ready();
      const [settings, hero, tracks, gear, journal, items, found, falls, village, demands, boons, along] = await Promise.all([
        game.settings(),
        game.hero(),
        game.tracks(),
        game.gear(),
        game.journal(),
        game.items(),
        game.journalOf(['item']),
        game.journalOf(['boss_cleared']),
        game.village(),
        game.demands(),
        game.boons(),
        game.road(),
      ]);
      if (!settings || !hero) {
        this.view.set(null);
        this.failure.set('Finish first run to meet your hero.');
        return;
      }
      const placed = tracks.filter((t) => t.placedAt !== null);
      const base = basePower(placed);
      const zone = ZONES[hero.zone - 1];
      const camped = hero.bossBlockedK === hero.zone;
      const power = powerBreakdown(base, gear, hero.conditioning);
      const look = lookOf(items);
      const fell = fellOn(falls);
      this.view.set({
        name: settings.heroName,
        legend: hero.bossesCleared >= ZONES.length,
        hero,
        zone,
        camped,
        fighter: { zone: hero.zone, progress: hero.position / zone.length, power: power.power, look, atBoss: camped },
        goal: nextGoal(hero, power.power, tracks.find((t) => t.trackId === 'walk')?.level ?? 1, demands),
        power,
        conditioningPct: (100 * hero.conditioning) / CONDITIONING_MAX,
        conditioningText: stateText(hero.conditioning, hero.lastSessionAt, appClock.now(), boons.graceDays),
        // Only when power is what is missing: the goal bar says so when it is a stat (§7.7).
        hint: camped && power.power < zone.bossPower ? { ...bossHint(zone.bossPower, placed, gear, hero.conditioning), boss: zone.boss, bossPower: zone.bossPower } : null,
        stats: ROTATION_ORDER.flatMap((id) => {
          const t = placed.find((p) => p.trackId === id);
          return t ? [{ id, stat: TRACKS[id].stat, track: TRACKS[id].name, level: t.level, training: t.training }] : [];
        }),
        gear,
        // One slot per placed track (§9.3: an unlock adds an empty slot); strongest first.
        slots: ROTATION_ORDER.filter((id) => placed.some((p) => p.trackId === id)).map((id) => {
          const slot = TRACKS[id].slot;
          const owned = items.filter((i) => i.slot === slot).sort((a, b) => effectivePower(b) - effectivePower(a));
          const spares = owned.filter((i) => !i.equipped);
          const spareTokens = spares.reduce((sum, i) => sum + i.tokensSpent, 0);
          return { slot, track: TRACKS[id].name, equipped: owned.find((i) => i.equipped) ?? null, items: owned, spares, spareTokens };
        }),
        road: ZONES.map((z) => {
          const cleared = z.k <= hero.bossesCleared;
          const on = fell.get(z.k);
          const mark = roadMark(z.k, hero);
          return { zone: z, mark, cleared, look: cleared && on ? lookAt(found, on) : look, note: roadNote(z, mark, cleared, on), places: mark === 'locked' ? [] : placesOf(z.k, along.seen, along.waiting) };
        }),
        along,
        floor: floorOf(hero.zone, hero.position),
        waitingFor:
          hero.zone <= hero.bossesCleared && hero.zone < ZONES.length && hero.position >= zone.length ? ZONES[hero.zone] : null,
        journal: journal.map((j) => ({ id: j.id, when: journalWhen(j.at), text: journalText(j) })),
        look,
        village,
        boons,
        relics: RELICS.slice(0, hero.bossesCleared),
        worn: hero.wornRelic === null ? null : RELICS[hero.wornRelic - 1],
        festival: village.length ? feastFor(falls[falls.length - 1], appClock.now()) : null,
      });
      this.failure.set(null);
      void this.moves()?.refresh();
      this.centreRoad(hero.zone);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}

function roadNote(zone: Zone, mark: RoadMark, cleared: boolean, fellAt: string | undefined): string {
  if (cleared) return fellAt ? `${zone.boss} fell, ${journalDay(fellAt)}` : `${zone.boss} fell`;
  return mark === 'locked' ? `${zone.boss} waits. Power ${zone.bossPower} to beat.` : `${zone.boss}: power ${zone.bossPower} to beat`;
}

function roadMark(k: number, hero: Hero): RoadMark {
  if (k === hero.zone) return 'current';
  if (k <= hero.bossesCleared) return 'cleared';
  if (k === hero.frontierZone) return 'frontier';
  return k < hero.frontierZone ? 'reached' : 'locked';
}

/** The boss a village is still feasting for: one that fell in the last 24 hours. */
function feastFor(fall: JournalEntry | undefined, now: string): string | null {
  if (!fall || Date.parse(now) - Date.parse(fall.at) > 86_400_000) return null;
  return ZONES[Number(fall.payload['zone']) - 1]?.boss ?? null;
}

function stateText(conditioning: number, lastSessionAt: string | null, now: string, graceDays: number): string {
  const s = conditioningState(conditioning, lastSessionAt, now, graceDays);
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
