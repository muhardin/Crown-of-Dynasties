# Balance proposal for v1.0

2026-12-12. **The owner approved Part 1 (sections 1 to 5) and Part 2 (sections 6 to 8).**
**All of it is in the game and tested.** "Now" in this file means the value before the change.

Castle days come from a simple simulation: resources from buildings only, two builders, only the six core
buildings, checking the game every 1 or 4 hours. Gathering, quests and Speedups are not included, so real
players will be faster. Army costs and the other 12 buildings are not included, so they will also slow
players down. Check the result with real testers before launch.

## 1. Building times are too short

| Upgrade to Castle level | Time now | Proposed |
| :-- | :-- | :-- |
| 5 | 40 seconds | 5 minutes |
| 10 | 90 seconds | 25 minutes |
| 15 | 2 min 20 s | 1.5 hours |
| 20 | 3 min 10 s | 6 hours |
| 25 | 4 minutes | 26 hours |

- **Problem:** a 15-minute Speedup is longer than any building timer. Speedups, Guild Help and the extra
  VIP builder have almost no use.
- **Proposed rule:** levels 1 to 4 stay as they are (the tutorial does not change). After that the time
  starts at 5 minutes and grows 33% per level.

## 2. Late building costs are too low

| Cost growth per level | Simulated days to Castle 25 |
| :-- | :-- |
| 18% (now) | 17 to 19 |
| 22% | about 32 |
| **25% (recommended)** | **about 49** |

- At 25%, the last Castle upgrade costs about 1,040,000 Food. Storage without a Vault is 500,000, so players
  must raise the Vault to about level 11.

## 3. Research is too fast

- **Now:** every research level in the game adds up to about 3.5 hours, before any bonus.
- **Proposed:** level 1 of each topic keeps its time, then each level takes about 2.2 times longer, with a
  limit of 24 hours per level. Troop Tiers 2, 3 and 4 take 2, 8 and 24 hours.

## 4. High VIP levels cannot be reached

- **Now:** the daily login gives at most 100 points. VIP 15 needs 320,000 points, which is more than 8 years.
- **Proposed points for VIP 1 to 15:** 0, 100, 300, 700, 1,200, 2,000, 3,000, 4,500, 6,500, 9,000, 12,000,
  16,000, 21,000, 27,000, 35,000. VIP 6 (third builder) takes about 3 weeks and VIP 15 about 1 year.

## 5. Free Gems may hurt Gem sales

- **Now:** an active player gets up to about 550 free Gems a week (70 a day from quest chests, plus 60 from
  events). 1,200 Gems cost US$9.99, so that is worth about US$4.60 a week.
- **Proposed:** quest chests give 10 and 20 Gems (now 20 and 50). The total becomes about 270 a week, or one
  800-Gem skin every 3 weeks.
- Store prices stay the same.

# Part 2: approved 2026-12-12

## 6. Strong monsters are too easy

| Monster level | Power now | Tier 1 troops needed | Proposed power | Tier 1 troops needed | Gold now | Proposed Gold |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| 1 | 600 | 20 | 600 | 20 | 150 | 150 |
| 2 | 1,300 | 44 | 1,300 | 44 | 300 | 300 |
| 3 | 2,600 | 87 | 4,000 | 134 | 450 | 750 |
| 4 | 4,200 | 140 | 12,000 | 400 | 600 | 1,800 |
| 5 | 6,800 | 227 | 35,000 | 1,167 | 750 | 4,000 |
| 6 | 10,000 | 334 | 100,000 | 3,334 | 900 | 9,000 |

- **Problem:** the strongest monster needs 334 basic troops, before any bonus. Those train in 34 seconds.
- Levels 1 and 2 stay the same for new players.

## 7. Training troops is too fast

- **Now:** 500 basic troops take 50 seconds.
- **Proposed:** 3 seconds per troop. 500 basic troops take 25 minutes and Tier 4 troops take 50 minutes, before
  any bonus. The first training order in the tutorial does not change. Resource costs stay the same.

## 8. Trial of Ages starts too easy and cannot be finished

- **Now:** one new Level 1 Legendary hero can already beat floor 40. Three of the strongest heroes, fully
  upgraded, stop at floor 92 of 100 (without a Guardian Beast bonus).
- **Proposed:** floor 1 has 3,000 power (now 400), and each floor is 6% stronger (now 9%). New players stop
  around floor 9 to 25, and the strongest team can just finish floor 100.

## Looks fine

- **Guild Shop:** a player can earn 1,400 Guild Credits a week, and one week of everything costs 1,550.

## Not reviewed yet

Gathering amounts, hero costs and player-against-player battles. These need data from real testers.

# Part 3: balance pass on first-pass numbers (2026-12-14, waiting for the owner's review)

These values were marked first-pass when their systems were built. They are in the game in the second
pull request on top of the five expansion features, and each can be changed back in one constant.

## 9. Opening Dynasty Siege with the trial Legendary

- **Problem:** with the trial Legendary switched on, the bots won the opening siege 25 times out of 25 even
  when they never cast an Ultimate or built a tower, and every win had 3 stars.
- **Change:** the trial hero fights at half Attack (`TRIAL_ATTACK_SHARE`), and the rebels have 80% more HP
  (`TRIAL_SIEGE_HP_SCALE`).
- **Result over 25 seeds, Indonesia and Malaysia:** aimed Ultimates always win (gate never below 94%);
  doing nothing never wins; towers plus Ultimates give 3 stars every time; Ultimates alone give 3 stars
  11 and 7 times (the rule is under 12). A battle lasts about 80 seconds.
- **Watch:** China's pair (Qin Shi Huang with Lu Bu) earned 3 stars without towers 24 times out of 25. Fixed
  in section 16.

## 10. Guardian Beasts

| Effect | Per level now | Proposed | At Lv.10 |
| :-- | :-- | :-- | :-- |
| Troop attack (Garuda, Kitsune, Anka) | 2% | 1% | +10% |
| Research speed (Azure Dragon, Lac Bird) | 2% | 1% | +10% |
| Castle garrison defense (Naga, Erawan) | 2% | 2% | +20% |
| Cavalry power (Rhine Griffin, White Hart) | 2% | 2% | +20% |

- **Problem:** a personal beast gave +20% to every troop's attack, four times the Shrine of Valor (+5%) that a
  whole Guild fights to hold, and twice the Shrine of Wisdom for research.
- **Reason for the split:** bonuses that reach every troop or every research are worth more than ones for
  one troop type or for defense only.

## 11. Trial of Ages

- **Problem:** at 6% growth per floor, the strongest fully upgraded team (three Lv.60, 5-star Legendaries)
  stops at floor 96. Only an attack beast lifts it further, and only three Nations have one.
- **Change:** floors grow 5.7%. Floor 1 stays at 3,000 (approved). That team now clears floor 100 (725,346
  power) with no beast; a new Lv.1 Legendary still stops near floor 25.

## 12. World boss

- **Problem:** Lv.1 had 200,000 HP. One mid-game player with 10,000 Tier 2 troops strikes for about 420,000,
  so the boss fell in one hit and reached its top level (Lv.10, 2 million HP) on the first day.
- **Change:** HP is 1,000,000 × level^1.5: Lv.1 1 million, Lv.5 about 11 million, Lv.10 about 31.6 million.
  Climbing all ten levels takes about three days of a Kingdom's attacks. Gold per damage is unchanged.

## 13. Buff Shrines

- **Problem:** the spirits guarded with 20,000 power, about 670 Tier 1 troops, so any Guild took a shrine in
  its first days.
- **Change:** 150,000, one and a half times the strongest monster (100,000). After that the guard is still
  the holder's winning strike.

## 14. Neutral Tribes

| Gift | Now | Proposed |
| :-- | :-- | :-- |
| Tech | 4 Speedups (15m) | 4 Speedups (15m) and 1 Speedup (60m) |
| Troops | 300 Infantry | 1,200 Infantry |
| Lore | 3,000 Gold | 10,000 Gold |

- **Problem:** a village takes several 1,000-Food searches and pays once, but the gift was worth about 15
  minutes of play (300 Infantry train in 15 minutes at 3 seconds a troop). Each gift is now worth about an
  hour.

## 15. Blitz Kingdom rewards

- **Problem:** the rewards gave a Speedup (60m) that did not exist in the item list, so it never reached the
  Bag. The item now exists.
- **Gems:** kept. Most players get 40 a season, the champion 500, against the approved free budget of about
  270 a week.

## 16. Trial Legendary share per Nation

- **Problem:** with one share (0.5) for every Nation, China's Qin Shi Huang with Lu Bu earned 3 stars without
  towers 24 times out of 25, and Japan (Hideyoshi with Oda Nobunaga) 12 times. The rule is under 12.
- **Change:** `TRIAL_ATTACK_SHARE_BY_NATION` in `ftue.ts`: China 0.35, Japan 0.47, Turkey 0.45; every other
  Nation keeps 0.5. The rebels' extra HP (80%) is the same for all.
- **Result over 25 seeds (Ultimates only, 3 stars / with towers, 3 stars):**

| Nation | Ultimates only | With towers |
| :-- | :-- | :-- |
| Indonesia | 11 | 25 |
| Malaysia | 7 | 25 |
| China | 8 | 25 |
| Japan | 7 | 25 |
| Germany | 6 | 24 |
| Thailand | 0 | 25 |
| Vietnam | 0 | 25 |
| Turkey | 11 | 25 |
| Britain | 0 | 25 |

  Aimed Ultimates win all 25 for every Nation and doing nothing wins none. Indonesia and Malaysia are unchanged.
