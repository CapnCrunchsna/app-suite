/**
 * The boss duel (spec §7.6), full screen: who is fighting and with what, then round after
 * round of reading the boss's tell and answering before the time runs out, then how it ended.
 * A win is saved the moment the last blow lands; a rematch (a boss already beaten) and a
 * playtest practice save nothing. With reduced motion nothing moves and there is no clock.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import { BOSS_TELLS, BUILDINGS, LEGEND_TITLE, RELICS, SLOT_NAMES, ZONES, type BossIntent, type Slot } from '@metrum/fit-for-the-realm-content';
import type { BossWin, Built } from '@metrum/fit-for-the-realm-data';
import { answerMs, duelHearts, FEINT_SHARE, FOCUS_FULL, isRaging, NO_BOONS, playRound, startDuel, type Boons, type Duel, type DuelKit, type Move, type Preparation } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { paint, reducedMotion } from '../hero/paint';
import { BARE, drawFight, type Look } from '../hero/scene';
import { PREP_GLYPHS, prepText } from '../road/road-text';
import { SLOT_GLYPHS } from '../shared/gear-text';
import { duelFrame, LAST_ROUND_MS, ROUND_MS } from './duel-frame';
import { signRows } from '../village/scout';
import { drawVillage } from '../village/village-art';
import { coaching, DUEL_PERKS, roundText } from './duel-text';

/** `intro` before the first round, `tell` while the player reads, `blows` while a round plays out. */
type Phase = 'intro' | 'tell' | 'blows' | 'end';

const MOVES: readonly { move: Move; text: string; why: string }[] = [
  { move: 'strike', text: 'Strike', why: 'at an opening' },
  { move: 'guard', text: 'Guard', why: 'a quick one' },
  { move: 'dodge', text: 'Dodge', why: 'a heavy blow' },
];

@Component({
  selector: 'ffr-duel-modal',
  imports: [IonContent, IonButton],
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
        <ul class="how">
          <li>It shows a sign of what is coming. Read it, and answer in time.</li>
          @for (m of moves; track m.move) {
            <li><strong>{{ m.text }}</strong> {{ m.why }}.</li>
          }
          <li>Three right answers charge your <strong>great blow</strong>, which always lands.</li>
          <li>A heavy blow that lands costs two hearts.</li>
          <li>At half its health it changes its signs, and sometimes <strong>feints</strong>: watch for the sign to change.</li>
        </ul>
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
        <ion-button expand="block" (click)="begin()">Fight</ion-button>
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
            <ion-button expand="block" fill="clear" (click)="close()">Back to the road</ion-button>
          }
        } @else {
          <p class="tell" [class.said]="phase() === 'blows'" [class.turned]="turnedAt()" role="status">{{ line() }}</p>
          @if (timed) {
            <div class="clock" aria-hidden="true"><div [style.width.%]="phase() === 'tell' ? left() : 0"></div></div>
          }
          <div class="moves">
            @for (m of moves; track m.move) {
              <button type="button" [disabled]="phase() !== 'tell'" (click)="answer(m.move)">
                <strong>{{ m.text }}</strong><small>{{ m.why }}</small>
              </button>
            }
          </div>
          <button type="button" class="great" [class.ready]="d.focus >= full" [disabled]="phase() !== 'tell' || d.focus < full" (click)="answer('great')">
            <strong>Great blow</strong>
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
    .quiet { color: var(--ion-color-medium); text-align: center; margin: 4px 0; font-size: 0.9rem; }
    .how { margin: 12px 0; padding-left: 1.2em; }
    .how li { margin-bottom: 4px; }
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
    .clock { height: 8px; border-radius: 4px; background: var(--ion-color-light); overflow: hidden; margin-bottom: 12px; }
    .clock div { height: 100%; background: var(--ion-color-primary); }
    .moves { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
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
  /** Set for a fight that saves nothing: why, in a line. */
  readonly practice = input<string | null>(null);

  protected readonly moves = MOVES;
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
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly tip = signal('');
  /** What a saved win brought: the relic, and the festival. */
  private readonly win = signal<BossWin | null>(null);
  protected readonly spoils = computed(() => {
    const w = this.win();
    return w && { relic: RELICS[w.relic.zone - 1], worn: w.relic.worn, festivalGold: w.festivalGold };
  });
  private lost: Record<BossIntent, number> = { heavy: 0, quick: 0, open: 0 };
  /** The round that brought on the boss's second set of signs. */
  private readonly turned = signal(false);
  /** This round's feint is still showing. */
  private readonly feinting = signal(false);
  /** The feint has just given way to the real sign. */
  protected readonly turnedAt = signal(false);
  private feintTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly bossName = computed(() => ZONES[this.zone() - 1].boss);
  protected readonly bossPower = computed(() => ZONES[this.zone() - 1].bossPower);
  protected readonly zoneName = computed(() => ZONES[this.zone() - 1].name);
  protected readonly nextZone = computed(() => ZONES[this.zone()] ?? null);
  protected readonly hearts = computed(() => duelHearts(this.zone(), this.kit()));
  private readonly kit = computed<DuelKit>(() => ({ power: this.power(), slots: this.slots(), boons: this.boons() }));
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
  protected readonly signs = computed(() => (this.practice() ? [] : signRows(this.zone(), this.boons().sight)));
  protected readonly raging = computed(() => {
    const d = this.duel();
    return d !== null && isRaging(d);
  });
  protected readonly line = computed(() => {
    const d = this.duel();
    if (!d) return '';
    if (this.phase() === 'blows' && d.last) return `${roundText(d.last)}${this.turned() ? ' It is hurt, and its signs change.' : ''}`;
    const tells = BOSS_TELLS[d.zone - 1][isRaging(d) ? 'rage' : 'calm'];
    if (d.feint && this.feinting()) return tells[d.feint];
    return d.feint ? `A feint! ${tells[d.intent]}` : tells[d.intent];
  });

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly feast = viewChild<ElementRef<HTMLCanvasElement>>('feast');
  private frame = 0;
  private prev = 0;
  /** Milliseconds of animation since the last round was played. */
  private since: number | null = null;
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
      clearTimeout(this.feintTimer);
    });
  }

  protected begin(): void {
    this.since = null;
    this.lost = { heavy: 0, quick: 0, open: 0 };
    this.turned.set(false);
    this.duel.set(startDuel(this.zone(), this.kit(), Math.random));
    this.read();
  }

  protected answer(move: Move | null): void {
    const d = this.duel();
    if (!d || this.phase() !== 'tell') return;
    const next = playRound(d, move, Math.random);
    if (next === d) return;
    if (next.last?.hurt) this.lost[next.last.intent] += next.last.hurt;
    this.turned.set(!isRaging(d) && isRaging(next) && !next.over);
    this.duel.set(next);
    this.since = 0;
    this.phase.set('blows');
    if (next.over === 'won') void this.save();
    if (next.over === 'lost') this.tip.set(coaching(this.lost));
    // Without motion there are no blows to watch: give the line time to be read.
    if (!this.timed) setTimeout(() => this.settle(), LAST_ROUND_MS);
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

  private read(): void {
    const d = this.duel();
    if (!d) return;
    this.allowed = this.remaining = answerMs(d);
    this.left.set(100);
    this.feinting.set(d.feint !== null);
    this.turnedAt.set(false);
    clearTimeout(this.feintTimer);
    // Without a clock, the feint gives way after a moment all the same.
    if (d.feint && !this.timed) this.feintTimer = setTimeout(() => this.unfeint(), 1500);
    this.phase.set('tell');
  }

  private unfeint(): void {
    this.feinting.set(false);
    this.turnedAt.set(true);
  }

  private settle(): void {
    if (this.duel()?.over) this.phase.set('end');
    else this.read();
  }

  /** One clock for the picture and the answer: it stands still while the app is in the background. */
  private readonly step = (now: number) => {
    const dt = this.prev ? Math.min(100, now - this.prev) : 0;
    this.prev = now;
    if (this.since !== null) this.since += dt;
    if (this.phase() === 'tell') {
      this.remaining -= dt;
      this.left.set(Math.max(0, Math.round((100 * this.remaining) / this.allowed)));
      if (this.feinting() && this.allowed - this.remaining >= FEINT_SHARE * this.allowed) this.unfeint();
      if (this.remaining <= 0) this.answer(null);
    } else if (this.phase() === 'blows') {
      const d = this.duel();
      // A changed set of signs is worth a moment longer to read.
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
