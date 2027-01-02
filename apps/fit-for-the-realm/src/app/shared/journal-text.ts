/**
 * One line of copy per journal entry (§4 `journal.kind`), shared by the reward screen's
 * "While you were away" and the Hero tab's journal. Neutral wording throughout (§14.6):
 * a retreat regroups, a boss that holds is a camp, never a defeat.
 */

import { LEGEND_TITLE, SLOT_NAMES, TRACKS, ZONES, type TrackId } from '@metrum/fit-for-the-realm-content';
import type { JournalEntry } from '@metrum/fit-for-the-realm-data';
import type { Finish, Preparation, QuestReward } from '@metrum/fit-for-the-realm-domain';
import { prepShort, rewardText } from '../road/road-text';
import { FINISH_NAMES } from './gear-text';

/** The chests of round 12 offered a pick; only their entries have one. */
const PICKED: Readonly<Record<string, string>> = { rations: ', and rations for two days', charm: ', and a charm for the next boss' };

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

const zoneAt = (k: unknown) => ZONES[Number(k) - 1];

export function journalText(entry: JournalEntry): string {
  const p = entry.payload;
  switch (entry.kind) {
    case 'zone_entered':
      return `Entered ${zoneAt(p['zone'])?.name ?? 'a new land'}.`;
    case 'boss_cleared': {
      const zone = zoneAt(p['zone']);
      if (!zone) return 'A boss fell.';
      const fell = zone.k === ZONES.length ? `${zone.boss} fell. Your hero is a ${LEGEND_TITLE}.` : `${zone.boss} fell. ${zone.name} is cleared.`;
      const relic = p['relic'] ? ` It left the ${String(p['relic'])}.` : '';
      const festival = Number(p['festivalGold']) > 0 ? ` The village held a festival: +${String(p['festivalGold'])} gold.` : '';
      return fell + relic + festival;
    }
    case 'boss_blocked': {
      const zone = zoneAt(p['zone']);
      if (!zone) return 'Made camp before a boss.';
      return Number(p['power']) >= zone.bossPower
        ? `Reached ${zone.boss}. It bars the road, and waits for you.`
        : `Reached ${zone.boss} (power ${zone.bossPower}) and made camp at power ${String(p['power'])}.`;
    }
    case 'retreat':
      return `Fell back to ${zoneAt(p['to'])?.name ?? 'safer ground'} to regroup.`;
    case 'gold':
      return `Gathered ${String(p['amount'])} gold on the road.`;
    case 'item': {
      const found = p['source'] === 'promotion' ? 'Earned with a level up:' : p['source'] === 'chest' ? 'From a week chest:' : p['source'] === 'quest' ? 'Given for a quest:' : 'Found';
      return `${found} ${String(p['name'])} (power ${String(p['power'])})${p['equipped'] ? ', equipped' : ''}.`;
    }
    case 'unlock': {
      const track = TRACKS[p['trackId'] as TrackId];
      return track ? `${track.name} unlocked: your hero gains ${track.stat} and a ${SLOT_NAMES[track.slot].toLowerCase()} slot.` : 'A new track unlocked.';
    }
    case 'chest':
      return `Opened a week chest: +${String(p['tokens'])} effort tokens, +${String(p['gold'])} gold${PICKED[String(p['pick'])] ?? ''}.`;
    case 'road_stop':
      if (p['stop'] === 'landmark') return `Stopped at ${String(p['title'])}${p['kind'] ? `, and prepared for the next boss: ${prepShort(p as unknown as Preparation)}` : ''}.${p['lesson'] ? ' Learned something, too.' : ''}`;
      // A quest finished, or a meeting from before there were quests.
      return `${String(p['title'])}: ${lower(String(p['choice']))}${p['stop'] === 'quest' ? `. Paid ${rewardText(p as unknown as QuestReward)}` : ''}.`;
    case 'forge':
      return p['finish'] === 'masterwork'
        ? `Forged a Masterwork: ${String(p['name'])} is now power ${String(p['power'])}.`
        : `A ${FINISH_NAMES[p['finish'] as Finish]?.toLowerCase() ?? 'plain'} day at the forge on ${String(p['name'])}: +${String(p['tokens'])} effort ${Number(p['tokens']) === 1 ? 'token' : 'tokens'}.`;
    default:
      return typeof p['message'] === 'string' ? p['message'] : entry.kind;
  }
}

/** "Mar 4" in the device's locale. */
export function journalDay(at: string): string {
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** "Mar 4, 14:00" in the device's locale, for the journal's dates. */
export function journalWhen(at: string): string {
  return new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
