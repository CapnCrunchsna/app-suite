# Fit for the Realm — Design Revisit: Rewards That Count

The round 8 playtest (2026-12-19) asked to revisit the overall design. The game has to make
the player want to exercise, and the RPG is supposed to be what drives that: *I need to get further
on this quest, so I need to get stronger.* As built, it is a one-dimensional auto battler, with
nothing pulling the player back in, and its rewards outside exercise are walled off from progress,
so they feel worthless. This document says why, restates the rule that caused it, and proposes
changes for the player to choose from, plus ten mini-game concepts. Nothing here is built. The next
feedback ask picks, and the spec (`fit-for-the-realm-spec.md`) changes only once it has.

## 1. What the playtest said

| Question | Round 8 answer |
|---|---|
| The village | 2/5. "Charming, but too bare." Story cards: "read them, didn't care. It wasn't a real reward." |
| What the village needs | Upgrades and a festival, "but also a purpose. Right now it is a sink for gold, but it is meaningless." |
| The caravan | 3/5, too easy, "a bit simplistic" |
| The forge | 5/5, chosen as the second mini-game; "a bit too hard in the later hits" |
| Mini-games | "I don't think we have enough mini games yet": asked for ten concepts |
| Next to build | The design pass |
| Daily pull | 3/5, down from 4/5 |

## 2. Why nothing pulls

1. **One number.** Five tracks, five stats and five gear slots all sum into one power figure, and
   every boss checks only that figure. Which exercise the player does makes no difference to the
   quest.
2. **No choices.** The app picks the track (rotation, spec §5.2), the hero walks by themself, and
   gear equips itself. The player's only decision in a day is the tier.
3. **Rewards walled off.** Spec §14.4 ("nothing raises power except exercise") was written so play
   could never replace exercise. As worded, it also stops anything the player earns *by*
   exercising, in another form, from mattering: a beaten boss, week-chest gold, the village, the
   mini-games. The only reward that counts is the one the app hands out automatically.
4. **Nothing waiting.** Opening the app after a day away shows a hero who walked further. Nothing
   is half-done, and nothing asks for the player.

## 3. The rule, restated

Today: **"Nothing raises power except exercise."** Proposed: **"Nothing raises power without
exercise behind it."**

Exercise stays the engine. Base power still comes only from ladder levels, and conditioning still
drains. Everything else becomes the gearbox: a reward may multiply, direct or unlock what exercise
earned, and a reward that counts is opened only by sessions.

Every proposal below must pass one test: **a player who stops exercising cannot move forward by
playing.** Multipliers act on a base that has stopped growing, mini-games and quests need sessions
to open, and conditioning drains as before. Still no purchases, energy timers, loot boxes or paid
boosts, and still no streaks or guilt copy.

## 4. Proposals

Each can be chosen on its own; the letters are the ones the feedback ask uses.

### A. Stats that matter (recommended)

- **Every boss demands one or two stats** besides total power, for example the Hill Troll needs
  Strength (Push), the Bracken Wolf Stamina (Walking), the Bog Hag Agility (Mobility). The boss hint
  becomes "The Hill Troll needs Strength 40: about two Push promotions away."
- **In the duel, stats do the work gear slots do now:** Strength sets strike damage, Endurance the
  hearts, Stamina the time to answer, Agility how early a feint shows, Guard how many blows are
  blocked.
- **Why:** "I need to get stronger" becomes specific: "I need stronger legs for the troll." That is
  the quest's pull, aimed at a real exercise.
- **Changes:** spec §7.1, §7.5 and §7.6, the bosses in `content`, and the duel's tests.

### B. Choose today's training (pairs with A)

- Today still offers the rotation's track, plus **Train something else**: any unlocked track. Still
  one session a day. Today marks the track the next boss demands.
- **Why:** it gives the player the decision that matters, and it is an exercise decision.
- **Risk:** a player skips the tracks they dislike. The ease-off rules (§6) keep each level honest,
  and the week chest could pay more for a balanced week.

### C. A village that does something (recommended)

Each building has an effect that acts only on exercise, and can be **upgraded** three times:

| Building | Effect, at levels 1 / 2 / 3 |
|---|---|
| Well | Conditioning starts to drain 1 / 2 / 3 days later |
| Bakery | Each session gives 10 / 20 / 30% more conditioning |
| Smithy | Tempering costs 1 / 2 / 3 tokens less; opens the forge |
| Chapel | 1 / 2 / 3 extra hearts in duels |
| Tavern | The quest board (D); more quests a week at each level |
| Watchtower | Scouts the next boss: its demands, then its tells, then its feints |

- **A festival** follows each boss beaten: the village celebrates, the picture goes in the journal,
  and gold follows.
- **Why:** gold now buys things that make each session go further, never a session itself.
- **Changes:** spec §3.5, §7 and §8; prices rebalanced against gold an hour.

### D. Quests

- The Tavern's board offers two or three **quests** a week, each a fitness goal with a story, for
  example "The miller's bridge: three Hard Legs days this week". The reward counts: tokens, a
  guaranteed rare item, or a shortcut that makes a zone shorter.
- **Why:** something half-done is always waiting, and finishing it means exercising.
- **Rule:** a quest that runs out leaves the board quietly. Nothing says it was missed (§14.6).

### E. Rewards that count

- **Boss trophies:** winning a duel the first time gives a trophy for a sixth slot, the relic, with
  its own effect (the Boar's Tusk: one more heart). Rematches still pay nothing.
- **The forge**, the chosen mini-game, is opened by the week's active days. A Masterwork gives one
  item a free temper (+1), at most once a week.
- **The week chest** offers a choice of three rewards instead of a fixed grant.

### F. Something waiting

- **Road events while away:** a traveller with news, a found map, a rival who passed through. One
  for each day the player exercised, read on return. Cheap to write, and a reason to open the app.

## 5. Recommended order

1. **A and B:** stats with demands, and choosing the training. This is the core pull.
2. **C and E:** a village that does something, and rewards that count, the forge among them.
3. **D:** quests.
4. **Then the design pass:** art made for rules that are about to change would be made twice.

Once the order is picked, these change spec §5.2, §7, §8, §14.4 and §16 in a v2 edit, phase by
phase as before.

## 6. Ten mini-game ideas

Concepts only, none built. Each would be opened by being active (the week's active days), take
under two minutes with one thumb, and pay something that counts under §3. The forge is already
chosen, and the arena, the delve and the caravan were tried.

| # | Idea | What you do | What it could pay | The risk |
|---|---|---|---|---|
| 1 | Archery at the butts | Hold to draw, release; the wind drifts the arrow and flags show it. Three arrows. | Extra time in the next duel | Timing again, close to the forge |
| 2 | Picking the chest lock | Turn the pick; each pin gives at an unseen spot, felt as a buzz and heard as a click. | A better week-chest choice | Hidden spots can feel random |
| 3 | Fishing the fen | Cast, wait for the bite, then reel, keeping the line's tension inside a band as the fish runs. | Food: a little conditioning | Waiting is dull |
| 4 | Tavern bones | Roll five dice, keep some, roll again twice; push your luck against a rival's score. | Gold | A gambling feel; never tokens |
| 5 | Tracking the beast | A grid of ground; each look says how many signs lie near; find the lair in few looks. | The next boss's demand or tells | A puzzle, slower to play |
| 6 | Brewing | Add herbs in turn, each shifting the colour; reach the recipe's colour in few steps. | A potion: one more heart in a duel | The colour logic must be clear |
| 7 | River crossing | Stones rise and sink in a rhythm; hop when the next one is up. | A shortcut: the zone is shorter for a day | Rhythm only |
| 8 | Sparring in the yard | The trainer shows a sequence of strikes and guards; repeat it, one longer each round. | A new move for duels | Memory games can be dry |
| 9 | The map table | Fog over a map of hexes; a few steps to reveal; find the hidden pass and avoid ambushes. | A shortcut or a cache of gold | Needs map content |
| 10 | Ringing the bells | The village rings for a festival: tap the bells in time as the tune quickens. | Festival gold, a look for the village | Rhythm, close to 7 |
