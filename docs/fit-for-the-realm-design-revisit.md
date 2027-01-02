# Fit for the Realm — Design Revisit: Rewards That Count

The round 8 playtest (2026-12-19) asked to revisit the overall design. The game has to make
the player want to exercise, and the RPG is supposed to be what drives that: *I need to get further
on this quest, so I need to get stronger.* As built, it is a one-dimensional auto battler, with
nothing pulling the player back in, and its rewards outside exercise are walled off from progress,
so they feel worthless. This document says why, restates the rule that caused it, and proposes
changes for the player to choose from, plus ten mini-game concepts. The round 9 playtest
(2026-12-20) made its picks; section 7 says what they were, what research into idle RPGs found,
and what was built since. Section 8 offers ways to make the road itself better.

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

## 7. What round 9 picked, and what was built

The round 9 playtest (2026-12-20) took the restated rule, "nothing raises power without exercise
behind it" (now spec §14.4); wanted all five of A to E, **A and B first**; asked for the caravan
reworked now; and picked six ideas to sketch: archery, brewing, the river, sparring, the map and the
bells. Its note: "remember the driver needs to be strong. There are lots of idle RPGs that are very
successful, do some research to find characteristics of the pull."

### What pulls players into idle RPGs

| Finding | Source | What it means here |
|---|---|---|
| Idle and clicker players are driven most by **completion and power**, least by excitement. | Quantic Foundry's motivation data, in gamedeveloper.com's "The surprising profile of idle/clicker gamers" | A list of things to finish and a number that keeps rising. Boss demands are that list, tied to exercise. |
| A **core loop alone has a finite draw**; the long tail comes from a meta loop that re-frames progress (prestige, new game plus). | Machinations, "Idle games and how to design them"; Anthony Pecorella, GDC Europe 2016, "Quest for Progress" | After the Dragon, a second journey with something carried over is worth designing, later. |
| **Pacing of rewards** and where the first prestige falls are the main retention levers. | onirealms.com, "How to design an idle game" | Keep a reward due within the next few sessions, always. |
| **Something waiting at every return:** AFK Arena's chest fills while away, caps at 12 hours, sits on the main screen; bounties are short jobs to send out. | gamedeveloper.com, "Flexible time session design in AFK Arena" | Quests (D) and a village that acts on exercise (C) are this game's version; road events (F) too. |
| **Fitness gamification fades** unless it adapts to the person; habit and reward keep people going; too much gamification causes stress. | JMIR Serious Games 2020 (e19968); Frontiers in Psychology 2023 (1286463); PMC10807424 | Demands are set relative to the player's own levels, not fixed numbers; the game still never guilts or streaks (§14.6). |

### Built in round 10

- **A, stats that matter:** each boss demands one to three stats (spec §7.7), set when the hero
  reaches the zone as one level above the track's level then, so they are fair to any placement.
  A steady player meets them on the way; one who trained a single track is about four Hard days
  short of each other demand. The duel itself is unchanged.
- **B, choosing today's training:** Today offers "Train Legs today for Endurance" while a demand
  is unmet, and a task on a demanded track says the boss demands it.
- **The caravan, reworked:** bigger raids from both sides, and archers who stop out of reach and
  shoot crates until a guard goes out to them.
- **Sketches:** archery, brewing and sparring. The river, the map and the bells come next.

### Built in round 11

The round 10 playtest gave the demands 5/5 and picked C and E next.

- **C, a village that does something:** three levels a building, each with an effect on exercise or
  duels (spec §3.5), and a festival when a boss falls.
- **E, rewards that count:** each boss leaves a relic, one worn at a time (§3.6); the forge is in the
  game, lit by the weekly goal, and a Masterwork tempers an item for free (§8.5); the week chest offers
  a pick of three (§9.1).
- **Mini-games:** the caravan is dropped, sparring is harder, archery is redrawn.

### Built in round 12

The round 11 playtest picked the road next, with R1 and R2 (section 8) together.

- **R1, meetings:** each session logged opens one, a few lines and a choice of two; four come back because
  of an earlier answer (spec §3.7, §7.8).
- **R2, landmarks:** three in each zone, shown on a strip under the next boss. Each has archery, brewing or
  sparring, and each game prepares something for the duel ahead.
- **The week chest** offers tokens, rations or a charm. Gear every week was power creep.
- **The Tavern** gives walking at each stop in place of gold.

### Built in round 13

The round 12 playtest found a stop at every session "too busy", its walking too generous, and the landmark games
too easy to skip. It picked quests next.

- **D, quests:** given by the people met on the road instead of a board. Each offers two, the player takes one,
  and their own tasks do it. Two at a time, about two new ones a week, and none expires (spec §3.7, §7.8).
- **Every task moves power:** a track trains toward its next level, up to 8 of the 10 points a level is worth
  (§7.1). Before, only a promotion, a better item or tempering did.
- **Landmarks are earned:** no more having it done, and a poor showing prepares nothing.
- **The week chest** simply holds the tokens everyone picked, and **Today** puts the task before the extras.

### Built in round 14

The round 13 playtest picked "a few different kinds of fight", with tricks, and moves that get better.

- **Bosses fight differently:** signs to read, runs to answer from memory, and far bosses to hit as a weak spot crosses a
  mark; some strike twice, heal, hide in fog or steal the charge. The Dragon does all three (spec §7.6).
- **Duel moves:** the great blow, second wind and clear eye, three ranks each, taught by lessons from sparring and quests.
- **Quests** can ask for a small deed out in the world, and can pay a lesson or gear (§3.7).
- **Less on Today:** one waiting card and one quest at a time.

Still to come: making the village yours, a second journey after the
Dragon, R3 and R4, and the river, the map and the bells.

## 8. The road

**R1 and R2 were built in round 12** (section 7). Round 10 said the road "needs a bit more work, but no clue on what way". At the time it was a hero walking and
swinging at foes, with nothing to find and nothing to decide. Four directions, to pick from:

### R1. Meetings on the road

- Every day the player exercises, the hero meets something: a tinker, a broken cart, an old soldier, a
  rival heading the same way. A few lines and **a choice of two**, read on Today. "Help mend the cart
  (some gold) or press on (a head start on tomorrow's walk)."
- Some come back: the tinker remembers the cart three weeks later.
- **Why:** a new thing to open the app for each day, and small decisions. This is proposal F with
  choices added.

### R2. Landmarks and a map of the road

- Each zone gets three named places on its way (a mill, a ford, a ruined watch-post), drawn into the
  scene and marked on a map of the whole road. Reaching one is an event with a small find.
- **Why:** the next thing is always a day or two off, where today only a boss breaks up a week or more
  of walking.

### R3. The hard road or the easy road

- At the start of each zone the road forks. One way is shorter and asks more, such as a second demand;
  the other is longer with more gold. The player picks, and the pick shows in the scenery.
- **Why:** a real decision in every zone, tied to what the player wants to train.

### R4. A livelier scene

- Weather, day and night by the player's clock, foes that fit the zone and fight differently, and the
  worn gear and relic showing on the hero.
- **Why:** it changes nothing about play, but the road is what the player looks at most.

**Recommended:** R1 with R2. Together they give each exercise day something to find and each few days
somewhere to reach. R3 suits a later round, after quests. R4 can come a piece at a time with any of them.
