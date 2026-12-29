# Sailors of the World: Detailed manual

All rules and numbers of the game. If you just want to start playing, read the [quick start](README.md) first.

**Contents**

1. [Words and measures](#1-words-and-measures)
2. [Setting up a game](#2-setting-up-a-game)
3. [Winning](#3-winning)
4. [What happens in a turn](#4-what-happens-in-a-turn)
5. [Goods](#5-goods)
6. [All prices](#6-all-prices)
7. [Land and borders](#7-land-and-borders)
8. [Workers, homes and workshops](#8-workers-homes-and-workshops)
9. [What each workshop brings](#9-what-each-workshop-brings)
10. [Towns, cities and refineries](#10-towns-cities-and-refineries)
11. [Town buildings](#11-town-buildings)
12. [Storage](#12-storage)
13. [Roads and deliveries](#13-roads-and-deliveries)
14. [Happiness](#14-happiness)
15. [Loyalty: offense and defense](#15-loyalty-offense-and-defense)
16. [Riders](#16-riders)
17. [Harbors, ships and new islands](#17-harbors-ships-and-new-islands)
18. [Lighthouses](#18-lighthouses)
19. [Merchant ships](#19-merchant-ships)
20. [Fights and pirates](#20-fights-and-pirates)
21. [Seasons](#21-seasons)
22. [Bad weather](#22-bad-weather)
23. [Tornados and the deep sea](#23-tornados-and-the-deep-sea)
24. [Damage and repair](#24-damage-and-repair)
25. [Removing things](#25-removing-things)

## 1. Words and measures

- **Square:** the map is made of small squares. All distances here are in squares. The lens **Grid** shows them. Most distances are rounded.
- **Turn:** one player's turn. **Round:** every player has had one turn.
- **Settlement:** a town or a city.
- **Workshop:** a place out on the land or on the shore where one worker brings in raw goods.
- **Refinery:** a building in a town where one worker turns raw goods into refined goods.
- **Continent:** all land that is joined by shallow water. Your towns on one continent share their goods. The **deep sea** (10 or more squares from any land, where the water is dark) separates continents.

## 2. Setting up a game

### The start screen

| Setting | Choices |
|---|---|
| One computer or WiFi | All take turns at one computer, or everybody plays at their own (see [Playing over WiFi](#playing-over-wifi)) |
| Players | 1 to 4, added and removed with + and −, see [Playing alone](#playing-alone). Each has a name and one of 7 colors |
| Map | Islands, Continent or Mixed |
| Islands | few to many |
| Water in the land | little to much |
| Mountainous | little to much |
| High plateaus | none to many |
| Points to win | 3 to 20, normally 10 |
| Bad weather | easy to hard, see [How often](#how-often) |
| World number | The same number with the same settings always makes the same map. The dice picks another one |

Point at the name of a setting to read what it does.

The small map shows the heights: yellow land is low, red land is high, and the lines join places of the same height. Flags mark the islands that count as new islands. Below the map are **Continue the last game**, **Open a saved game** and the links **How to play** and **Map maker**. The first two only show up when there is a game to open.

### Playing alone

Press − until only one player is left. The rules are the same as with several players, also the [light fog](#light-fog-on-the-main-island) and the unexplored sea, with these differences:

- When you end your turn, the next round starts right away.
- You can only win with points, see [section 3](#3-winning). The longest road gives its 2 points, too.
- There are no rivals, so nothing can be taken over. Watchtowers and fortresses can be built, but their defense has no use. Offense still makes your ships stronger against pirates.
- Over WiFi you need at least 2 players.

### The menu in the game

Open it with **Menu** at the top right, or with Esc when nothing is selected. If something is selected, Esc clears the selection first. This is the menu for a game at one computer:

| Button | What it does |
|---|---|
| Back to the game | Closes the menu, like Esc |
| Save game | Saves under a name of up to 40 letters, or replaces a saved game |
| Open a saved game | Lists all saved games with round, players and time. The × deletes one |
| Graphics | High, Balanced (the normal choice) or Fast. It changes at once and is remembered |
| Language | English or German (Deutsch). It changes at once and is remembered. You can also choose it at the top right of the start screen. The first time, the game takes the language of your browser |
| Main menu | Goes back to the start screen. The game is kept as the last game |

### Moving the map

| What | How |
|---|---|
| Move | Drag the map, or hold the arrow keys. Two keys together move it diagonally, and it goes faster when you are zoomed out |
| Turn and tilt | Shift + drag: left and right turn the map, up and down tilt it |
| Zoom | Scroll |

The arrow keys do nothing while a window covers the map. If you have just used a slider or a text field, click the map first.

### Marks on the map

They have the same colors for every kingdom:

- **White:** places and ways for your workers, riders and ships, and whatever you have selected.
- **Light green:** something can be built here.
- **Red:** not possible.

### Saved games at one computer

- The running game saves itself, and **Continue the last game** opens it.
- When you start or open another game, the one you played before is kept as **Left without saving**, unless it is already saved just like that. The last **5** of these are kept. A game in which the first towns and roads are not finished yet is not kept.
- Saved games belong to one browser and one address. Games from the website and games from `start.command` don't see each other. If you clear the browser's data, they are gone.

### Playing over WiFi

One computer is the **host**. It runs the game with `start.command` (Mac or Linux) and shows the address that the others open in their browser. The website can't be the host.

- **Setting up:** 2 to 4 players. Everybody picks their own name and color. Only the host chooses the map and the rules, removes players and starts the game.
- **What you see:** your own kingdom, all the time. Your goods, messages and explored land are only shown to you. You can look around while others play, and you see their moves where nothing hides them (see [Light fog on the main island](#light-fog-on-the-main-island)).
- **Away:** whoever has no connection for about **6 seconds** counts as away. If it is their turn, the host can press **Play for** and their name. If the host is away too, another player can do it.
- **Coming back:** open the address again and press **That's me** beside your name.
- **Menu:** Graphics, Language (everybody plays in their own), **Leave the game** (the others can go on, and you can come back) and, for the host, **End the game** for everybody.
- **Saving:** once the first towns stand, the game is saved after every move, in the folder `multiplayer/saved` on the host's computer. The latest **10** games are kept, and the host opens them with **Open a saved game** on the start screen while **WiFi** is chosen. Whoever isn't there yet can join later.
- Nothing goes over the internet. The host's window must stay open while you play.

### The first steps

1. Each player places **one town** on the main island. It comes with 2 workers, each with a home, and a silo. As long as such a place is left, the town must have at least 9 usable squares each of forest, hills and corn land inside its border.
2. Each player builds **2 free roads**, each up to 8 squares long.
3. Everybody gets the starting goods: **50 bread, 40 wood and 10 bricks**, and 10 raw goods for every kind of land inside the border of the town.

The land of the main island is known to everybody. Once all first towns and roads stand, a [light fog](#light-fog-on-the-main-island) hides what others do there. The rest of the world is unexplored, and every player explores it on their own.

## 3. Winning

There are two ways to win, checked during your own turn:

- **Points:** reach the points to win (normally 10) **and** have a town or city across the deep sea. On the Continent map, or if no island lies across the deep sea, the points alone are enough.
- **Conquest:** hold two thirds (rounded up) of all towns and cities that other players founded. This needs at least 2 players.

| What | Points |
|---|---|
| Town | 1 |
| City | 2 |
| Each new land across the deep sea where you have a settlement | 2 |
| Longest road | 2 |

- A group of islands without deep sea between them counts as one new land.
- The **longest road** must be at least about 40 squares long without a break. To take it over, yours must be more than 4 squares longer.
- After a win, everybody can go on playing. The same player can't win again, but the others can.

## 4. What happens in a turn

At the **start of your turn**, this happens by itself, in this order:

1. Your riders and ships with a stored way move on.
2. Harbors and lighthouses are built further, and workers travel or build their workshops.
3. Borders grow.
4. Bad weather may strike, and it damages what it reaches.
5. Goods roll along the roads, and those that reach a town are stored. What doesn't fit spoils.
6. Refineries work.
7. Your people get food, pottery and firewood (from round 2 on).
8. Workers of very unhappy towns may leave.
9. Buildings in your towns are built further.

Once per **round**, before the first player's turn: loyalty pushes borders, the season moves on, and tornados, merchant ships and pirates move.

Then you build, trade, move and manage your workers in any order, as often as you can pay for it. You can undo everything until you end your turn, except fights, moves that explored something new or lifted the light fog, and building that brought something of a rival to light.

## 5. Goods

Raw goods come from the land and the sea. Refineries turn them into refined goods, one for one.

| Raw good | From | Worker | Refinery | Refined good | Used for |
|---|---|---|---|---|---|
| Wood | Forest | Woodcutter | Sawmill | Timber | Cities, homes in cities, large buildings |
| Wood | Forest | Woodcutter | Firewood maker | Firewood | Keeping people warm in winter |
| Bricks | Hills | Brickmaker | Kiln | Pottery | Cities, homes in cities, large buildings, luxury for people in cities |
| Milk | Pasture | Cowherd | Dairy | Cheese | Food, riders, cities |
| Corn | Corn land | Farmer | Bakery | Bread | Food, riders, some buildings |
| Stone | Foot of the mountains | Miner | Crystal workshop | Crystal | Offense, winning over workers and towns, large buildings |
| Fish | Sea and lakes | Fisher | Fish market | Smoked fish | Food, market hall |

## 6. All prices

| What | Price | Time |
|---|---|---|
| Road, per 3 squares | 10 wood | at once |
| Bridge, per river square | 10 wood, on top of the road | at once |
| Stone road, per 4 squares | 10 stone | at once |
| Stone bridge | 20 stone for the whole bridge | at once |
| Town | 30 wood, 20 bricks, 20 corn | at once |
| City (upgrade of a town) | 30 stone, 30 timber, 30 pottery, 10 cheese | at once |
| Home for one worker in a town | 10 wood, 10 bricks | at once |
| Home for one worker in a city | 10 timber, 10 bricks, 10 pottery | at once |
| Workshop | free | travel + 2 turns |
| Refinery, any kind | 10 wood, 20 bricks | 2 turns |
| Harbor | 30 wood, 20 bricks | 2 turns |
| Ship | 30 wood, 10 bricks | at once |
| Lighthouse | 30 wood, 30 timber, 60 bricks, 30 stone, 20 crystals | 2 turns |
| Rider | 20 bread, 10 cheese | at once |
| New fishing boat after one sank | 20 wood, 10 stone | at once |

Town buildings are listed in [section 11](#11-town-buildings), silos in [section 12](#12-storage) and repairs in [section 24](#24-damage-and-repair).

Goods are always paid from the continent where you build.

## 7. Land and borders

You can only use land inside your border, which has your color. Borders grow with the workers who live in the settlement, by at most one worker's step per turn:

| Settlement | How far the border reaches |
|---|---|
| Town with 1 worker | about 9 squares |
| Town with 2 workers (the start) | about 10½ squares |
| Town with 4 or more workers | about 13 squares |
| City with 8 or more workers | about 19 squares |

- **First come, first served:** borders only grow over free land and never cross. Only loyalty can push a rival's border back, see [section 15](#15-loyalty-offense-and-defense).
- Borders stop at the sea. Your borders that touch become one region.
- **Fertile land:** about a fifth of all land. It brings twice as much. The lens **Yields** shows it.
- **Building ground:** towns, homes and workshops need gentle ground. Mines stand only at the foot of the mountains. Roads can cross hills and gentle mountains, but not cliffs or very steep slopes. The lens **Slope** shows where nothing can be built.
- **Rivers:** only roads can cross them, with a bridge.
- **Forest near towns:** trees within about 3 squares of a settlement are cut down and give no wood.

### Light fog on the main island

Until every player has placed their first town and roads, the whole main island is in plain sight. After that, a light, darker fog lies over it and its coast.

- **You still see** the land itself: forest, hills, rivers, mountains and the shore.
- **Hidden** are the towns, workshops, fields, roads, borders, people and ships of others, the weather there, and also pirates, tornados and merchant ships, even one that heads for your own harbor.
- **Everybody always sees** the points, the number of workers and the longest road. A tornado that your own lighthouse warns about shows too.

| What clears the fog | How far | How long |
|---|---|---|
| Your own land | 1 square past the border | always |
| Your own roads | 1 square on each side | always |
| Riders and traveling workers | about 5 squares | as long as they are there |
| The way your riders took | about 5 squares | until your next turn begins |
| Ships, and the way they took | about 18 squares on water, 5 on land | the ship as long as it is there, its way until your next turn begins |
| Finished harbors | about 18 squares on water, 5 on land | always |
| Finished lighthouses | 64 squares on water, 5 on land | always |

- Then the fog closes again. A rider who stays keeps their surroundings clear.
- A rival's town shows as soon as any part of it is in sight.
- **Roads through the fog:** you can build them, also up to a rival's town. If something hidden is in the way, the road ends in front of it, and you only pay for what was built.
- **Other buildings:** towns, workshops, harbors and lighthouses can't stand too close to something hidden. The game then tells you so. Send a rider to look.
- The lens **Kingdoms** only shows the borders you see now.

**Messages:** what happens in a place you can't see now isn't reported, such as bad weather or a sunken ship of somebody else. When you share one computer, you must still see the place when your turn begins. You are always told:

- whatever happens to your own towns, people, ships and boats
- that a merchant ship is on its way to your harbor, that it has landed, that it is frozen in, or that it turned around before winter
- warnings of your own lighthouses
- about the seasons

Unexplored sea and other islands are different: what you have explored there stays in sight.

## 8. Workers, homes and workshops

### New workers

- Every worker lives in a home. A new home brings a new worker at once. The price is in [section 6](#6-all-prices).
- A home covers 2 squares beside the town. Each story houses one worker: up to **2 stories in a town and 3 in a city**.
- A town has room for **6 workers**, a city for **12**.
- If a worker is lost, the home stays empty, and the next worker moves in for free.
- Nobody moves into a town with a happiness of −4 or less.
- Every new town brings 1 worker, and so does the upgrade to a city, if there is room.

### Workshops

- Send a free worker to a spot inside your borders **beside one of your roads** (within about 1½ squares). The land decides the trade.
- The worker travels at the start of your turns, and then builds for 2 turns. The workshop itself is free.
- Workshops stand at least 3 squares apart and at least 3 squares from the middle of a town.
- **Pause** stops the work, but worker and workshop stay. **Send home** frees the worker, and the workshop is taken down. **Move elsewhere** means building again.

### Travel per turn, in squares

| Ground | Worker | Rider |
|---|---|---|
| Open land | 8 | 16 |
| Your dirt road | 16 | 32 |
| Your stone road | 32 | 64 |
| Mountains | 4 | 8 |
| River without your bridge | 2 | 4 |
| Shallow water between islands, by boat | 8 | 16 |

Workers and riders may cross the land of rivals.

## 9. What each workshop brings

These are the usual amounts per turn. Happiness and seasons change them. Parts of a good are kept for the next turn.

| Workshop | Per turn |
|---|---|
| Brickmaker, miner | 10, on fertile land 20 |
| Farmer, cowherd | 10 for every 6 squares of the right land, fertile squares count double |
| Woodcutter | up to 40, depends on the trees in the circle |
| Fisher | up to 24 in rich waters, up to 12 elsewhere, depends on the fish in the circle |

### Fields and pastures

- A new farm takes 4 squares by itself. With **Adjust field** or **Adjust pasture** you outline up to **9 squares**, for free and as often as you like.
- The squares must be in one piece that touches the house, and within about 5½ squares of it.
- A full field brings 15 goods per turn, or 30 if all of it is fertile.
- Squares on the wrong kind of land are allowed, but bring nothing.

### Woodcutters

- A woodcutter works in a circle of 13 squares. You can move the circle for free, up to 8 squares from the hut. At that distance it brings half as much.
- A square holds up to 30 wood in thick forest and less in thin forest. Fertile forest is the thickest.
- With half of the wood left, the woodcutter brings half as much.
- A square grows back **7 rounds** after wood was last cut there.

### Fishers

- A fishing house stands on a beach. It must be right beside one of your roads.
- **At a lake** you need no harbor: with a road along your piece of the shore, a fisher can start at once. Every lake has a rich fishing ground in its middle.
- **At sea** you need one of your finished harbors there.
- At first the boat fishes within about 10 squares, at sea in your own waters. You can move the circle up to 32 squares away by water, where it brings half as much. It may lie outside your waters, but not in those of a rival.
- Fishing boats keep about 3 squares apart.
- The fish get fewer where a boat works. Empty water fills up again within **7 rounds**, but only while nobody fishes there.
- **Ring the bell** calls the boat home, at sea and on lakes. It is safe there, but brings no fish until you release it.
- High waves and tornados never reach lakes. But lakes freeze, and a boat that is still out then gets [stuck in the ice](#ice), as at sea.

## 10. Towns, cities and refineries

### Founding a town

- It must stand inside your border, on one of your roads and at least 8 squares from any other settlement. If a piece of road is missing, it is built and paid with the town.
- The first town on another island needs no border and no road, but a ship of yours within 6 squares. The ship carries the goods for the town. On a continent where you already have a town, your stored goods can pay.

### Town and city

| | Town | City |
|---|---|---|
| Points | 1 | 2 |
| Workers | 6 | 12 |
| Places for refineries and buildings | 6 | 12 |
| Stories per home | 2 | 3 |
| Silos | 1 | 2 |
| Large buildings, second stories | no | yes |
| Defense against being turned | normal | double |
| People want pottery | no | yes |

### Refineries

- Each needs 1 worker, who can come from any of your towns on the continent.
- It turns up to **20 raw goods into 20 refined goods** per turn. Happiness and schools change that.
- The sawmill and the bakery cover 2 squares, all others 1.
- Pause a refinery to save raw goods for building.

## 11. Town buildings

They need no worker, except for a well or fountain that is to fight fires (see below). Each takes one of the places of the town, and 2 turns to build. You can build the same kind several times, and the effects add up. A damaged building has no effect until it is repaired.

### In towns and cities

| Building | Squares | Price | Effect |
|---|---|---|---|
| Small statue | 1 × 2 | 20 bricks, 10 wood, 20 stone | +1 offense |
| Small park | 2 × 2 | 20 wood, 10 bricks, 10 bread | +1 happiness |
| Market | 2 × 2 | 30 wood, 20 bricks, 10 bread | Merchants come 1.5 times as often |
| Well | 1 × 1 | 20 bricks, 10 wood, 10 stone | No fire damage within 2 squares. A worker puts out 2 × 2 squares of fire, up to 8 squares away |
| Watchtower | 1 × 1 | 20 wood, 20 bricks, 20 stone | +1 defense |
| School | 1 × 2 | 30 bricks, 20 wood, 10 bread | +10% efficiency for the refineries of this town |

### Only in cities

| Building | Squares | Price | Effect |
|---|---|---|---|
| Large statue | 2 × 2 | 30 pottery, 20 timber, 10 crystals | +2 offense |
| Large park | 3 × 3 | 30 timber, 30 pottery, 10 cheese | +2 happiness |
| Market hall | 2 × 3 | 40 timber, 30 pottery, 20 smoked fish | Merchants come 2 times as often |
| Fountain | 2 × 2 | 40 pottery, 10 timber, 10 crystals | No fire damage within 4 squares. A worker puts out 3 × 3 squares of fire, up to 10 squares away |
| Fortress | 2 × 2 | 40 timber, 30 pottery, 40 stone | +2 defense |
| University | 2 × 3 | 40 pottery, 40 timber, 20 crystals | +20% efficiency for the refineries of this city |
| Theater | 2 × 2 | 30 pottery, 40 timber, 10 crystals | +2 happiness |

### Fighting fires

A well or fountain needs **1 worker** to put out a forest fire. The small protection right around it works without one.

1. Click the town, open **Buildings** and choose **Send a free worker**. Somebody who rests in this town is there at once, everybody else walks. If nobody is free, send a worker home from another job first.
2. Click the **target button** and then the squares to put out, inside the circle around the well or fountain. You can choose other squares at any time.
3. At the end of your turn, before the fire spreads, the firefighter walks there with the water, puts out the squares and walks back for more. Then you choose the next squares.

- Firefighters walk as fast as all workers: 8 squares per turn, 16 on a road, 32 on a stone road. What is left of the turn after putting out a fire is used for the way back.
- They put out one area per walk, and at most one per turn. If nothing burns there yet, they wait beside it with the water.
- Squares that were put out keep their trees and don't catch this fire again.
- Firefighters never burn. When the fire is over they walk back and stay at the well until you send them home.
- **Be early:** a new fire is only 3 × 3 squares. A fountain with a worker already there can often stop it at once. A well only slows it down.

Markets and market halls only help if you have a harbor at the sea on the same continent.

### A second story

In a city, some buildings can get a second story. It **doubles the effect**, takes no more room and 2 turns to build, and the building goes on working meanwhile.

| Building | Price of the second story |
|---|---|
| Market | 30 timber, 20 pottery, 10 bread, 10 crystals |
| Watchtower | 20 timber, 20 pottery, 20 stone, 10 crystals |
| School | 30 pottery, 20 timber, 10 bread, 10 crystals |
| Market hall | 40 timber, 30 pottery, 20 smoked fish, 10 crystals |
| Fortress | 40 timber, 30 pottery, 40 stone, 10 crystals |
| University | 40 pottery, 40 timber, 30 crystals |
| Theater | 30 pottery, 40 timber, 20 crystals |

## 12. Storage

- Raw and refined goods count together, and all your silos on a continent share their room.
- Every town comes with a level 1 silo. A silo has 4 levels, with room for **100 goods per level**. The silo of your first town holds 50 more at every level.

| Silo | Price |
|---|---|
| Level 2 | 30 wood |
| Level 3 | 60 wood, 30 stone |
| Level 4 | 90 wood, 60 stone |
| Second silo of a city, level 1 | 30 wood, takes 2 turns |
| Second silo, level 2 | 60 wood, 30 stone |
| Second silo, level 3 | 90 wood, 60 stone |
| Second silo, level 4 | 120 wood, 90 stone |

Higher levels are ready at once.

**Full storage:** what doesn't fit spoils at the start of your turn. The good you have most of spoils first. Under **Statistics** you can choose goods to keep at all cost. They spoil last, and food last of all. The goods card warns you one turn ahead.

## 13. Roads and deliveries

- Roads are paid in packs of 3 squares. Squares you don't use are a voucher for your next road, anywhere.
- If you start a turn with less than 10 wood and without a working woodcutter, your voucher is filled up to 3 squares, so that you can reach a forest.
- Roads of different players may cross. A road can't pass closer than 3 squares to a rival's town.
- **Deliveries:** goods roll along your roads to the town they reach first, and count only once they arrive. They roll **4 squares per turn on dirt** and **8 on stone**.
- **Stone road:** click a place on your road, and it is paved from there to town. Unused squares are a voucher here, too. A bridge is paved as a whole.

## 14. Happiness

Happiness goes from **−10 to +10**. It shows how people feel right now and doesn't add up over the turns: it is the sum of this table.

### What changes happiness

| What | Happiness |
|---|---|
| No food at all | −3 |
| Only part of the food | the missing share of −3, for example −1.5 with half of it |
| Exactly enough food | 0 |
| More food than needed | +0.5 for each time the need on top, at most +1 (three times the need) |
| Small park | +1 |
| Large park | +2 |
| Theater | +2, with a second story +4 |
| No pottery (only in cities) | −1, with a part of it less |
| No firewood (only in winter) | −3, with a part of it less |
| Any building, workshop, harbor or lighthouse of the town is damaged | −1 in all |
| Distance to your capital, for every full 10 squares | −0.1 |

Your **capital** is the first town you founded. If you lose it, your oldest town takes its place. The distance is a straight line, also across the sea.

### What people need per turn

| Good | How much |
|---|---|
| Bread | 2 for every worker |
| or cheese or smoked fish | 1 for every worker |
| Pottery, in cities | 2 for every worker |
| Firewood in winter, where snow lies | 4 for every worker |
| Firewood in winter, below the snow | 2 for every worker |

- **At least half of the people must be fed with bread.** Cheese and smoked fish can only feed the other half.
- You set with sliders how much each town may take per turn: up to 30 of each good and up to 50 firewood.
- People only take what helps them. The rest stays in storage. If there isn't enough, older towns come first.

### What happiness does

Every worker has an **efficiency**. It is 100% at a happiness of 0, and it rises and falls with the happiness of the town where they live.

| Effect | For each point above 0 | For each point below 0 |
|---|---|---|
| Efficiency of everybody who lives in the town | +10% | −20%, down to 10% |
| Offense and defense of the town | +50% | −50%, down to 0 |

- What counts for a worker is the town where they live, wherever they work. With 150%, a workshop brings one and a half times as much.
- A refinery adds the schools of its own town: +10% for a school, +20% for one with a second story and +20% for a university. Together the efficiency is at most 200%.
- At a happiness of **−4 or less for 3 turns in a row, one worker leaves** the town, and then the count starts again. The last worker always stays.

## 15. Loyalty: offense and defense

Every town has two values:

- **Offense** is what its riders bring to turn a rival's town. It also pushes borders and makes your ships stronger.
- **Defense** is what rivals have to beat.

| Source | Offense | Defense |
|---|---|---|
| By itself | 0 | 1 |
| Every 10 crystals given to the town, for good | +1 | |
| Small statue, large statue | +1, +2 | |
| Watchtower, fortress | | +1, +2 (doubled with a second story) |

Happiness then makes both 50% larger for each point above 0, or smaller for each point below 0. A town with a defense of 1 and a happiness of 2 has a defense of 2.

In your own turn, riders and ships use the lower happiness of the start of the turn and now, so a gift at the last moment doesn't help an attack.

**Borders:** once per round, where two kingdoms touch, your border moves forward one square if your offense there is higher than the rival's defense, and by more than the other way round. It moves up to 3 squares past the old border, and never over buildings, roads or fields that are in use. Lost land can be won back in the same way.

## 16. Riders

Riders can go to any place on land, also into the fog, and explore about 5 squares around them. They set off at once. What is left of a longer way goes on at the start of your next turns, until you cancel it. On the main island they also lift the [light fog](#light-fog-on-the-main-island), so you can use them to look at what your rivals do.

### Turning a town

1. Send riders to the gate of a rival's town.
2. The owner has **one turn** to react.
3. In your next turn, your riders bring the offense of the towns that sent them. Every town counts once, however many riders it sent. You can add crystals, 10 for each point that is missing.
4. If the sum is **higher than the defense** of the town, it is yours, with its people, buildings and land. For a city, the defense counts double.

A player's last town can't be turned. A turned town starts with a happiness of 0 and an offense from only the crystals you added and its statues.

### Winning over a worker

1. Send a rider to the workshop of a rival's worker. The owner has one turn to react.
2. In your next turn, pay crystals: **10 times the defense of the worker's town (rounded down), plus 10**.
3. The worker leaves for one of your towns on the same continent. They need a home there, which you pay as usual, unless one stands empty.

## 17. Harbors, ships and new islands

### Harbors

- A harbor stands on a flat beach inside your border, at the end of one of your roads. A missing piece of road is built with it. It can't stand on a cliff.
- Harbors are at least about 7 squares apart.
- A finished harbor claims the free sea about **11 squares** around its jetty. Everybody may sail there, but only you may fish.

**On a lake:**

- A harbor on a lake has the same price and needs the same kind of place. Only very small ponds have no room for one.
- Ships built there can't leave the lake.
- Merchants and pirates never get there, and neither do high waves and tornados. In winter the lake freezes like the coast.
- It claims no water. Lakes belong to nobody, and everybody with a piece of the shore can fish and build a harbor there.

### Ships

| | |
|---|---|
| Built at | a finished harbor that isn't damaged or flooded |
| Way per turn | 14 squares |
| Cargo | 200 goods |
| Sight | about 18 squares |
| Health | 100% |

- Ships load and unload within 6 squares of your harbors and settlements. Goods can only be unloaded where there is room for them.
- They set off at once. What is left of a longer way goes on at the start of your next turns.
- Rocks block the way.

### Settling new land

1. Load 30 wood, 20 bricks and 20 corn onto a ship (**Load goods for a town**).
2. Sail across the deep sea to another coast.
3. Choose **Found a town here**. The rest of the cargo is unloaded, as far as it fits.

Every continent has its own storage. Between continents, goods travel only by ship. Workers and riders cross shallow water by themselves, but not the deep sea.

## 18. Lighthouses

- A lighthouse stands on a beach at the end of a road, or on a cliff with a road within about 2 squares.
- Once finished, it explores everything within **64 squares**. In the [light fog](#light-fog-on-the-main-island) of the main island, it mostly clears the water.
- It warns you **one turn ahead** of high waves and tornados within **32 squares**. Without it, you don't see where a tornado goes next.

## 19. Merchant ships

- Foreign ships visit finished harbors at the sea. In each round, the chance that a new one sets out is one third for each harbor without a merchant. Markets make it higher.
- Harbors without a visit for a long time are more likely to get the next one.
- The ship sails for about 3 rounds and stays for 2.
- It gives **20 pieces** of a good you have little of, for one of two goods you have plenty of. Only the owner of the harbor can trade, up to **3 times** per visit.
- It asks for one and a half times what it gives, and a refined good counts as two raw ones:

| It gives | It wants |
|---|---|
| 20 raw goods | 30 raw goods or 20 refined goods |
| 20 refined goods | 60 raw goods or 30 refined goods |

- Tornados can sink them, and high waves hold them up.

**In winter:**

- No merchant lands in winter, and none sets out in the last 3 rounds of fall. If one is late because of high waves and winter begins, it turns around, and you are told.
- A merchant in your harbor stays while the water at the end of the jetty is frozen, and you can still trade with it, up to the usual 3 times. Most harbors freeze in the first round of winter, a few only in the second.
- Its stay doesn't count down in the ice, so it leaves in the second round of spring at the earliest.

## 20. Fights and pirates

### Fights

- Once per turn, each ship can attack a rival's ship or a pirate within 4 squares. Ships at their own harbor or settlement are safe.
- **Strength** is the health of the ship, plus 10% for each point of the average offense of your towns, up to 50%.
- The chance to win is your strength divided by both strengths together, but always between 10% and 90%. The game shows it before you attack.
- The loser sinks. The winner takes the cargo, as far as it fits, and loses 50% health against a ship in full health, less against a weaker one.

### Pirates

- From **round 12** on, up to 2 pirate ships are at sea. As long as there are fewer, a new one comes with a chance of 1 in 4 per round.
- They sail about 10 squares per round and go after ships within 16 squares.
- A raid costs a ship **25% health and a third of its cargo**.
- They stay at least 8 squares away from finished harbors.
- Each has 30 goods from the start, plus what it has stolen. Sink it to get them.

## 21. Seasons

A year has 24 rounds: 6 each of spring, summer, fall and winter. The game starts in spring. The season is the same for everybody.

For testing, there is a **debug mode**: a small, faint checkbox in the lower right corner of the screen. While it is checked, a click on the season card changes the season at once, for all kingdoms. Over WiFi this works only in your own turn. The debug mode is off again whenever you open the game.

### Harvests

This is the share of the usual harvest. The temperature changes a little from game to game, and the harvest with it. Wood and bricks always bring as much as usual, and so does everything in spring and fall, except for corn under snow.

| Round of the season | Temperature | Corn | Milk | Stone | Fish |
|---|---|---|---|---|---|
| Spring | 1 to 24 °C | 100% | 100% | 100% | 100% |
| Summer 1 and 6 | 28 to 31 °C | 70 to 80% | 80 to 90% | 100% | 100% |
| Summer 2 and 5 | 35 to 38 °C | 45 to 75% | 65 to 85% | 100% | 100% |
| Summer 3 and 4 | 40 to 43 °C | 20 to 45% | 40 to 65% | 100% | 100% |
| Fall | 24 to 1 °C | 100% | 100% | 100% | 100% |
| Winter 1 and 6 | −4 to −7 °C | 20 to 25% | 20 to 25% | 30 to 35% | 50 to 55% |
| Winter 2 and 5 | −9 to −12 °C | 5 to 20% | 10 to 20% | 25 to 35% | 45 to 55% |
| Winter 3 and 4 | −12 to −15 °C | 5 to 10% | 5 to 15% | 25 to 30% | 45 to 50% |

### Snow

- **No corn grows under snow.** Each field square with snow on it brings nothing.
- Snow lies above a certain height. The line comes down in late fall, is lowest in winter and moves up again in spring. In summer only high mountains have snow.
- The lens **Height** shows the line of this turn in white and that of deep winter in violet.

### Firewood

In winter everybody needs firewood, see [section 14](#14-happiness). People take nothing before winter, so you can store it. A winter needs firewood in 6 turns.

This is what a town takes:

| Workers in the town | Per turn, below the snow | Whole winter | Per turn, in the snow | Whole winter |
|---|---|---|---|---|
| 2 | 4 | 24 | 8 | 48 |
| 4 | 8 | 48 | 16 | 96 |
| 6 | 12 | 72 | 24 | 144 |
| 8 | 16 | 96 | 32 | 192 |
| 10 | 20 | 120 | 40 | 240 |
| 12 | 24 | 144 | 48 | 288 |

### Ice

- In winter the water freezes from the shore outward: a third of the way to the deep sea in the first round, two thirds in the second, all of it in rounds 3 to 5, and half of it in round 6. Rivers and lakes freeze, too. The deep sea stays open.
- Workers and riders can cross the ice. Ships can't.
- A **ship or fishing boat caught in the ice is stuck, and sinks when the ice melts there**. Ships at their own harbor or settlement are safe, and so are fishing boats that the bell has called home. This is the same on lakes. The game warns you 2 rounds before the water freezes.
- Fishers whose boat is home fish on the ice.
- When the ice melts, everybody who still stands on it gets to the nearest shore.

## 22. Bad weather

### How often

At the start of **every player's turn**, the game picks one random spot among all land and waters that belong to somebody. The land there decides what may strike, and this is the chance that it does:

| Slider for bad weather | Chance per turn |
|---|---|
| Left end, easy | 3% |
| Middle, where it starts | 10% |
| Right end, hard | 20% |

The slider has 5 steps on each side of the middle. In the left half every step adds 1.4 percentage points, in the right half 2.

If somebody owns land beside a river, one quarter of these checks are for a flood instead.

The season then multiplies the chance:

| Weather | Spring | Summer | Fall | Winter |
|---|---|---|---|---|
| Blizzard | × 0.25 to 0.75 | × 0.2 to 0.3 | × 0.5 to 1.5 | × 1.6 to 2.4 |
| Forest fire | × 0.5 to 1.5 | × 1.5 to 4.1 | × 0.25 to 0.75 | never |
| Heavy rain | × 1 | × 0.5 | × 2 | never |
| Drought | never | × 1.2 to 3.2 | never | never |
| Sick cows | × 1 | × 1 | × 1 | never |
| Earthquake | × 1 | × 1 | × 1 | × 1, but only 1 in 4 times on hills |
| High waves | × 0.5 | × 0.5 | × 2 | never |
| Flood | × 2 | × 0.5 | × 2 | never |

Fires and droughts are most likely in the hottest rounds. In winter, blizzards can strike any land, not only mountains.

### What it does

Nothing is brought in from the struck squares while the weather lasts.

| Weather | Strikes | Reach | Lasts | Also |
|---|---|---|---|---|
| Blizzard | Mountains, in winter any land | 7 squares | 3 rounds | 1 in 3 chance that one miner there is lost, but never one of your last 2 workers |
| Forest fire | Forest | spreads | 4 rounds | See below |
| Heavy rain | Corn land | 5½ squares | 2 rounds | Damages farms |
| Drought | Corn land | 5½ squares | 3 rounds | |
| Sick cows | Pastures | 7 squares | 3 rounds | |
| Earthquake | Hills | 5 squares | 1 round | Damages workshops and town buildings |
| High waves | Sea and beach | see below | 2 rounds | See below |
| Flood | Land within 1 square of a river | 7 squares along the river | 2 rounds | Damages workshops and town buildings. Afterwards, fields and pastures there bring **twice as much for 4 rounds** |

Bad weather never takes goods from your storage.

**Forest fire:** it starts small and moves about 3 squares per round. Water and forest that was mostly cut or burnt stop it. It damages workshops and town buildings, unless a well or fountain is close by. A worker at a well or fountain can put it out, see [Fighting fires](#fighting-fires). Burnt squares grow back in 2 to 7 rounds, each at its own pace. Once a square is half grown, it can be cut again, but has less wood.

**High waves:** they roll in from the deep sea to a beach, one round after they form. A lighthouse nearby warns you.

- Ships in them lose **half of their cargo**, once, and **30% health per round**.
- Fishing boats in them sink.
- They damage workshops, harbors, lighthouses and town buildings on the beach.
- Cliffs stay dry. Ships at their own harbor or settlement are safe.

## 23. Tornados and the deep sea

| Slider for bad weather | Tornados at sea | In fall |
|---|---|---|
| Left end, easy | 1 | 2 |
| Middle, where it starts | 3 | 5 |
| Right end, hard | 5 | 8 |

In between, the number rises evenly and is rounded.

- Tornados move about 12 squares per round over the open sea and stay at least 8 squares away from land.
- A ship within 4 squares of their way loses **all its cargo and 70% health**, unless it lies at its own harbor or settlement. Fishing boats sink.
- **Deep sea:** a ship that ends its turn there loses **5% health**.
- A ship without any health left sinks.

## 24. Damage and repair

A damaged workshop brings nothing, a damaged building has no effect, and a damaged harbor builds no ships. The town is also 1 point less happy. A repair takes no time and costs half of the price.

| Damaged by | Workshops | Town buildings | Harbors and lighthouses |
|---|---|---|---|
| Earthquake, fire, flood | yes | yes | no |
| Heavy rain | yes | no | no |
| High waves | yes | yes | yes |

Homes, refineries and silos are never damaged.

| Repair | Price |
|---|---|
| Workshop | 10 wood, 10 bricks |
| Harbor | 15 wood, 10 bricks |
| Ship, to full health, at your own harbor | 15 wood, 5 bricks |
| Lighthouse | 15 wood, 15 timber, 30 bricks, 15 stone, 10 crystals |
| Small statue | 10 bricks, 5 wood, 10 stone |
| Large statue | 15 pottery, 10 timber, 5 crystals |
| Small park | 10 wood, 5 bricks, 5 bread |
| Large park | 15 timber, 15 pottery, 5 cheese |
| Market | 15 wood, 10 bricks, 5 bread |
| Market hall | 20 timber, 15 pottery, 10 smoked fish |
| Well | 10 bricks, 5 wood, 5 stone |
| Fountain | 20 pottery, 5 timber, 5 crystals |
| Watchtower | 10 wood, 10 bricks, 10 stone |
| Fortress | 20 timber, 15 pottery, 20 stone |
| School | 15 bricks, 10 wood, 5 bread |
| University | 20 pottery, 20 timber, 10 crystals |
| Theater | 15 pottery, 20 timber, 5 crystals |

## 25. Removing things

The **Bulldozer** removes what you have built. **Half of the price comes back**, for roads in whole packs of 3 squares.

- Upgrades go first, one per click: a second story, a silo level, the stone of a road.
- Roads go in stretches, up to the next crossing, town or workshop. A stretch of 3 squares or more brings back at least **10 wood**. Shorter pieces add up until they make 3 squares. Each free road of the start brings back 10 wood once, however short it is.
- A road that a workshop needs to send its goods to town can't be removed, not even if the workshop is damaged. Send its worker home first. If the goods have another way, the road can go.
- The worker of a workshop or refinery goes home and is free again.
- Removing a home sends one free worker away for good, unless the home is empty.
- A harbor can't be removed while your ships lie in it.
- Towns, cities and the silo levels they came with can't be removed.
