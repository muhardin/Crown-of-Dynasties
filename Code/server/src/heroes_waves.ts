// Package 44: the roster toward 90 heroes (design §3, Post-Launch Expansion Backlog).
//   Wave 2 (switch `roster50`): five more heroes for each launch nation, 25 in all.
//   Wave 3 (switch `nations4`): Thailand, Vietnam, Ottoman/Turkey and Britain, ten heroes each.
// Both switches are off until the texts pass the cultural and legal review (§4) and the portraits
// are painted. The quotes are fiction written for the game, not historical quotations.
// None of these heroes is sold: every one is earned in the campaign, the Tavern or with Guild Merit.
//
// One hero per line:
// id|name|title|rarity|role|way|passive|quote|ultimate|ultimate text|chapter 1|chapter 2|chapter 3
// rarity: s starter, r rare, e epic. way: s starter, c campaign, g Guild.

const WAVE2_ROWS: { [nation: string]: string } = {
  indonesia: `
id_hayam_wuruk|Hayam Wuruk|Golden King of Majapahit|e|commander|c|rally_attack|A realm is held together by those who visit it, not by those who tax it.|Royal Progress|All allies gain 18% attack for 8 seconds.|He came to the throne of Majapahit as a young man in 1350.|With Gajah Mada beside him, he led the kingdom to its greatest reach.|His royal tour of East Java was recorded in the poem Nagarakretagama.
id_diponegoro|Pangeran Diponegoro|Prince of the Java War|e|cavalry|c|cavalry_attack|Move the stakes from my land, or meet me in the hills.|Goa Selarong Raid|Charges the enemy line for 220% damage and slows it.|A prince of Yogyakarta, he preferred a quiet life of study outside the court.|From 1825 he led the Java War, striking from the hills and caves.|The war lasted five years, and Indonesia honours him as a National Hero.
id_hasanuddin|Sultan Hasanuddin|Rooster of the East|e|infantry|g|infantry_hp|The sea belongs to everyone who sails it.|Somba Opu Stand|Shields the front line and returns 150% damage.|He was the sixteenth ruler of Gowa, in South Sulawesi.|He defended the free trade of Makassar against the Dutch company.|His stubborn defence earned him the name Rooster of the East.
id_tribhuwana|Tribhuwana Wijayatunggadewi|Queen of Majapahit|r|support|c|construction_speed|Plans first, banners second.|Queen's Mandate|Heals all allies for 16% and raises their defense.|The daughter of Raden Wijaya, she ruled Majapahit in the fourteenth century.|Under her rule Gajah Mada rose to prime minister and swore his famous oath.|She passed a growing kingdom to her son, Hayam Wuruk.
id_ken_arok|Ken Arok|Founder of Singhasari|r|infantry|c|infantry_attack|Nobody gave me a crown. I went to find one.|Rebel's Blade|Strikes one enemy for 260% damage.|Old chronicles tell of a man of humble birth who rose in the land of Tumapel.|In 1222 he defeated the king of Kediri.|He founded Singhasari, the kingdom that came before Majapahit.`,
  malaysia: `
my_mansur_shah|Sultan Mansur Shah|Sultan of the Golden Harbour|e|commander|c|gold_production|Let every ship find a fair price here, and they will all come back.|Harbour of Nations|All allies gain 16% attack and gather energy faster.|He ruled Melaka from 1459, in the city's richest years.|Traders from many lands met in his harbour, and dozens of languages were spoken there.|Stories of his court fill the pages of the Malay Annals.
my_tun_fatimah|Tun Fatimah|Lady of Melaka|e|ranged|c|ranged_attack|I have lost a city. I have not lost my courage.|Last Arrow of Melaka|Looses a volley for 230% damage on the strongest enemy.|She was a noblewoman of Melaka, the daughter of the Bendahara.|Tradition remembers her resolve in the years when Melaka fell.|She stands in Malay memory for courage and dignity in hard times.
my_hang_jebat|Hang Jebat|The Loyal Rebel|e|infantry|g|infantry_attack|A king who is unjust must hear the word no.|Taming Sari Duel|Strikes three times for 85% damage each.|In the old epic he grew up beside Hang Tuah and three other friends.|When his friend was wrongly condemned, he rose against the palace.|Readers still argue which friend was right: the loyal one or the just one.
my_hang_nadim|Laksamana Hang Nadim|Admiral of Johor|r|commander|c|rally_capacity|The harbour fell. The fleet did not.|Fleet Blockade|Slows all enemies and deals 140% damage over time.|He served as a sea commander after the fall of Melaka.|He led the Sultan's ships against the Portuguese more than once.|His voyages kept the hope of the old sultanate alive in Johor.
my_bahaman|Dato' Bahaman|Lion of Semantan|r|infantry|c|infantry_hp|This river knows my name.|Semantan Ambush|Strikes from the side for 200% damage and stuns for 1 second.|He was the chief of Semantan, in Pahang.|In 1891 he began a rising against new colonial rules and taxes.|Mat Kilau and Tok Gajah were among those who fought on the same side.`,
  china: `
cn_cao_cao|Cao Cao|Lord of Wei|e|commander|c|rally_attack|Talent first. I will ask about family names later.|Verse of Command|All allies gain 18% attack and 8% speed for 8 seconds.|He rose as a general while the Han dynasty was breaking apart.|At Guandu he defeated a much larger army.|He was also one of the fine poets of his age.
cn_sun_tzu|Sun Tzu|Master of Strategy|e|support|c|research_speed|The best wall is the war that never starts.|Thirteen Chapters|Enemies deal 20% less damage for 8 seconds.|Tradition places him in the state of Wu, over two thousand years ago.|The Art of War carries his name.|Leaders around the world still study its short chapters.
cn_zhao_yun|Zhao Yun|Dragon of Changshan|e|cavalry|g|cavalry_attack|I went in once. I can go in again.|Changban Breakthrough|Rides through the enemy line for 240% damage.|A cavalry officer from Changshan, he followed Liu Bei.|At Changban he is said to have carried his lord's infant son to safety.|Later stories made him a model of calm courage.
cn_yue_fei|Yue Fei|General of the Song|r|infantry|c|infantry_attack|An army that steals from farmers has already lost.|River of Red|Infantry gain 25% attack for 6 seconds.|He was a general of the Southern Song dynasty.|His troops were known for strict discipline and won back several cities.|He was executed on false charges and later honoured as a model of loyalty.
cn_diao_chan|Diao Chan|Dancer of the Red Chamber|r|support|c|hospital_healing|Armies failed. I was asked to try.|Moonlit Dance|Confuses the strongest enemy for 4 seconds and heals allies.|She is a character of legend, from the Romance of the Three Kingdoms.|In the story she turns two powerful men against each other to end a tyranny.|Tradition counts her among the Four Beauties of old China.`,
  japan: `
jp_takeda_shingen|Takeda Shingen|Tiger of Kai|e|cavalry|c|cavalry_attack|Men are the castle. Men are the walls.|Furinkazan Charge|Cavalry charge for 230% damage.|He ruled the mountain province of Kai.|His cavalry and his banner of wind, forest, fire and mountain were known everywhere.|He met Uesugi Kenshin at Kawanakajima again and again.
jp_uesugi_kenshin|Uesugi Kenshin|Dragon of Echigo|e|commander|c|rally_attack|I fight my rival with swords, not with salt.|Wheel Formation|All allies gain 18% attack and turn aside the next hit.|He was the lord of Echigo and a devoted Buddhist.|His long rivalry with Takeda Shingen became a legend.|A famous story says he sent salt to his rival's province when others cut it off.
jp_hattori_hanzo|Hattori Hanzo|Shadow of Iga|e|ranged|g|ranged_attack|If you saw me, I let you.|Iga Shadow Strike|Strikes the weakest enemy for 280% damage.|He served the Tokugawa family and was known for bold fighting.|In 1582 he helped Tokugawa Ieyasu cross dangerous country to safety.|A gate of the old Edo Castle, Hanzomon, is said to carry his name.
jp_date_masamune|Date Masamune|One-Eyed Dragon|r|cavalry|c|cavalry_hp|One eye is enough to see an opening.|Crescent Helm Assault|Charges for 190% damage and raises cavalry defense.|He lost an eye as a child and led his clan while still young.|He founded the city of Sendai.|He sent an embassy across the ocean to Spain and Rome.
jp_sanada_yukimura|Sanada Yukimura|Crimson Spear of Osaka|r|infantry|c|infantry_attack|Red, so that they can see us coming.|Crimson Charge|Breaks through the centre for 210% damage.|He was a son of the Sanada clan, famous for clever defences.|At the winter siege of Osaka his small fort threw back strong attacks.|His last charge in 1615 is remembered in plays and stories.`,
  germany: `
de_frederick_great|Frederick the Great|Philosopher King|e|commander|c|rally_attack|First the flute, then the cannon.|Oblique Order|All allies gain 18% attack; the left flank gains double.|He became King of Prussia in 1740.|His fast marches and slanting attack won battles against larger armies.|He wrote music and letters, and told farmers to plant potatoes.
de_arminius|Arminius|Victor of the Forest|e|infantry|c|infantry_attack|Let them march in. The forest will do the rest.|Teutoburg Ambush|Strikes the whole enemy line for 160% damage.|A chieftain's son of the Cherusci, he learned war in the Roman army.|In the year 9 he united several tribes and destroyed three legions.|Centuries later he was remembered under the name Hermann.
de_goetz|Götz von Berlichingen|Knight of the Iron Hand|e|infantry|g|infantry_hp|Iron does not get tired.|Iron Fist|Hits one enemy for 250% damage and breaks its armour.|A knight of Franconia, he lost his right hand in battle in 1504.|A smith made him an iron hand with moving fingers.|He wrote the story of his own life, and Goethe made a play of it.
de_bluecher|Gebhard von Blücher|Marshal Forward|r|cavalry|c|cavalry_attack|Forward! We can rest when we get there.|Forward March|Cavalry gain 20% speed and charge for 180% damage.|He was a hussar officer with a quick temper and great energy.|His soldiers called him Marshal Forward.|In 1815, in his seventies, he brought his army to Waterloo in time.
de_wallenstein|Albrecht von Wallenstein|Master of Supply|r|support|c|gathering_speed|Count the bread before you count the swords.|War Chest|Heals all allies for 14% and refills energy.|A nobleman from Bohemia, he raised whole armies for the Emperor.|He understood supply and money better than his rivals.|He became so powerful that his own side turned on him in 1634.`
};

const WAVE3_ROWS: { [nation: string]: string } = {
  thailand: `
th_ramkhamhaeng|King Ramkhamhaeng|King of Sukhothai|s|commander|s|rally_attack|Ring the bell, and I will hear you.|Bell of Justice|All allies gain 15% attack for 8 seconds.|He ruled Sukhothai in the late thirteenth century.|A famous stone inscription describes a land with fish in the water and rice in the fields.|Tradition gives him credit for the early Thai script.
th_naresuan|King Naresuan|Liberator of Ayutthaya|e|infantry|c|infantry_attack|A free people stands taller than any elephant.|Elephant Duel|Charges the strongest enemy for 240% damage.|As a boy he lived away from home as a royal hostage.|He declared Ayutthaya's independence and led its armies.|The story of his duel on elephant-back is known to every Thai child.
th_taksin|King Taksin|Restorer of the Realm|e|cavalry|c|cavalry_attack|We broke our pots. Now we must win our dinner.|Breakout Ride|Breaks through the enemy for 230% damage.|A governor of Tak, he broke out of Ayutthaya before it fell.|Within a year he had gathered an army and won back the land.|He made Thonburi his capital and united the kingdom again.
th_suriyothai|Queen Suriyothai|Queen of Courage|e|commander|c|garrison_defense|Where my king rides, I ride.|Royal Sacrifice|Shields the weakest ally and raises its attack.|She was a queen of Ayutthaya in the sixteenth century.|The chronicles say she rode into battle on an elephant in armour.|She gave her life to protect the king, and is honoured for it.
th_phichai|Phraya Phichai|Broken Sword General|e|infantry|g|infantry_hp|Half a sword is still a sword.|Broken Sword|Strikes twice for 120% damage and cannot be stunned.|As a young man he was a skilled boxer who joined Taksin's army.|In a fierce fight his sword broke, and he fought on.|People remember him as Phraya Phichai of the Broken Sword.
th_narai|King Narai|King of Open Doors|r|support|c|research_speed|Bring me your maps, and I will show you mine.|Embassy of Stars|Refills energy for all allies.|He ruled Ayutthaya in the seventeenth century.|He exchanged embassies with distant courts, even France.|He watched the eclipses with astronomers at Lopburi.
th_suranari|Thao Suranari|Heroine of Korat|e|support|c|hospital_healing|They thought the feast was for them.|Courage of Korat|Heals allies for 18% and slows all enemies.|She was the wife of the deputy governor of Nakhon Ratchasima.|In 1826, by tradition, she led captured townspeople to free themselves.|People of the city lovingly call her Ya Mo, Grandmother Mo.
th_khanom_tom|Nai Khanom Tom|Father of Muay Thai|r|infantry|c|infantry_attack|I have eight weapons and no sword.|Eight Limbs|Strikes eight times for 30% damage each.|He was a boxer taken captive when Ayutthaya fell in 1767.|The story says he defeated one champion after another and won his freedom.|Boxers honour him every year on 17 March.
th_bang_rachan|Nai Thaen of Bang Rachan|Village Defender|r|infantry|c|garrison_defense|We are farmers. This is our farm.|Village Stand|Raises the defense of all allies by 20%.|He is remembered as one of the leaders of a small village north of Ayutthaya.|The villagers held their camp for months against a great army.|Their stand became a lasting symbol of unity.
th_damrong|Prince Damrong|Father of Thai History|r|support|c|construction_speed|A country that forgets its story must learn everything twice.|Archive of the Realm|Shortens the next Ultimate of every ally.|He was a prince of Bangkok in the nineteenth and twentieth centuries.|He helped build modern schools and provincial government.|His many books earned him the name Father of Thai History.`,
  vietnam: `
vn_le_loi|Le Loi|King of the Returned Sword|s|commander|s|rally_attack|The sword was only lent to me. The land was not.|Returned Sword|All allies gain 15% attack for 8 seconds.|A landowner of Lam Son, he began a rising in 1418.|After ten hard years he won back independence for Dai Viet.|Legend says he returned his magic sword to a turtle in a lake of Hanoi.
vn_tran_hung_dao|Tran Hung Dao|Grand Commander of Dai Viet|e|commander|c|garrison_defense|Let the river fight beside us.|Stakes of Bach Dang|Stops the enemy line for 3 seconds and deals 150% damage.|A prince of the Tran family, he commanded the armies of Dai Viet.|He faced Mongol invasions and wrote a famous call to his officers.|In 1288 his hidden stakes on the Bach Dang river destroyed an enemy fleet.
vn_nguyen_hue|Nguyen Hue|Emperor Quang Trung|e|infantry|c|infantry_attack|We will celebrate the new year in the capital.|Lightning March|All allies gain 22% speed for 6 seconds.|He was one of three brothers who led the Tay Son rising.|He marched his army north at great speed during the new year of 1789.|His victory at Dong Da is still celebrated every spring.
vn_lady_trieu|Lady Trieu|Rider of the Storm|e|cavalry|c|cavalry_attack|I want to ride the strong wind.|Storm of Nua Mountain|Charges for 220% damage and frightens enemies.|In the third century she led a rising while still a young woman.|Legend shows her in golden armour on the back of an elephant.|Her words about riding the storm are known across Vietnam.
vn_trung_trac|Trung Trac|The Elder Sister|e|commander|g|rally_capacity|Sixty-five towns heard us. So will the empire.|Drums of Me Linh|All allies gain 16% attack while Trung Nhi's people stand.|With her sister she led a great rising in the year 40.|Many towns joined them, and she was named queen.|The Trung sisters are honoured every year in Vietnam.
vn_trung_nhi|Trung Nhi|The Younger Sister|r|ranged|c|ranged_attack|My sister leads. I clear the road.|Twin Elephants|Looses arrows for 190% damage in a line.|She was the younger of the two Trung sisters.|She led troops from the front during the rising.|Streets and temples all over Vietnam carry the sisters' name.
vn_ngo_quyen|Ngo Quyen|Victor of Bach Dang|e|infantry|c|infantry_hp|Wait for the tide. Then do not wait at all.|Turning Tide|Pulls enemies together and deals 170% damage.|He was a general in the tenth century.|In 938 he trapped an invading fleet on stakes at the Bach Dang river.|His victory opened a long age of independence.
vn_ly_thuong_kiet|Ly Thuong Kiet|Guardian of the Southern Land|r|commander|c|garrison_defense|These rivers and hills have an owner.|Southern Rivers|Raises the defense of all allies by 22%.|He was a great general of the Ly dynasty.|He held the line on the Nhu Nguyet river in 1077.|A famous poem about the southern land is linked to his name.
vn_nguyen_trai|Nguyen Trai|Poet and Strategist|r|support|c|research_speed|Win the heart first. The walls will follow.|Proclamation of Peace|Enemies deal 18% less damage for 8 seconds.|A scholar, he joined Le Loi and became his adviser.|He wrote the great proclamation of victory over the Ming.|His poems are still loved, and UNESCO has honoured his memory.
vn_dinh_bo_linh|Dinh Bo Linh|Emperor of the Reed Flags|r|cavalry|c|cavalry_hp|We played at war with reeds. It was good practice.|Reed Flag Charge|Charges for 180% damage and shields the rider.|Stories say he led other children in battles with flags made of reeds.|He united twelve quarrelling warlords in 968.|He made Hoa Lu, among the limestone hills, his capital.`,
  turkey: `
tr_osman|Osman I|Founder of a House|s|cavalry|s|cavalry_attack|Every great tree was once a dream about a tree.|Dream of the Tree|Cavalry gain 15% attack for 8 seconds.|He led a small principality in Anatolia around the year 1300.|A famous story tells of his dream of a tree that shaded the world.|The Ottoman house took its name from him.
tr_mehmed|Sultan Mehmed II|The Conqueror|e|commander|c|rally_attack|If the sea is closed, we will carry the ships.|Ships over the Hill|All allies gain 18% attack and ignore walls.|He became sultan for the second time at the age of nineteen.|In 1453 he took Constantinople after moving ships over land.|He brought scholars and artists of many faiths to his court.
tr_suleiman|Suleiman the Magnificent|The Lawgiver|e|commander|c|gold_production|A law that only the weak obey is not a law.|Law of the Realm|All allies gain 12% attack and 12% defense.|He ruled the empire for forty-six years.|In his own lands he was known as Kanuni, the Lawgiver.|His architect Sinan built some of the finest buildings of the age.
tr_ertugrul|Ertugrul Gazi|Chief of the Kayi|r|cavalry|c|cavalry_hp|My tent is small. My word is not.|Frontier Rider|Charges for 180% damage and shields nearby allies.|Tradition remembers him as a chief of the Kayi tribe.|He settled his people around Sogut in western Anatolia.|His son Osman founded a dynasty.
tr_barbarossa|Hayreddin Barbarossa|Admiral of the Fleet|e|ranged|g|ranged_attack|Give me wind, and I will give you the coast.|Broadside of Preveza|Fires on all enemies for 150% damage.|Born on the island of Lesbos, he went to sea with his brothers.|He became the Ottoman grand admiral.|In 1538 he won the sea battle of Preveza.
tr_alp_arslan|Alp Arslan|Lion of Manzikert|e|cavalry|c|cavalry_attack|Today I am a soldier like you.|Crescent Formation|Surrounds the enemy for 210% damage.|He was sultan of the Great Seljuks; his name means Heroic Lion.|In 1071 he won the battle of Manzikert.|The story says he treated the captured emperor with respect.
tr_hurrem|Hurrem Sultan|Builder and Patron|e|support|c|construction_speed|Walls keep people out. I prefer buildings with doors.|Kitchen of Jerusalem|Heals all allies for 20%.|She came to the palace as a captive and became the sultan's wife.|She wrote letters of state and advised Suleiman.|She founded schools, baths, hospitals and a famous public kitchen.
tr_kilic_ali|Kilic Ali Pasha|Admiral of the Return|r|ranged|c|ranged_attack|Count the ships we brought home.|Fighting Withdrawal|Looses a volley for 170% damage and raises ally speed.|Born in Calabria, he rose from a galley bench to command.|He saved his part of the fleet at Lepanto in 1571.|As grand admiral he rebuilt the navy within a year.
tr_kara_fatma|Kara Fatma|Horsewoman of Anatolia|r|cavalry|c|cavalry_attack|Ask who is leading after the ride, not before it.|Volunteer Charge|Charges for 190% damage.|Several brave women of Anatolia have carried this name.|The best known led volunteers in the years after the First World War.|She gave her pension to charity and lived simply.
tr_piri_reis|Piri Reis|Mapmaker of the Seas|r|support|c|gathering_speed|A good map is a friend who has already been there.|Chart of the World|Shows weak points: allies gain 15% critical rate.|He was a captain, and the nephew of a famous sailor.|In 1513 he drew a world map that still surprises scholars.|His Book of the Sea describes harbours all over the Mediterranean.`,
  britain: `
gb_king_arthur|King Arthur|King of Camelot|s|commander|s|rally_attack|At a round table, nobody sits at the end.|Excalibur's Light|All allies gain 15% attack for 8 seconds.|Legend says he drew a sword from a stone and became king.|At Camelot his knights sat at a round table as equals.|The stories say he sleeps in Avalon until he is needed.
gb_richard|Richard the Lionheart|The Lionheart|e|infantry|c|infantry_attack|Walls are patient. I am not.|Lionheart Charge|Charges for 230% damage and cannot be slowed.|He became King of England in 1189 but spent little time there.|He was admired for courage by friends and enemies alike.|His red shield with golden lions is still on the royal arms.
gb_merlin|Merlin|Wizard of the Old Wood|e|support|c|research_speed|I remember tomorrow. It was raining.|Old Magic|Damages all enemies for 130% and refills energy.|In the old stories he was the adviser of kings.|He helped the young Arthur find his way to the throne.|Some tales say he still lives, asleep under a hawthorn tree.
gb_robin_hood|Robin Hood|Outlaw of Sherwood|e|ranged|g|ranged_attack|I only borrow from people who never give.|Split the Arrow|Shoots one enemy for 280% damage.|Ballads have told of him for more than six hundred years.|With his Merry Men he lived free in Sherwood Forest.|He took from the greedy and gave to the poor.
gb_boudica|Boudica|Queen of the Iceni|e|cavalry|c|cavalry_attack|They took our land. They forgot to take our queen.|Chariot Storm|Chariots strike all enemies for 160% damage.|She was the queen of the Iceni in the east of Britain.|After a terrible injustice she led a great rising in the year 60 or 61.|Her statue with a chariot stands beside the Thames.
gb_lancelot|Sir Lancelot|First Knight|r|cavalry|c|cavalry_hp|I have never lost a joust. I have lost everything else.|Knight of the Lake|Charges for 190% damage and raises cavalry defense.|In the legends he was raised by the Lady of the Lake.|He was the finest fighter of the Round Table.|His love for the queen broke the fellowship he served.
gb_nelson|Admiral Horatio Nelson|Victor of Trafalgar|e|ranged|c|ranged_attack|I see no signal to stop.|Break the Line|Fires through the enemy line for 220% damage.|He went to sea as a boy of twelve.|He lost an arm and the sight of one eye, and kept his command.|At Trafalgar in 1805 he won his greatest battle and lost his life.
gb_wellington|Duke of Wellington|The Iron Duke|r|infantry|c|garrison_defense|Stand firm, and let them come up the hill.|Reverse Slope|Raises the defense of all allies by 24%.|Born in Dublin, he learned his trade in India and Spain.|He chose his ground with care and protected his men behind hills.|In 1815 he held the ridge at Waterloo, and later became prime minister.
gb_elizabeth|Queen Elizabeth I|The Virgin Queen|r|commander|c|gold_production|I have listened to everyone. Now I will decide.|Speech at Tilbury|All allies gain 14% attack and cannot flee.|She became queen in 1558 in a divided country.|In 1588 she spoke to her troops at Tilbury as the Armada came near.|Her reign was also the age of Shakespeare.
gb_victoria|Queen Victoria|Queen of the Iron Age|r|support|c|construction_speed|Build the railway first. Then tell me it cannot be done.|Age of Steam|Heals all allies for 12% and speeds them up.|She became queen at eighteen, in 1837.|Her reign of more than sixty-three years saw railways, telegraphs and great cities grow.|The whole age is called Victorian after her.`
};

const WAVE_STATS: { [role: string]: number[] } = {
  // hp, attack, defense, crit, speed for an epic hero; rare and starter heroes are scaled down
  infantry: [3350, 335, 290, 0.12, 1.1],
  cavalry: [3450, 340, 300, 0.12, 1.1],
  ranged: [2250, 340, 190, 0.17, 1.2],
  support: [2600, 225, 260, 0.07, 1.0],
  commander: [2900, 270, 290, 0.08, 1.0]
};

function waveHeroes(rows: { [nation: string]: string }): HeroDefinition[] {
  const out: HeroDefinition[] = [];
  for (const nation in rows) {
    const lines = rows[nation].split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i]) continue;
      const c = lines[i].split('|');
      if (c.length !== 13) throw new Error(`Hero row ${c[0]} has ${c.length} columns.`);
      const k = c[3] === 'e' ? 1 : c[3] === 'r' ? 0.92 : 0.84;
      const s = WAVE_STATS[c[4]];
      const ten = (n: number) => Math.round((n * k) / 10) * 10;
      out.push({
        id: c[0], nation: nation as NationId, name: c[1], title: c[2],
        rarity: c[3] === 'e' ? 'epic' : c[3] === 'r' ? 'rare' : 'starter', role: c[4] as HeroRole,
        acquisition: c[5] === 's' ? 'free_starter' : c[5] === 'g' ? 'free_guild' : 'free_campaign',
        basePower: c[3] === 'e' ? 950 : c[3] === 'r' ? 750 : 500,
        quote: c[7],
        stats: { hp: ten(s[0]), attack: ten(s[1]), defense: ten(s[2]), critRate: s[3], attackSpeed: s[4] },
        skills: { ultimateName: c[8], ultimateDesc: c[9], armyBuffType: c[6], armyBuffPercent: c[3] === 'e' ? 20 : c[3] === 'r' ? 15 : 10 },
        lore: { chapter1: c[10], chapter2: c[11], chapter3: c[12] }
      });
    }
  }
  return out;
}

const WAVE2_HEROES: HeroDefinition[] = waveHeroes(WAVE2_ROWS);
const WAVE3_HEROES: HeroDefinition[] = waveHeroes(WAVE3_ROWS);
const ALL_HEROES: HeroDefinition[] = LAUNCH_HEROES.concat(WAVE2_HEROES, WAVE3_HEROES);
const NEW_NATIONS: NationId[] = ['thailand', 'vietnam', 'turkey', 'britain'];

// The heroes players can see and earn now. A hero somebody already owns always keeps working.
function heroesOn(flags: ExpansionFlags | undefined): HeroDefinition[] {
  return LAUNCH_HEROES.concat(flags && flags.roster50 ? WAVE2_HEROES : [], flags && flags.nations4 ? WAVE3_HEROES : []);
}

function heroesFor(state: KingdomState): HeroDefinition[] {
  return heroesOn((state as any).expansionFlags as ExpansionFlags | undefined);
}

function nationsOn(flags: ExpansionFlags | undefined): NationId[] {
  return flags && flags.nations4 ? VALID_NATIONS.concat(NEW_NATIONS) : VALID_NATIONS.slice();
}

function heroReleased(state: KingdomState, id: string): boolean {
  return heroesFor(state).some((h) => h.id === id);
}
