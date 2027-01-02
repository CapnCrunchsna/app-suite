/**
 * The boss duel (spec §7.6), full screen: who is fighting and with what, and the move to take, then round
 * after round, then how it ended. A round is a sign to read and answer, a run of blows to answer from
 * memory, or a weak spot to hit as it crosses the mark, by the boss. A win is saved the moment the last
 * blow lands; a rematch (a boss already beaten) and a playtest practice save nothing. With reduced motion
 * there is no clock: a run waits until the player has it, and the weak spot moves in steps.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import { BOSS_FIGHTS, BOSS_TELLS, BUILDINGS, LEGEND_TITLE, RELICS, SLOT_NAMES, ZONES, type MoveId, type Slot } from '@metrum/fit-for-the-realm-content';
import type { BossWin, Built } from '@metrum/fit-for-the-realm-data';
import {
  answerMs,
  cleanWithin,
  duelHearts,
  FEINT_SHARE,
  FOCUS_FULL,
  fogAround,
  isFogged,
  isRaging,
  NO_BOONS,
  playRound,
  playRun,
  playShot,
  ranksOf,
  RIGHT_ANSWER,
  showMs,
  spotAt,
  startDuel,
  takenMove,
  type Answer,
  type Boons,
  type Duel,
  type DuelKit,
  type MoveRanks,
  type Preparation,
} from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { paint, reducedMotion } from '../hero/paint';
import { BARE, drawFight, type Look } from '../hero/scene';
import { PREP_GLYPHS, prepText } from '../road/road-text';
import { SLOT_GLYPHS } from '../shared/gear-text';
import { duelFrame, LAST_ROUND_MS, ROUND_MS } from './duel-frame';
import { moveAt, MoveChoice } from './move-choice';
import { signRows } from '../village/scout';
import { drawVillage } from '../village/village-art';
import { BLOWS, coaching, costOf, DUEL_PERKS, NAMED, roundText, rulesFor, snowed, spotName, STYLE_TURNS, type Cost } from './duel-text';

/** `intro` before the first round, `show` while a run is shown, `tell` while the player answers, `blows` while a round plays out. */
type Phase = 'intro' | 'show' | 'tell' | 'blows' | 'end';

const ANSWERS: readonly { move: Answer; text: string; why: string }[] = [
  { move: 'strike', text: 'Strike', why: 'at an opening' },
  { move: 'guard', text: 'Guard', why: 'a quick one' },
  { move: 'dodge', text: 'Dodge', why: 'a heavy blow' },
];

const NOTHING_LOST: Readonly<Record<Cost, number>> = { heavy: 0, quick: 0, run: 0, far: 0 };
/** A breath before a run begins. */
const RUN_LEAD_MS = 500;
/** With reduced motion, where the weak spot steps, either side of the mark. */
const STEPS = [-0.3, -0.15, 0, 0.15, 0.3, 0.15, 0, -0.15];
const STEP_MS = 800;
/** Snow drifts to the other half of a sign at this share of the time. */
const SNOW_SHARE = 0.4;

@Component({
  selector: 'ffr-duel-modal',
  imports: [IonContent, IonButton, MoveChoice],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content class="ion-padding">
      <h1>{{ bossName() }}</h1>
      <canvas #canvas role="img" [attr.aria-label]="'Your hero faces ' + bossName() + ' in ' + zoneName()"></canvas>

      @if (phase() === 'intro') {
        <p class="versus">Power <strong>{{ power() }}</strong> against {{ bossPower() }}. You have <strong>{{ hearts() }} hearts</strong>.</p>
        @if (practice()) {
          <p class="quiet">{{ practice() }}</p>
        }
        <p class="known">{{ known() }}</p>
        <ion-button expand="block" (click)="begin()">Fight</ion-button>

        <h2>How it goes</h2>
        <ul class="how">
          @for (rule of rules(); track rule) {
            <li>{{ rule }}</li>
          }
        </ul>

        <h2>Your move</h2>
        <p class="why">Three rounds done right charge it, and then it works in any round.</p>
        <ffr-move-choice [ranks]="ranks()" [picked]="picked()" (pickedChange)="pick($event)" />

        @if (slots().length) {
          <h2>Your gear</h2>
          <ul class="perks">
            @for (s of slots(); track s) {
              <li><span aria-hidden="true">{{ glyphs[s] }}</span> {{ slotNames[s] }}: {{ perks[s] }}</li>
            }
          </ul>
        }
        @if (prepared().length) {
          <h2>From the road</h2>
          <ul class="perks">
            @for (p of prepared(); track p.kind) {
              <li><span aria-hidden="true">{{ prepGlyphs[p.kind] }}</span> {{ prepText(p, bossName()) }}</li>
            }
          </ul>
        }
        @if (helps().length) {
          <h2>With you</h2>
          <ul class="perks">
            @for (h of helps(); track h.name) {
              <li>{{ h.name }}: {{ h.does }}</li>
            }
          </ul>
        }
        @for (set of signs(); track set.when) {
          <h2>From the watchtower: {{ set.when }}</h2>
          <ul class="perks">
            @for (s of set.signs; track s.answer) {
              <li><strong>{{ s.answer }}:</strong> {{ s.sign }}</li>
            }
          </ul>
        }
        <ion-button expand="block" fill="clear" (click)="close()">Not now</ion-button>
      } @else if (duel(); as d) {
        <div class="boss-bar" role="progressbar" [attr.aria-label]="bossName() + ' health'" [attr.aria-valuenow]="d.boss" aria-valuemin="0" [attr.aria-valuemax]="d.maxBoss">
          <div class="fill" [class.raging]="raging()" [style.width.%]="(100 * d.boss) / d.maxBoss"></div>
        </div>
        <p class="hearts" [attr.aria-label]="d.hearts + ' of ' + d.maxHearts + ' hearts left'">
          <span>{{ '♥'.repeat(d.hearts) }}</span><span class="gone">{{ '♥'.repeat(d.maxHearts - d.hearts) }}</span>
          @if (d.wards) {
            <span class="shield" [attr.aria-label]="d.wards + (d.wards === 1 ? ' blow' : ' blows') + ' can still be turned aside'">{{ '🛡'.repeat(d.wards) }}</span>
          }
        </p>

        @if (phase() === 'end') {
          @if (d.over === 'won') {
            <section class="ending won" role="status">
              <h2>You beat {{ bossName() }}!</h2>
              @if (!practice()) {
                @if (nextZone(); as z) {
                  <p>The road to <strong>{{ z.name }}</strong> is open, and the gold there is better: {{ z.goldPerHour }} an hour.</p>
                } @else {
                  <p>The road is yours from end to end. They will call you <strong>{{ legend }}</strong>.</p>
                }
              }
              @if (spoils(); as s) {
                <div class="relic">
                  <span class="glyph" aria-hidden="true">{{ s.relic.glyph }}</span>
                  <strong>{{ s.relic.name }}</strong>
                  <span>{{ s.relic.does }}</span>
                  <small>{{ s.worn ? 'Your hero wears it now.' : 'Wear it from the Hero tab, under Equipment, in place of the one you have.' }}</small>
                </div>
                @if (s.festivalGold) {
                  <canvas #feast class="feast" role="img" aria-label="Your village, hung with bunting"></canvas>
                  <p>The village holds a festival, and your hero is given <strong>{{ s.festivalGold }} gold</strong>.</p>
                }
              }
              @if (saveError(); as e) {
                <p class="error" role="alert">The win was not saved: {{ e }}</p>
                <ion-button expand="block" (click)="save()">Save again</ion-button>
              }
            </section>
            @if (practice()) {
              <ion-button expand="block" fill="outline" (click)="begin()">Fight again</ion-button>
            }
            <ion-button expand="block" [disabled]="saving()" (click)="close()">Onward</ion-button>
          } @else {
            <section class="ending" role="status">
              <h2>You fall back to camp</h2>
              <p>Nothing is lost, and {{ bossName() }} isn't going anywhere. {{ tip() }}</p>
              @if (power() < 1.3 * bossPower()) {
                <p class="quiet">Every 10% of power over its {{ bossPower() }} is another heart, up to three.</p>
              }
            </section>
            <ion-button expand="block" (click)="begin()">Try again</ion-button>
            <ion-button expand="block" fill="clear" (click)="phase.set('intro')">Change your move</ion-button>
            <ion-button expand="block" fill="clear" (click)="close()">Back to the road</ion-button>
          }
        } @else {
          @if (phase() === 'blows') {
            <p class="tell said" role="status">{{ said() }}</p>
          } @else if (d.style === 'signs') {
            <p class="tell" [class.turned]="turnedAt()" role="status">
              <span>
                @for (part of sign(); track $index) {
                  @if (part.hidden) {
                    <span class="snow" aria-label="hidden by snow">{{ part.text }}</span>
                  } @else {
                    <span>{{ part.text }}</span>
                  }
                  {{ ' ' }}
                }
                @if (d.sight) {
                  <small class="named">{{ named[d.intent] }}</small>
                }
              </span>
            </p>
          } @else if (d.style === 'run') {
            @if (phase() === 'show' && timed) {
              <p class="tell blow" role="status" [attr.data-blow]="blowShown()">
                @if (blowShown(); as b) {
                  <span><span aria-hidden="true">{{ blows[b].glyph }}</span> {{ blows[b].name }}</span>
                }
              </p>
            } @else {
              <p class="tell" role="status">{{ phase() === 'show' ? 'Learn the run.' : 'Now answer it, in order.' }}</p>
            }
            <ol class="run" aria-label="The run">
              @for (b of d.run; track $index) {
                <li [class.now]="phase() === 'tell' ? $index === answers().length : $index === shownAt()" [class.done]="$index < answers().length" [attr.data-blow]="inView($index) ? b : null">
                  {{ inView($index) ? blows[b].name : $index + 1 }}
                </li>
              }
            </ol>
          } @else {
            <p class="tell" role="status">Loose as {{ spotIs() }} crosses the mark.</p>
            <div class="range" aria-hidden="true">
              <div class="spot" [style.left.%]="100 * spot()"></div>
              @if (fog(); as f) {
                <div class="fog" [style.left.%]="100 * (d.spot.mark - f)" [style.width.%]="200 * f"></div>
              }
              <div class="mark" [style.left.%]="100 * d.spot.mark" [style.width.%]="200 * clean()"></div>
              <div class="notch" [style.left.%]="100 * d.spot.mark"></div>
            </div>
          }
          @if (timed) {
            <div class="clock" aria-hidden="true"><div [style.width.%]="phase() === 'tell' ? left() : 0"></div></div>
          }
          @if (shooting()) {
            <div class="moves one">
              <button type="button" [disabled]="phase() !== 'tell'" (pointerdown)="loose()" (click)="loose()"><strong>Loose</strong></button>
            </div>
          } @else if (phase() === 'show' && !timed) {
            <div class="moves one"><button type="button" (click)="startAnswer()"><strong>I have it</strong></button></div>
          } @else {
            <div class="moves">
              @for (m of moves; track m.move) {
                <button type="button" [disabled]="phase() !== 'tell'" (click)="answer(m.move)">
                  <strong>{{ m.text }}</strong><small>{{ m.why }}</small>
                </button>
              }
            </div>
          }
          <button type="button" class="great" [class.ready]="d.focus >= full" [disabled]="!canSpecial()" (click)="special()">
            <strong>{{ taken().name }}</strong>
            <small>{{ d.focus >= full ? 'Ready' : d.focus + ' of ' + full }}</small>
          </button>
          <ion-button class="leave" expand="block" fill="clear" size="small" (click)="close()">Leave the fight</ion-button>
        }
      }
    </ion-content>
  `,
  styles: `
    h1 { margin: 4px 0 10px; font-size: 1.5rem; text-align: center; }
    h2 { font-size: 1.1rem; margin: 16px 0 6px; }
    canvas { display: block; width: 100%; height: 240px; border-radius: 14px; }
    .versus { text-align: center; margin: 12px 0 4px; }
    .known { margin: 10px 0 8px; text-align: center; font-size: 1.1rem; font-weight: 600; }
    .quiet { color: var(--ion-color-medium); text-align: center; margin: 4px 0; font-size: 0.9rem; }
    .why { color: var(--ion-color-medium); margin: 0 0 8px; font-size: 0.9rem; }
    .how { margin: 0; padding-left: 1.2em; }
    .how li { margin-bottom: 6px; }
    .perks { list-style: none; margin: 0 0 16px; padding: 0; font-size: 0.92rem; }
    .perks li { margin-bottom: 2px; }
    .boss-bar { height: 14px; border-radius: 7px; background: var(--ion-color-light); overflow: hidden; margin-top: 12px; }
    .fill { height: 100%; background: #c8433d; transition: width 300ms ease-out; }
    .fill.raging { background: #ff7a1a; }
    .hearts { margin: 6px 0 0; font-size: 1.5rem; line-height: 1.2; color: #e0443e; letter-spacing: 2px; }
    .hearts .gone { color: var(--ion-color-light); }
    .tell { min-height: 3.9em; margin: 10px 0 8px; font-size: 1.25rem; line-height: 1.3; font-weight: 700; display: flex; align-items: center; justify-content: center; text-align: center; }
    .tell.turned { color: #ff7a1a; animation: jolt 220ms ease-out; }
    @keyframes jolt { 0% { transform: translateX(-6px); } 50% { transform: translateX(5px); } 100% { transform: none; } }
    .tell.said { font-weight: 400; font-size: 1.05rem; min-height: 4.64em; color: var(--ion-color-medium); }
    .tell .named { display: block; font-size: 0.9rem; color: #f2b134; }
    .snow { color: transparent; border-radius: 6px; background: repeating-radial-gradient(circle at 20% 30%, #dfeaf2 0 3px, #b9cbd8 3px 7px); user-select: none; }
    .tell.blow { font-size: 2rem; min-height: 2.44em; }
    [data-blow='heavy'] { color: #e0443e; }
    [data-blow='quick'] { color: #2f7de1; }
    [data-blow='open'] { color: #e09a1a; }
    .run { list-style: none; display: flex; gap: 6px; justify-content: center; margin: 0 0 10px; padding: 0; }
    .run li { flex: 1 1 0; text-align: center; font-weight: 700; font-size: 0.85rem; padding: 6px 2px; border-radius: 8px; border: 2px solid var(--ion-color-light); }
    .run li.now { border-color: var(--ion-color-primary); }
    .run li.done { background: var(--ion-color-light); }
    .range { position: relative; height: 56px; margin: 0 0 12px; border-radius: 12px; background: #2c3a4c; overflow: hidden; }
    .range .mark { position: absolute; top: 0; bottom: 0; transform: translateX(-50%); background: rgba(242, 177, 52, 0.45); }
    .range .notch { position: absolute; top: 0; bottom: 0; width: 2px; transform: translateX(-50%); background: #f2b134; }
    .range .spot { position: absolute; top: 50%; width: 22px; height: 22px; border-radius: 50%; transform: translate(-50%, -50%); background: #fff3c4; box-shadow: 0 0 12px 4px #ffd75e; }
    .range .fog { position: absolute; top: 0; bottom: 0; background: #a9b4ae; }
    .clock { height: 8px; border-radius: 4px; background: var(--ion-color-light); overflow: hidden; margin-bottom: 12px; }
    .clock div { height: 100%; background: var(--ion-color-primary); }
    .moves { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .moves.one { grid-template-columns: 1fr; }
    .moves button, .great { font: inherit; color: var(--ion-color-primary-contrast); background: var(--ion-color-primary); border: 0; border-radius: 12px; min-height: 64px; padding: 8px 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; touch-action: manipulation; }
    .moves small, .great small { opacity: 0.85; font-size: 0.75rem; }
    .moves button:disabled { opacity: 0.45; }
    .great { width: 100%; margin-top: 8px; min-height: 52px; background: transparent; color: var(--ion-color-medium); border: 2px solid var(--ion-color-medium); }
    .great.ready { background: #f2b134; border-color: #f2b134; color: #2b1d05; }
    .great.ready:disabled { opacity: 0.5; }
    .leave { margin-top: 18px; --color: var(--ion-color-medium); }
    .ending { text-align: center; margin: 12px 0 16px; }
    .ending h2 { font-size: 1.4rem; }
    .ending.won h2 { color: var(--ion-color-success); }
    .relic { display: flex; flex-direction: column; align-items: center; gap: 2px; margin: 12px 0; padding: 14px; border-radius: 14px; border: 2px solid #f2b134; }
    .relic .glyph { font-size: 2.4rem; line-height: 1.2; }
    .relic strong { font-size: 1.15rem; }
    .relic small { color: var(--ion-color-medium); }
    canvas.feast { height: 160px; margin-top: 8px; }
    .error { color: var(--ion-color-danger); }
  `,
})
export class DuelModal {
  private readonly modals = inject(ModalController);
  private readonly store = inject(Store);

  readonly zone = input.required<number>();
  readonly power = input.required<number>();
  readonly look = input<Look>(BARE);
  /** The slots holding an equipped item, in slot order. */
  readonly slots = input<readonly Slot[]>([]);
  /** What the hero prepared on the road (§7.8), already counted in `boons`. */
  readonly prepared = input<readonly Preparation[]>([]);
  /** The village's and the relic's (§3.5–3.6) and the preparations, summed, and where they come from. */
  readonly boons = input<Boons>(NO_BOONS);
  readonly village = input<readonly Built[]>([]);
  readonly relic = input<number | null>(null);
  /** The moves known, and the one taken last time. */
  readonly ranks = input<MoveRanks>(ranksOf([]));
  readonly chosen = input<MoveId>('great');
  /** Every move is lent for this fight, so the choice is not remembered. */
  readonly lent = input(false);
  /** Set for a fight that saves nothing: why, in a line. */
  readonly practice = input<string | null>(null);

  protected readonly moves = ANSWERS;
  protected readonly blows = BLOWS;
  protected readonly named = NAMED;
  protected readonly perks = DUEL_PERKS;
  protected readonly glyphs = SLOT_GLYPHS;
  protected readonly prepGlyphs = PREP_GLYPHS;
  protected readonly prepText = prepText;
  protected readonly slotNames = SLOT_NAMES;
  protected readonly legend = LEGEND_TITLE;
  protected readonly full = FOCUS_FULL;
  protected readonly timed = !reducedMotion();

  protected readonly phase = signal<Phase>('intro');
  protected readonly duel = signal<Duel | null>(null);
  /** The share of the answering time left, 0–100. */
  protected readonly left = signal(100);
  /** The blow of a run being shown, or -1 between two. */
  protected readonly shownAt = signal(-1);
  /** The run's blows answered so far. */
  protected readonly answers = signal<readonly Answer[]>([]);
  /** Where the weak spot is, 0–1. */
  protected readonly spot = signal(0);
  /** Which half of the sign the snow has reached. */
  private readonly snowSide = signal<0 | 1>(0);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly tip = signal('');
  /** What a saved win brought: the relic, and the festival. */
  private readonly win = signal<BossWin | null>(null);
  protected readonly spoils = computed(() => {
    const w = this.win();
    return w && { relic: RELICS[w.relic.zone - 1], worn: w.relic.worn, festivalGold: w.festivalGold };
  });
  private lost: Record<Cost, number> = { ...NOTHING_LOST };
  /** The round that brought on the boss's second half, or another way of fighting. */
  private readonly turned = signal(false);
  /** This round's feint is still showing. */
  private readonly feinting = signal(false);
  /** The feint has just given way to the real sign. */
  protected readonly turnedAt = signal(false);
  private timers: ReturnType<typeof setTimeout>[] = [];

  protected readonly bossName = computed(() => ZONES[this.zone() - 1].boss);
  protected readonly bossPower = computed(() => ZONES[this.zone() - 1].bossPower);
  protected readonly zoneName = computed(() => ZONES[this.zone() - 1].name);
  protected readonly nextZone = computed(() => ZONES[this.zone()] ?? null);
  protected readonly known = computed(() => BOSS_FIGHTS[this.zone() - 1].known);
  protected readonly rules = computed(() => rulesFor(this.zone()));
  protected readonly spotIs = computed(() => spotName(this.zone()));
  protected readonly hearts = computed(() => duelHearts(this.zone(), this.kit()));

  protected readonly picked = linkedSignal(() => takenMove(this.ranks(), this.chosen()).id);
  protected readonly taken = computed(() => moveAt(this.ranks(), this.picked()));
  private readonly kit = computed<DuelKit>(() => ({ power: this.power(), slots: this.slots(), boons: this.boons(), move: takenMove(this.ranks(), this.picked()) }));
  /** The buildings and the relic that do something in a duel. */
  protected readonly helps = computed(() => {
    const relic = RELICS[(this.relic() ?? 0) - 1];
    const built = this.village().flatMap((b) => {
      const of = BUILDINGS.find((x) => x.id === b.buildingId);
      return of && b.buildingId === 'chapel' ? [{ name: of.name, does: of.levels[b.level - 1].does }] : [];
    });
    const duels = relic && ['hearts', 'answerMs', 'strike', 'focus', 'wards'].some((k) => k in relic.boon);
    return duels ? [...built, { name: relic.name, does: relic.does }] : built;
  });
  /** The watchtower knows the next unbeaten boss's signs only. */
  protected readonly signs = computed(() => (this.practice() || !BOSS_FIGHTS[this.zone() - 1].styles.includes('signs') ? [] : signRows(this.zone(), this.boons().sight)));
  protected readonly raging = computed(() => {
    const d = this.duel();
    return d !== null && isRaging(d);
  });

  /** How the last round went. */
  protected readonly said = computed(() => {
    const d = this.duel();
    if (!d?.last) return '';
    const turned = this.turned() ? (BOSS_FIGHTS[d.zone - 1].styles.includes('signs') ? ' It is hurt, and its signs change.' : ' It is hurt, and quicker now.') : '';
    return roundText(d.last, d.move.id) + (d.style === d.last.style ? turned : STYLE_TURNS[d.style]);
  });

  /** This round's sign, part of it under snow in some fights. */
  protected readonly sign = computed(() => {
    const d = this.duel();
    if (!d) return [];
    const tells = BOSS_TELLS[d.zone - 1][isRaging(d) ? 'rage' : 'calm'];
    const shown = tells[d.feint && this.feinting() ? d.feint : d.intent];
    const parts = isFogged(d) ? snowed(shown, this.snowSide()) : [{ text: shown, hidden: false }];
    const first = d.follow ? 'And again!' : d.feint && !this.feinting() ? 'A feint!' : '';
    return first ? [{ text: first, hidden: false }, ...parts] : parts;
  });
  protected readonly blowShown = computed(() => this.duel()?.run[this.shownAt()] ?? null);
  /** The buttons are for shooting: while a round plays out, still those of that round. */
  protected readonly shooting = computed(() => {
    const d = this.duel();
    return (this.phase() === 'blows' ? d?.last?.style : d?.style) === 'far';
  });
  protected readonly clean = computed(() => {
    const d = this.duel();
    return d ? cleanWithin(d) : 0;
  });
  protected readonly fog = computed(() => {
    const d = this.duel();
    return d ? fogAround(d) : 0;
  });
  /** Ready, and before a run's first answer. */
  protected readonly canSpecial = computed(() => {
    const d = this.duel();
    return d !== null && d.focus >= FOCUS_FULL && (this.phase() === 'show' || (this.phase() === 'tell' && !this.answers().length));
  });

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly feast = viewChild<ElementRef<HTMLCanvasElement>>('feast');
  private frame = 0;
  private prev = 0;
  /** Milliseconds of animation since the last round was played. */
  private since: number | null = null;
  /** Milliseconds a run has been showing. */
  private showing = 0;
  private remaining = 0;
  private allowed = 1;

  constructor() {
    effect(() => {
      this.canvas();
      this.zone();
      this.look();
      this.duel();
      if (!this.timed) this.draw(0);
    });
    const observer = new ResizeObserver(() => {
      this.draw(this.prev);
      this.drawFeast();
    });
    effect(() => observer.observe(this.canvas().nativeElement));
    effect(() => {
      const feast = this.feast();
      if (feast) observer.observe(feast.nativeElement);
    });
    if (this.timed) this.frame = requestAnimationFrame(this.step);
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      cancelAnimationFrame(this.frame);
      this.clear();
    });
  }

  protected pick(id: MoveId): void {
    this.picked.set(id);
    // Not being remembered costs nothing but another tap, so a failure needs no message.
    if (!this.lent()) void this.store.ready().then((game) => game.chooseMove(id)).catch((error) => console.error('The move was not remembered', error));
  }

  protected begin(): void {
    this.since = null;
    this.lost = { ...NOTHING_LOST };
    this.turned.set(false);
    this.duel.set(startDuel(this.zone(), this.kit(), Math.random));
    this.read();
  }

  /** An answer to a sign, or to the next blow of a run; null when the time ran out. */
  protected answer(move: Answer | null): void {
    const d = this.duel();
    if (!d || this.phase() !== 'tell') return;
    if (d.style === 'signs') return this.played(d, playRound(d, move, Math.random));
    if (d.style !== 'run') return;
    const given = [...this.answers(), move];
    if (move !== null && move === RIGHT_ANSWER[d.run[given.length - 1]] && given.length < d.run.length) {
      this.answers.update((a) => [...a, move]);
      this.allow(d);
      return;
    }
    this.played(d, playRun(d, given, Math.random));
  }

  protected loose(late = false): void {
    const d = this.duel();
    if (d && this.phase() === 'tell') this.played(d, playShot(d, late ? null : this.spot(), Math.random));
  }

  protected special(): void {
    const d = this.duel();
    if (d && this.canSpecial()) this.played(d, playRound(d, 'special', Math.random));
  }

  /** The run has been shown: now it is answered. */
  protected startAnswer(): void {
    const d = this.duel();
    if (!d || this.phase() !== 'show') return;
    this.shownAt.set(-1);
    this.allow(d);
    this.phase.set('tell');
  }

  /** Whether the run's blow `i` can be read: answered already, seen through, or being learned without a clock. */
  protected inView(i: number): boolean {
    return i < this.answers().length || !!this.duel()?.sight || (this.phase() === 'show' && !this.timed);
  }

  /** Saves a real win (§7.6); the screen says so if it fails, and offers it again. */
  protected async save(): Promise<void> {
    if (this.practice() || this.win()) return;
    this.saving.set(true);
    try {
      this.win.set(await (await this.store.ready()).defeatBoss(this.zone()));
      this.saveError.set(null);
    } catch (error) {
      this.saveError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected close(): void {
    void this.modals.dismiss(undefined, this.win() ? 'won' : 'close');
  }

  private played(d: Duel, next: Duel): void {
    if (next === d) return;
    this.clear();
    if (next.last?.hurt) this.lost[costOf(next.last)] += next.last.hurt;
    this.turned.set(!next.over && (next.style !== d.style || (!isRaging(d) && isRaging(next))));
    this.duel.set(next);
    this.answers.set([]);
    this.shownAt.set(-1);
    this.since = 0;
    this.phase.set('blows');
    if (next.over === 'won') void this.save();
    if (next.over === 'lost') this.tip.set(coaching(this.lost));
    // Without motion there are no blows to watch: give the line time to be read.
    if (!this.timed) this.later(() => this.settle(), LAST_ROUND_MS);
  }

  private read(): void {
    const d = this.duel();
    if (!d) return;
    this.clear();
    this.answers.set([]);
    this.shownAt.set(-1);
    this.allow(d);
    this.feinting.set(d.feint !== null);
    this.turnedAt.set(false);
    this.snowSide.set(0);
    this.spot.set(spotAt(d, 0));
    if (!this.timed) this.stepped(d);
    this.showing = 0;
    this.phase.set(d.style === 'run' && !d.sight ? 'show' : 'tell');
  }

  /** Without a clock: a feint gives way and the snow drifts after a moment all the same, and the weak spot steps. */
  private stepped(d: Duel): void {
    if (d.feint) this.later(() => this.unfeint(), 1500);
    if (isFogged(d)) this.later(() => this.snowSide.set(1), 2500);
    if (d.style !== 'far') return;
    let i = 0;
    const go = () => {
      this.spot.set(d.spot.mark + STEPS[i++ % STEPS.length]);
      this.later(go, STEP_MS);
    };
    go();
  }

  private allow(d: Duel): void {
    this.allowed = this.remaining = answerMs(d);
    this.left.set(100);
  }

  private unfeint(): void {
    this.feinting.set(false);
    this.turnedAt.set(true);
  }

  private settle(): void {
    if (this.duel()?.over) this.phase.set('end');
    else this.read();
  }

  private later(f: () => void, ms: number): void {
    this.timers.push(setTimeout(f, ms));
  }

  private clear(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  /** One clock for the picture and the answer: it stands still while the app is in the background. */
  private readonly step = (now: number) => {
    const dt = this.prev ? Math.min(100, now - this.prev) : 0;
    this.prev = now;
    if (this.since !== null) this.since += dt;
    const d = this.duel();
    if (this.phase() === 'show' && d) {
      this.showing += dt;
      const at = (this.showing - RUN_LEAD_MS) / showMs(d);
      if (at >= d.run.length) this.startAnswer();
      // Dark for the last of each, so that two alike are seen as two.
      else this.shownAt.set(at >= 0 && at % 1 < 0.75 ? Math.floor(at) : -1);
    } else if (this.phase() === 'tell' && d) {
      this.remaining -= dt;
      const gone = this.allowed - this.remaining;
      this.left.set(Math.max(0, Math.round((100 * this.remaining) / this.allowed)));
      if (d.style === 'far') this.spot.set(spotAt(d, gone));
      if (this.feinting() && gone >= FEINT_SHARE * this.allowed) this.unfeint();
      if (gone >= SNOW_SHARE * this.allowed) this.snowSide.set(1);
      if (this.remaining <= 0) {
        if (d.style === 'far') this.loose(true);
        else this.answer(null);
      }
    } else if (this.phase() === 'blows') {
      // A boss newly hurt is worth a moment longer to read.
      const hold = d?.over ? LAST_ROUND_MS : ROUND_MS + (this.turned() ? 1000 : 400);
      if ((this.since ?? hold) >= hold) this.settle();
    }
    this.draw(now);
    this.frame = requestAnimationFrame(this.step);
  };

  private drawFeast(): void {
    const feast = this.feast();
    const levels = new Map(this.village().map((b) => [b.buildingId, b.level]));
    if (feast) paint(feast.nativeElement, (ctx, w, h) => drawVillage(ctx, w, h, levels, this.look(), true));
  }

  private draw(now: number): void {
    const still = startDuel(this.zone(), this.kit(), () => 0);
    const d = this.duel() ?? still;
    paint(this.canvas().nativeElement, (ctx, w, h) => drawFight(ctx, w, h, duelFrame(d, this.look(), now, this.timed ? this.since : null)));
  }
}
