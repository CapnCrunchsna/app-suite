/**
 * The reward screen (spec §11), shown after logging: conditioning gained with the bar
 * animating, what it did for the hero's power (§7.1), tokens gained, the promotion celebration or a neutral recalibration, each item
 * drop as a face-down card the player taps to reveal (§8.2), then the boss barring the road, if
 * the hero has just reached it or can now face it (§7.6), the quests the session counted toward and any stop it opened (§7.8), and "While you were away": the hero
 * walking the road since last time, the unseen journal entries, newest last, plus gold. The caller marks the entries seen when
 * it closes.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, signal, type AfterViewInit } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import { SLOT_NAMES, TRACKS, ZONES } from '@metrum/fit-for-the-realm-content';
import type { Drop, JournalEntry, LogResult, RoadPoint } from '@metrum/fit-for-the-realm-data';
import { CONDITIONING_MAX, floorOf, rungLabelAt, type Tier } from '@metrum/fit-for-the-realm-domain';
import { MovesList } from '../fight/moves-list';
import { HeroCanvas } from '../hero/hero-canvas';
import { BARE, type Look } from '../hero/scene';
import { questText, rewardText, stopText } from '../road/road-text';
import { powerText, RARITY_NAMES, SLOT_GLYPHS } from '../shared/gear-text';
import { journalText } from '../shared/journal-text';
import { powerNote } from './power-text';

const TIER_NAMES: Record<Tier, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

@Component({
  selector: 'ffr-reward-modal',
  imports: [IonContent, IonButton, HeroCanvas, MovesList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content class="ion-padding">
      <section class="headline" [class.promoted]="headline().promoted">
        <p class="when">{{ yesterday() ? 'Logged for yesterday' : 'Logged' }}</p>
        <h1>{{ headline().title }}</h1>
        <p>{{ headline().message }}</p>
        @if (outlookText(); as o) {
          <p class="outlook">{{ o }}</p>
        }
      </section>

      @if (result().drops.length) {
        <section class="drops">
          @for (d of result().drops; track d.item.id) {
            <button
              type="button"
              class="drop"
              [class.open]="isOpen(d.item.id)"
              [attr.data-rarity]="d.item.rarity"
              [attr.aria-label]="isOpen(d.item.id) ? d.item.name : 'Reveal the drop'"
              (click)="reveal(d.item.id)"
            >
              <span class="inner">
                <span class="face back" aria-hidden="true">
                  <span class="seal">✦</span>
                  <strong>{{ d.item.source === 'promotion' ? 'A level-up reward' : d.item.source === 'quest' ? 'For your quest' : 'Your Hard ' + trackName().toLowerCase() + ' dropped something' }}</strong>
                  <small>Tap to reveal</small>
                </span>
                <span class="face front">
                  <span class="glyph" aria-hidden="true">{{ glyphs[d.item.slot] }}</span>
                  <span class="rarity">{{ rarities[d.item.rarity] }} {{ slotNames[d.item.slot].toLowerCase() }}</span>
                  <strong class="name">{{ d.item.name }}</strong>
                  <span class="power">Power {{ d.item.power }}</span>
                  <span class="verdict">{{ verdict(d) }}</span>
                </span>
              </span>
            </button>
          }
        </section>
      }

      <section class="gains">
        <p class="power-up" aria-live="polite">Hero power {{ result().power.before }} → <strong>{{ power() }}</strong></p>
        <p class="use power-why">{{ powerWhy() }}</p>
        <div class="row">
          <span>Conditioning</span>
          <strong>{{ gained() ? '+' + gained() : 'Full' }}</strong>
        </div>
        <div class="bar" role="progressbar" aria-label="Conditioning" [attr.aria-valuenow]="result().rewards.conditioningAfter" aria-valuemin="0" [attr.aria-valuemax]="max">
          <div class="fill" [style.width.%]="barPct()"></div>
        </div>
        <p class="use">How much of its power your hero can use. Tasks fill it, days off drain it.</p>
        <div class="row">
          <span>Effort tokens</span>
          <strong>+{{ result().rewards.tokens }}</strong>
        </div>
        <p class="use">Spend them on your gear: Hero tab, Equipment.</p>
        @if (result().rewards.gold; as g) {
          <div class="row">
            <span>Gold</span>
            <strong>+{{ g }}</strong>
          </div>
        }
      </section>

      @for (q of quests(); track q.id) {
        <section class="quest" [class.done]="q.paid">
          @if (q.paid) {
            <p class="when">Quest done</p>
            <h2><span aria-hidden="true">{{ q.glyph }}</span> {{ q.choice.text }}</h2>
            <p>{{ q.choice.then }}</p>
            <p><strong>You get {{ q.paid }}.</strong></p>
            @if (q.lesson) {
              <ffr-moves-list [teaching]="true" />
            }
          } @else {
            <p><span aria-hidden="true">{{ q.glyph }}</span> {{ q.choice.text }}: <strong>{{ q.progress }} of {{ q.choice.goal.count }}</strong></p>
          }
        </section>
      }

      @if (forgeLit()) {
        <section class="lit">
          <h2>The forge is lit</h2>
          <p>That is your goal for the week. The smith has the fire going: work a piece of your gear from the Today tab.</p>
        </section>
      }

      @if (boss(); as b) {
        <section class="gate">
          <h2>{{ b.boss }} bars the road</h2>
          <ffr-hero-canvas framing="portrait" [height]="200" [zone]="b.k" [look]="look()" />
          @if (bossReady()) {
            <p>Your power is {{ result().power.after }}, and {{ b.bossPower }} is enough. It is waiting for you.</p>
            <ion-button expand="block" color="danger" (click)="fight()">Fight now</ion-button>
          } @else {
            <p>It takes power {{ b.bossPower }} to face it. You have {{ result().power.after }}, so your hero camps at the gate and trains.</p>
          }
        </section>
      }

      @if (stop(); as s) {
        <section class="stop">
          <p class="when">{{ s.kicker }}</p>
          <h2><span aria-hidden="true">{{ s.glyph }}</span> {{ s.title }}</h2>
          <p>{{ s.story }}</p>
          <ion-button expand="block" fill="outline" (click)="visit()">{{ s.action }}</ion-button>
          <p class="use">Or later: it waits for you on the Today tab.</p>
        </section>
      }

      <section class="away">
        <h2>While you were away</h2>
        @if (roadTo(); as to) {
          <ffr-hero-canvas class="walk" [height]="130" [zone]="to.zone" [position]="to.position" [from]="walkFrom()" [bossBeaten]="to.zone <= bossesCleared()" [camped]="camped()" [look]="look()" />
        }
        @if (roadText(); as r) {
          <p class="road">{{ r }}</p>
        }
        <ul>
          @for (line of lines(); track $index) {
            <li>{{ line }}</li>
          } @empty {
            @if (!roadText()) {
              <li class="quiet">Your hero is on the road.</li>
            }
          }
          @if (goldEarned() > 0) {
            <li class="gold">+{{ goldEarned() }} gold on the road · {{ purse() }} in the purse</li>
          }
        </ul>
      </section>

      <ion-button expand="block" (click)="close()">Onward</ion-button>
    </ion-content>
  `,
  styles: `
    .headline { text-align: center; margin: 24px 0 16px; }
    .headline h1 { margin: 4px 0 8px; font-size: 1.5rem; }
    .headline p { margin: 0; }
    .headline.promoted h1 { color: var(--ion-color-primary); }
    .headline .outlook { margin-top: 10px; color: var(--ion-color-primary); font-weight: 600; }
    .away .road { margin: 0 0 8px; font-weight: 600; }
    .when { text-transform: uppercase; font-size: 0.8rem; letter-spacing: 0.06em; color: var(--ion-color-medium); }
    .gains { margin: 16px 0; }
    .row { display: flex; justify-content: space-between; margin: 8px 0 4px; }
    .bar { height: 12px; border-radius: 6px; background: var(--ion-color-light); overflow: hidden; }
    .fill { height: 100%; background: var(--ion-color-primary); transition: width 900ms ease-out; }
    .use { margin: 0; font-size: 0.85rem; color: var(--ion-color-medium); }
    .quest { margin: 12px 0; padding: 10px 14px; border-radius: 14px; border: 1px solid var(--ion-color-medium); }
    .quest p { margin: 0; }
    .quest.done { border: 2px solid var(--ion-color-success); text-align: center; }
    .quest.done h2 { margin: 2px 0 6px; font-size: 1.2rem; }
    .quest.done p { margin: 0 0 6px; }
    .power-why { text-align: center; margin-bottom: 14px; }
    .lit { margin: 16px 0; padding: 12px 14px; border-radius: 14px; background: radial-gradient(circle at 50% 0%, #b4531a, #4a2412); color: #fff3df; text-align: center; }
    .lit h2 { margin: 0 0 4px; font-size: 1.15rem; }
    .lit p { margin: 0; }
    .gate { margin: 24px 0; text-align: center; }
    .gate h2 { font-size: 1.3rem; margin: 0 0 8px; }
    .gate p { margin: 10px 0; }
    .stop { margin: 24px 0; padding: 14px; border-radius: 14px; border: 2px solid #f2b134; text-align: center; }
    .stop h2 { margin: 2px 0 6px; font-size: 1.2rem; }
    .stop p { margin: 0 0 8px; }
    .away .walk { margin-bottom: 8px; }
    .away h2 { font-size: 1.1rem; margin: 24px 0 8px; }
    .away ul { list-style: none; padding: 0; margin: 0 0 24px; }
    .away li { padding: 6px 0; border-bottom: 1px solid var(--ion-color-light); }
    .away .quiet { color: var(--ion-color-medium); }
    .away .gold { font-weight: 600; border: 0; }

    /* The drop reveal: a face-down card that flips to the item, its rarity in the glow. */
    .drops { display: grid; gap: 12px; margin: 8px 0 20px; }
    .drop { --rarity: #8a8f98; all: unset; display: block; cursor: pointer; perspective: 900px; height: 172px; -webkit-tap-highlight-color: transparent; }
    .drop[data-rarity='rare'] { --rarity: #2f7de1; }
    .drop[data-rarity='epic'] { --rarity: #a04de0; }
    .drop:focus-visible .face { outline: 3px solid var(--ion-color-primary); outline-offset: 2px; }
    .inner { position: relative; display: block; height: 100%; transform-style: preserve-3d; transition: transform 650ms cubic-bezier(0.2, 0.8, 0.3, 1.2); }
    .drop.open .inner { transform: rotateY(180deg); }
    .face {
      position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      border-radius: 14px; padding: 12px; text-align: center; backface-visibility: hidden; -webkit-backface-visibility: hidden;
    }
    .back { background: radial-gradient(circle at 50% 35%, #f59e0b, #92400e); color: #fff8eb; animation: beckon 1.6s ease-in-out infinite; }
    .back .seal { font-size: 2.6rem; line-height: 1; }
    .back strong { font-size: 1.05rem; }
    .back small { opacity: 0.85; text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.72rem; }
    .front {
      transform: rotateY(180deg); background: var(--ion-background-color, #fff); border: 2px solid var(--rarity);
      box-shadow: 0 0 0 0 var(--rarity);
    }
    .drop.open .front { animation: glow 1.2s ease-out 0.45s both; }
    .front .glyph { font-size: 2.4rem; line-height: 1.1; }
    .front .rarity { color: var(--rarity); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.75rem; }
    .front .name { font-size: 1.25rem; color: var(--ion-text-color); }
    .front .power { font-weight: 700; color: var(--ion-text-color); }
    .front .verdict { color: var(--ion-color-medium); font-size: 0.85rem; }
    .power-up { text-align: center; margin: 0; font-size: 1.05rem; }
    .power-up strong { color: var(--ion-color-primary); font-size: 1.3rem; }
    @keyframes beckon { 0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.55); } 50% { box-shadow: 0 0 0 8px rgba(245, 158, 11, 0); } }
    @keyframes glow { 0% { box-shadow: 0 0 0 0 var(--rarity); } 40% { box-shadow: 0 0 22px 6px var(--rarity); } 100% { box-shadow: 0 0 10px 0 var(--rarity); } }
    @media (prefers-reduced-motion: reduce) {
      .inner { transition: none; }
      .back, .drop.open .front { animation: none; }
    }
  `,
})
export class RewardModal implements AfterViewInit {
  private readonly modals = inject(ModalController);

  readonly result = input.required<LogResult>();
  readonly yesterday = input(false);
  /** The unseen journal entries, oldest first. */
  readonly away = input<readonly JournalEntry[]>([]);
  /** The hero's gold after logging. */
  readonly purse = input(0);
  /** Hard days to the logged track's next level, after this session; null at the ceiling. */
  readonly outlook = input<number | null>(null);
  /** Where the hero was when the last reward screen closed, and where they are now. */
  readonly roadFrom = input<RoadPoint | null>(null);
  readonly roadTo = input<RoadPoint | null>(null);

  readonly look = input<Look>(BARE);
  readonly bossesCleared = input(0);
  readonly camped = input(false);
  /** Camped before a boss with the power to face it, after this session. */
  readonly bossReady = input(false);
  /** This session reached the week's goal, and the smithy's fire is lit (§8.5). */
  readonly forgeLit = input(false);

  protected readonly stop = computed(() => {
    const s = this.result().stop;
    return s && stopText(s);
  });

  /** What the day did for each quest carried (§7.8). */
  protected readonly quests = computed(() =>
    this.result().quests.map(({ quest, reward }) => ({ id: quest.id, progress: quest.progress, ...questText(quest), paid: reward && rewardText(reward), lesson: reward?.lesson ?? false })),
  );
  /** The hero's power now, without the drops until they are all face up. */
  protected readonly power = computed(() => (this.allOpen() ? this.result().power.after : this.result().power.withoutDrops));
  protected readonly powerWhy = computed(() => powerNote(this.result(), this.outlook()));

  /** The boss to show: one just reached, or one the hero can now face. */
  protected readonly boss = computed(() => {
    const to = this.roadTo();
    if (!to || !this.camped()) return null;
    const reached = this.away().some((e) => e.kind === 'boss_blocked' && Number(e.payload['zone']) === to.zone);
    return reached || this.bossReady() ? ZONES[to.zone - 1] : null;
  });
  /** Where the walk starts in the zone the hero is in now: its edge, if they came from an earlier one. */
  protected readonly walkFrom = computed(() => {
    const from = this.roadFrom();
    const to = this.roadTo();
    if (!from || !to || from.zone > to.zone) return null;
    return from.zone === to.zone ? from.position : 0;
  });

  protected readonly max = CONDITIONING_MAX;
  private readonly animated = signal(false);

  protected readonly gained = computed(() => this.result().rewards.conditioningAfter - this.result().rewards.conditioningBefore);
  protected readonly barPct = computed(() => {
    const r = this.result().rewards;
    return (100 * (this.animated() ? r.conditioningAfter : r.conditioningBefore)) / CONDITIONING_MAX;
  });
  protected readonly lines = computed(() => this.away().filter((e) => e.kind !== 'gold').map(journalText));
  protected readonly goldEarned = computed(() =>
    this.away()
      .filter((e) => e.kind === 'gold')
      .reduce((sum, e) => sum + Number(e.payload['amount'] ?? 0), 0),
  );
  protected readonly headline = computed(() => headline(this.result()));
  protected readonly outlookText = computed(() => {
    const n = this.outlook();
    if (n === null || this.headline().promoted) return null;
    const track = TRACKS[this.result().session.trackId].name.toLowerCase();
    return `About ${n} more Hard ${n === 1 ? 'day' : 'days'} to level up ${track}.`;
  });
  protected readonly roadText = computed(() => {
    const from = this.roadFrom();
    const to = this.roadTo();
    if (!to) return null;
    const place = (p: RoadPoint) => `floor ${floorOf(p.zone, p.position)}`;
    if (!from) return `Your hero is at ${place(to)}.`;
    const a = place(from);
    const b = place(to);
    return a === b ? `Your hero is still at ${b}.` : `Your hero went from ${a} to ${b}.`;
  });

  protected readonly glyphs = SLOT_GLYPHS;
  protected readonly rarities = RARITY_NAMES;
  protected readonly slotNames = SLOT_NAMES;
  protected readonly trackName = computed(() => TRACKS[this.result().session.trackId].name);
  private readonly opened = signal<ReadonlySet<string>>(new Set());
  protected readonly allOpen = computed(() => this.result().drops.every((d) => this.opened().has(d.item.id)));

  protected isOpen(id: string): boolean {
    return this.opened().has(id);
  }

  protected reveal(id: string): void {
    if (!this.opened().has(id)) this.opened.update((s) => new Set([...s, id]));
  }

  protected verdict(d: Drop): string {
    const prev = d.previous;
    if (d.item.equipped) return prev ? `Equipped, in place of ${prev.name} (${powerText(prev)})` : 'Equipped';
    if (!prev) return 'In your pack';
    const than = prev.power + prev.tempers > d.item.power ? 'is stronger' : 'is just as strong';
    return `In your pack: your ${prev.name} (${powerText(prev)}) ${than}`;
  }

  ngAfterViewInit(): void {
    // Let the bar paint at the old value first, so the width transition runs.
    setTimeout(() => this.animated.set(true), 150);
  }

  /** The caller opens the duel once this screen has closed. */
  protected fight(): void {
    void this.modals.dismiss(undefined, 'fight');
  }

  /** The caller opens the stop once this screen has closed. */
  protected visit(): void {
    void this.modals.dismiss(undefined, 'stop');
  }

  protected close(): void {
    void this.modals.dismiss(undefined, 'close');
  }
}

function headline(r: LogResult): { title: string; message: string; promoted: boolean } {
  const track = TRACKS[r.session.trackId].name;
  const done = `${TIER_NAMES[r.session.tier]}: ${rungLabelAt(r.session.trackId, r.session.rungIndex)}`;
  switch (r.change?.reason) {
    case 'promote':
    case 'fast_track':
      return { title: `${track} level up!`, message: `${done}. Your old Hard is now your Medium.`, promoted: true };
    case 'comeback_return':
      return { title: `${track} is back`, message: `${done}. You're back where you were before the break.`, promoted: true };
    case 'ease_off':
      return { title: done, message: `Recalibrated ${track.toLowerCase()} to fit where you are.`, promoted: false };
    default:
      return { title: done, message: 'Well done. Every day you show up counts.', promoted: false };
  }
}
