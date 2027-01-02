import { chooseHero, databaseName, dayOffset, forgetRoadSeen, heroMode, isPlaytest, lastRoadSeen, needsHeroChoice, rememberRoadSeen, skipDays } from './playtest';

describe('the two heroes of the Playtest Hub (§11)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('keeps the installed app to one hero, with its own name and no test controls', () => {
    chooseHero('daily');
    expect([needsHeroChoice(), heroMode(), databaseName(), isPlaytest()]).toEqual([false, null, 'fit_for_the_realm', false]);
  });

  it('asks once on the hub, and gives the test hero the save there was before', () => {
    localStorage.setItem('ffr.playtest', '1');
    expect([needsHeroChoice(), isPlaytest()]).toEqual([true, false]);
    chooseHero('test');
    expect([needsHeroChoice(), databaseName(), isPlaytest()]).toEqual([false, 'fit_for_the_realm', true]);
  });

  it('keeps the test hero’s skipped days and place on the road from the daily one', () => {
    localStorage.setItem('ffr.playtest', '1');
    chooseHero('test');
    skipDays(9);
    rememberRoadSeen({ zone: 3, position: 500 });
    chooseHero('daily');
    expect([databaseName(), isPlaytest(), dayOffset(), lastRoadSeen()]).toEqual(['fit_for_the_realm_daily', false, 0, null]);
    forgetRoadSeen();
    chooseHero('test');
    expect([dayOffset(), lastRoadSeen()]).toEqual([9, { zone: 3, position: 500 }]);
  });
});
