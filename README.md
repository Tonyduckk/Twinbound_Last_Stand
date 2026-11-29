# Twinbound: Last Stand

Twinbound: Last Stand is a two-player browser survival game. Fight waves of monsters, level up, and defeat the Golem together before time runs out.

## Run locally

Install Node.js and npm. The game was tested with Node.js 24. Open a terminal in the folder containing `package.json` and run these commands.

```sh
npm install
npm start
```

Open the game in your browser. The default port is 8000, which you can change with the `PORT` environment variable. [Open Twinbound locally](http://localhost:8000)

1. Select **Register** to create an account, then **Sign In** to open the Match Room.
2. One player selects **Create Room**. The other selects **Join Room** next to that room in the list.
3. Both players choose a character and select **Ready**. The shared round begins once both game screens have loaded.

To test both players on one computer, open two browser tabs and sign in with a different account in each tab. Each room holds two accounts.

Select **How to Play** on the home page or in the Match Room to open the in-game guide.

## Controls

| Control | Action |
| --- | --- |
| `↑`, `↓`, `←`, `→` | Move up, down, left, or right. Hold two adjacent arrows, such as `↑` + `→`, to move diagonally. |
| `Space` | Cast your character's active skill when it is ready. You can also click the **Space** button on your player card. |
| `1`, `2`, `3` | Choose the left, middle, or right upgrade card when the cards appear. You can also click a card. |
| `G` | Turn God Mode on or off for your character. |

Basic attacks happen automatically. The **Mute music** button controls music in both the lobby and the match.

## How to play

Each player starts with **five hearts**. The team has up to **3 minutes and 30 seconds** to defeat the Golem. The round ends in defeat if both players fall or the countdown reaches zero with the Golem still alive.

The camera follows your character, and the arrow beside your character points to your teammate. The minimap shows both players, stations, chests, and the Golem's location from the landing warning onward.

| Terrain | Effect |
| --- | --- |
| Ponds and rocks | Block movement for players and small monsters. |
| Mud | Reduces movement speed by 50% while a player or small monster is in it. |
| Cacti | Cost a player one heart on contact. |

### Loot and reviving your teammate

Every small monster gives the player who lands the killing blow **one point** and drops one item.

| Drop | Chance | Effect |
| --- | ---: | --- |
| Gem | 80% | Grants one character XP. |
| Heart | 15% | Restores one heart to an injured player. |
| Revive token | 5% | Lets the holder revive a downed teammate. Each player can carry one token. |

To revive your teammate, carry a token and stay within **50 pixels** of them for **1.5 seconds**. The progress ring fills while you are in range. A successful revive consumes the token and restores your teammate to full health.

### Progression and upgrades

- **Character Level** starts at Lv. 1 and caps at Lv. 10. To level up, gain **5 × your current character level** in XP. Lv. 1 to Lv. 2 takes 5 XP, and Lv. 9 to Lv. 10 takes 45 XP. Each level-up heals one heart up to your maximum and offers an upgrade choice.
- **Auto Attack Level** starts at Lv. 1. It increases damage and improves the attack for your character. You raise it by collecting a station or choosing an **Auto Attack** upgrade card.
- **Stations** are single-use pickups. The arena has four, and each raises the collecting player's Auto Attack Level by one.
- **Co-op chests** award one character level to each player. To open one, both players must be alive and stay inside its ring together for one second. The map has two chests.

Each character level-up offers two common cards and one special card. Choose one of the three.

| Upgrade | Type | Effect | Selection limit per round |
| --- | --- | --- | --- |
| Attack | Common | Adds 1 base damage. | 3 |
| Attack Rate | Common | Adds 20% of your base attack rate. | Repeatable |
| Move Speed | Common | Adds 15% of your base move speed. | Repeatable |
| Auto Attack | Special | Raises Auto Attack Level by one. | 4 |
| Max Health | Special | Adds one max heart and heals one heart. | 5 |

## Characters

Use `Space` to cast your active skill. The **15-second cooldown** starts when the skill ends. Each Auto Attack level adds one base damage. For Melee and Mage, it also shortens the base attack interval by 0.3 seconds down to a minimum of 0.4 seconds, before Attack Rate upgrades apply.

| Character | Starting auto attack | Auto Attack upgrade | Active skill |
| --- | --- | --- | --- |
| **Melee** | A 360° strike with a 150-pixel radius, repeated every 1.5 seconds. | Adds 25 pixels to the strike radius per level. | **Guard** grants five seconds of invulnerability. |
| **Mage** | Launches a fireball in the last direction you moved every 1.5 seconds. Each fireball travels up to 225 pixels. | Adds another fireball to the spread per level. | **Flame Ring** pushes small monsters inside or touching a ring with a 200-pixel radius up to 160 pixels outward. It briefly interrupts them and deals zero damage. Solid terrain can block the push. |
| **Laser** | Fires a continuous 256-pixel beam in a random direction. Each beam keeps its aim as you move. | Adds a beam in a new random direction per level. | **Blink** teleports you up to 220 pixels in your last movement direction and stops at the edge of a pond, rock, or the arena. |

## Monsters and the Golem

| Monster | Starting HP | Maximum spawn HP | Behavior |
| --- | ---: | ---: | --- |
| Goblin | 20 | 30 | Chases players and damages them at close range. |
| Bestial Lizard | 40 | 60 | Approaches more slowly and deals contact damage. |
| Occultist | 16 | 24 | Keeps its distance and fires projectiles. |
| Vile Witch | 24 | 36 | Marks the nearest living player's position with a lightning circle, even before the Golem arrives. Leave the circle before it resolves. |

Newly spawned monsters gain 4% of their starting HP for every 10 seconds elapsed, up to a 50% increase.

At **1:05 remaining**, a red ring marks the landing spot in the center of the arena. The stationary **500 HP Golem** arrives at **1:00 remaining**, and its health bar appears below the timer. Every two seconds, it selects a water zone, an eight-way projectile volley, or an aimed arm projectile. Watch the ground indicators and cast animations to dodge the attacks.

Landing the final hit on the Golem **doubles your individual score** and wins the round for the team.

## God Mode

God Mode grants invulnerability and adds to your current damage, movement speed, and attack rate. Each player can activate it independently during a match.

## Match results

The results screen ranks players by score, with equal scores sharing a rank. It also shows the outcome, elapsed time, how many times each player was revived, and both levels. On defeat, it shows whether the team was knocked out or time ran out.

- **Back to Match Room** keeps you with your teammate so you can change characters or ready up together again.
- **Return to Rooms** leaves the current room. Leaving during an active round cancels it for both players.

## Project structure

| Path | Responsibility |
| --- | --- |
| `game_server.js`, `game_sessions.js` | Express routes, Argon2 password hashing, and per-tab sign-in sessions. |
| `match_rooms.js` | Socket.IO lobby, character selection, ready state, and match start and finish. |
| `multiplayer_match.js`, `level_upgrades.js` | Server-side movement, combat, loot, reviving, and upgrade choices. |
| `boss_encounter.js`, `attack_geometry.js`, `match_map.js` | Boss and witch attacks, attack geometry, and arena layout. |
| `public/` | Sign-in, Match Room, game guide, and music. |
| `game/multiplayer.html`, `game/scripts/` | Multiplayer Canvas rendering, HUD, and input handling. |

The server stores account data and password hashes in `data/users.json`. The session timeout is ten minutes. Sign in again after a server restart.
