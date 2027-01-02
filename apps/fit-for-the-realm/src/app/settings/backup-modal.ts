/**
 * Back up or restore (spec §11): the whole game as one JSON file to keep, or as text to copy where a browser
 * won't hand over a file, and the way back from either. Restoring replaces the game, so it asks first.
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AlertController } from '@ionic/angular/alert-controller';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { Store } from '../data/store';
import { today } from '../platform/playtest';
import { shareTextFile } from '../platform/share-file';

@Component({
  selector: 'ffr-backup-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Back up or restore</ion-title>
        <ion-buttons slot="end"><ion-button (click)="close()">Close</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <h2>Back up</h2>
      <p>Your hero lives only on this phone. A backup is everything they have done, in one file.</p>
      <ion-button expand="block" [disabled]="busy()" (click)="saveFile()">Save a file</ion-button>
      <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="copy()">Copy it as text</ion-button>

      <h2>Restore</h2>
      <p>Puts a backup in place of the hero you have now.</p>
      <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="file.click()">Choose a file</ion-button>
      <input #file type="file" accept=".json,application/json" hidden (change)="readFile(file)" />
      <textarea #text rows="3" aria-label="A backup copied as text" placeholder="Or paste a backup here"></textarea>
      <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="restore(text.value)">Restore what I pasted</ion-button>

      @if (said(); as s) {
        <p class="said" [class.bad]="s.bad" role="status">{{ s.text }}</p>
      }
    </ion-content>
  `,
  styles: `
    h2 { margin: 20px 0 4px; font-size: 1.15rem; }
    p { margin: 0 0 8px; }
    textarea { box-sizing: border-box; width: 100%; margin: 12px 0 4px; padding: 8px; border-radius: 8px; border: 1px solid var(--ion-color-medium); background: transparent; color: var(--ion-text-color); font: inherit; }
    .said { margin-top: 16px; font-weight: 600; color: var(--ion-color-success); }
    .said.bad { color: var(--ion-color-danger); }
  `,
})
export class BackupModal {
  private readonly store = inject(Store);
  private readonly modals = inject(ModalController);
  private readonly alerts = inject(AlertController);

  protected readonly busy = signal(false);
  protected readonly said = signal<{ readonly text: string; readonly bad?: true } | null>(null);

  protected close(): void {
    void this.modals.dismiss();
  }

  protected saveFile(): Promise<void> {
    return this.act(async () => {
      try {
        await shareTextFile(`fit-for-the-realm-${today()}.json`, await this.dump(), 'application/json');
        return 'Handed over. If nothing was saved, copy it as text instead.';
      } catch (error) {
        // Closing the share sheet without sending rejects; that is not a failure.
        if (error instanceof Error && /cancel|abort/i.test(error.message + error.name)) return null;
        throw error;
      }
    });
  }

  protected copy(): Promise<void> {
    return this.act(async () => {
      await navigator.clipboard.writeText(await this.dump());
      return 'Copied. Paste it into a note or an email to yourself.';
    });
  }

  protected async readFile(input: HTMLInputElement): Promise<void> {
    const text = await input.files?.[0]?.text();
    // So that the same file can be chosen again.
    input.value = '';
    if (text !== undefined) await this.restore(text);
  }

  protected async restore(text: string): Promise<void> {
    let dump: unknown;
    try {
      dump = JSON.parse(text);
    } catch {
      this.said.set({ text: 'That is not a Fit for the Realm backup.', bad: true });
      return;
    }
    const alert = await this.alerts.create({
      header: 'Restore this backup?',
      message: 'The hero you have now, and everything they have done, is replaced. This can’t be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Restore', role: 'destructive' },
      ],
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'destructive') return;
    await this.act(async () => {
      await (await this.store.ready()).restore(dump);
      await this.modals.dismiss(undefined, 'restored');
      return null;
    });
  }

  private async dump(): Promise<string> {
    return JSON.stringify(await (await this.store.ready()).exportAll());
  }

  private async act(f: () => Promise<string | null>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const text = await f();
      this.said.set(text === null ? null : { text });
    } catch (error) {
      this.said.set({ text: error instanceof Error ? error.message : String(error), bad: true });
    } finally {
      this.busy.set(false);
    }
  }
}
