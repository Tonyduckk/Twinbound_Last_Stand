// Adapted from HW6e/game.js. Each Match Room owns one game instance.
const { WORLD, TERRAIN } = require("./match_map");

const GAME_DURATION = 60000;
const UPDATE_INTERVAL = 10;
const SKILL_TICK_INTERVAL = 100;
const MOVE_SPEED = 360;
const MONSTER_SPEED = 120;
const MOVE_DIRECTIONS = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]]; 
const EDGE_PADDING = 56;
const PLAYER_MAX_HP = 3;
const PLAYER_MAX_LEVEL = 10;
const XP_PER_LEVEL = 10;
const PLAYER_RADIUS = 18;
const MONSTER_RADIUS = 12;
const MONSTER_STOP_DISTANCE = PLAYER_RADIUS + MONSTER_RADIUS;
//const GEM_RADIUS = 10;
const MUD_SLOW_PERCENT = 20;
const MUD_SPEED_MULTIPLIER = 1 - MUD_SLOW_PERCENT / 100;
const FIREBALL_STEP = 18;

const SOLIDS = TERRAIN.filter(({ type }) => type === "pond" || type === "rock");
const MUD_PATCHES = TERRAIN.filter(({ type }) => type === "mud");
const CACTI = TERRAIN.filter(({ type }) => type === "cactus");
const STATIONS = TERRAIN.filter(({ type }) => type === "station");

function touches(x, y, radius, feature) {
    const dx = (x - feature.x) / (feature.radiusX + radius);
    const dy = (y - feature.y) / (feature.radiusY + radius);
    return dx * dx + dy * dy <= 1;
}

function isOnMud(entity) {
    return MUD_PATCHES.some((patch) => touches(entity.x, entity.y, 0, patch));
}

function xpForNextLevel(level) {
    return level < PLAYER_MAX_LEVEL ? level * XP_PER_LEVEL : 0;
}

function gainExperience(player) {
    const requiredXp = xpForNextLevel(player.characterLevel);
    if (requiredXp === 0) return;
    player.xp++;
    if (player.xp >= requiredXp) {
        player.xp -= requiredXp;
        player.characterLevel++;
    }
}

function moveEntity(entity, dx, dy, radius) {
    const multiplier = isOnMud(entity) ? MUD_SPEED_MULTIPLIER : 1;
    const x = Math.max(EDGE_PADDING, Math.min(WORLD.width - EDGE_PADDING, entity.x + dx * multiplier));
    if (!SOLIDS.some((solid) => touches(x, entity.y, radius, solid))) entity.x = x;

    // Diagonal monster movement can slide along a solid surface one axis at a time.
    const y = Math.max(EDGE_PADDING, Math.min(WORLD.height - EDGE_PADDING, entity.y + dy * multiplier));
    if (!SOLIDS.some((solid) => touches(entity.x, y, radius, solid))) entity.y = y;
}

function createMultiplayerMatch(lobbyPlayers, emit, onFinish) {
    const players = Object.fromEntries(lobbyPlayers.map((player, index) => [player.id, {
        name: player.name,
        character: player.character,
        x: WORLD.width / 2 - 30 + index * 60,
        y: WORLD.height / 2,
        score: 0,
        characterLevel: 1,
        xp: 0,
        hp: PLAYER_MAX_HP,
        touchingCactus: false,
        skillLevel: 1,
        direction: 0,
        lastDirection: 3,
        lastSkillTime: 0,
        skillActiveUntil: 0,
        skillType: player.character === "melee" ? "circle" 
				 : player.character === "cone" ? "fireball"
				 : player.character === "laser" ? "laserbeam"
				 : "circle",
        fireballs: [],
		laserActive: false,
		lastContactDamage: 0
    }]));
    let gems = [];
    //const monster = { hps: 15 };
	//const occultist = { x: 300, y: 300, hps: 10 };
	let monsters = [];
	let occultists = [];
	let bestiall_lizards = [];
	let lastSpawnTime = 0;
	//let occultistProjectile = null;
	let occultistProjectiles = [];
	const SAFETY_DISTANCE = 180;
	
    const availableStations = new Set(STATIONS);
    let timer = null;
    let gameStartTime = 0;
    let lastUpdate = 0;
    let nextSkillTick = 0;
    let timeLeft = GAME_DURATION / 1000;

    function randomizePosition(entity, radius) {
        do {
            entity.x = EDGE_PADDING + Math.random() * (WORLD.width - EDGE_PADDING * 2);
            entity.y = EDGE_PADDING + Math.random() * (WORLD.height - EDGE_PADDING * 2);
        } while (TERRAIN.some((feature) => touches(entity.x, entity.y, radius, feature)));
    }
	/*
    function randomMonster() {
        randomizePosition(monster, MONSTER_RADIUS);
        monster.hps = 15;
    }*/

    function snapshot(now) {
        const visiblePlayers = Object.fromEntries(Object.entries(players).map(([id, player]) => [id, {
            name: player.name,
            character: player.character,
            x: player.x,
            y: player.y,
            score: player.score,
            characterLevel: player.characterLevel,
            xp: player.xp,
            xpToNextLevel: xpForNextLevel(player.characterLevel),
            hp: player.hp,
            skillLevel: player.skillLevel,
            slowPercent: player.hp > 0 && isOnMud(player) ? MUD_SLOW_PERCENT : 0,
            direction: player.direction,
            skillType: player.skillType,
            skillActive: now < player.skillActiveUntil,
            fireballs: player.fireballs,
			laserActive: player.laserActive,
			laserAngle: player.laserAngle || 0
        }]));
        return { players: visiblePlayers, gems, monsters, occultists,
				 occultistProjectiles, bestiall_lizards,
				 stationIds: Array.from(availableStations, (station) => station.id)};
    }

    function move(playerId, direction) {
        if (timer === null || !Object.hasOwn(players, playerId) || players[playerId].hp === 0) return;
        if (!Number.isInteger(direction) || direction < 0 || direction >= MOVE_DIRECTIONS.length) return;
        players[playerId].direction = direction;
        if (direction !== 0) players[playerId].lastDirection = direction;
    }

    function movePlayers(distance) {
        for (const player of Object.values(players)) {
            if (player.hp === 0) continue;
            const [dx, dy] = MOVE_DIRECTIONS[player.direction];
            moveEntity(player, dx * distance, dy * distance, PLAYER_RADIUS);

            const touchingCactus = CACTI.some((cactus) => touches(player.x, player.y, PLAYER_RADIUS, cactus));
            if (touchingCactus && !player.touchingCactus) player.hp--;
            player.touchingCactus = touchingCactus;
            if (player.hp === 0) {
                player.direction = 0;
                player.skillActiveUntil = 0;
                player.fireballs = [];
				player.laserActive = false;
                continue;
            }

            for (const station of availableStations) {
                if (!touches(player.x, player.y, PLAYER_RADIUS, station)) continue;
                availableStations.delete(station);
                player.skillLevel++;
            }

            gems = gems.filter(gem => {
				if (Math.hypot(player.x - gem.x, player.y - gem.y) < 35) {
					gainExperience(player);
					return false;
				}
				return true;
			});
        }
    }
	
	function spawnMonster() {
		const roll = Math.random();
		let type, hps, speed;

		if (roll < 0.5) {
			type = "goblin";
			hps = 15;
			speed = MONSTER_SPEED;
		} else if (roll < 0.8) {
			type = "occultist";
			hps = 10;
			speed = MONSTER_SPEED;
		} else {
			type = "bestiallizard";
			hps = 40;
			speed = 70;
		}

		const entity = {
			x: 0, y: 0,
			hps,
			type,
			speed,
			lastAttack: 0
		};
		randomizePosition(entity, MONSTER_RADIUS);

		if (type === "goblin") monsters.push(entity);
		else if (type === "occultist") occultists.push(entity);
		else bestiall_lizards.push(entity);
	}
	/*
	function updateSpawning(now) {
		if (now - lastSpawnTime >= 2000) {
			lastSpawnTime = now;
			spawnMonster();
		}
	}*/
	function updateSpawning(now) {
		const elapsed = (now - gameStartTime) / 1000;
		const spawnInterval = Math.max(500, 2200 / Math.pow(1 + elapsed / 25, 1.4));

		if (now - lastSpawnTime >= spawnInterval) {
			lastSpawnTime = now;
			spawnMonster();
		}
	}

    function moveAllMonsters(elapsedSeconds) {
		for (const m of monsters) {
			let target;
			let distance = Infinity;
			for (const player of Object.values(players)) {
				if (player.hp === 0) continue;
				const d = Math.hypot(player.x - m.x, player.y - m.y);
				if (d < distance) {
					target = player;
					distance = d;
				}
			}
			if (!target || distance <= MONSTER_STOP_DISTANCE) continue;

			const step = Math.min(MONSTER_SPEED * elapsedSeconds, distance - MONSTER_STOP_DISTANCE);
			moveEntity(m,
				(target.x - m.x) * step / distance,
				(target.y - m.y) * step / distance,
				MONSTER_RADIUS);
		}

		for (const o of occultists) {
			let target;
			let distance = Infinity;
			for (const player of Object.values(players)) {
				if (player.hp === 0) continue;
				const d = Math.hypot(player.x - o.x, player.y - o.y);
				if (d < distance) {
					target = player;
					distance = d;
				}
			}
			if (!target) continue;

			if (distance > SAFETY_DISTANCE) {
				const step = Math.min(MONSTER_SPEED * elapsedSeconds, distance - SAFETY_DISTANCE);
				moveEntity(o,
					(target.x - o.x) * step / distance,
					(target.y - o.y) * step / distance,
					MONSTER_RADIUS);
			}
		}
		
		for (const l of bestiall_lizards) {
			let target;
			let distance = Infinity;
			for (const player of Object.values(players)) {
				if (player.hp === 0) continue;
				const d = Math.hypot(player.x - l.x, player.y - l.y);
				if (d < distance) {
					target = player;
					distance = d;
				}
			}
			if (!target || distance <= MONSTER_STOP_DISTANCE) continue;

			const step = Math.min(l.speed * elapsedSeconds, distance - MONSTER_STOP_DISTANCE);
			moveEntity(l,
				(target.x - l.x) * step / distance,
				(target.y - l.y) * step / distance,
				MONSTER_RADIUS);
		}
	}
	
	function updateContactDamage(now) {
		for (const player of Object.values(players)) {
			if (player.hp === 0) continue;

			for (const m of monsters) {
				if (Math.hypot(player.x - m.x, player.y - m.y) < 30) {
					if (now - player.lastContactDamage >= 1000) {
						player.hp--;
						player.lastContactDamage = now;
					}
					break;
				}
			}
			for (const l of bestiall_lizards) {
				if (Math.hypot(player.x - l.x, player.y - l.y) < 40) {
					if (now - player.lastContactDamage >= 1000) {
						player.hp--;
						player.lastContactDamage = now;
					}
					break;
				}
			}
		}
	}

	function updateOccultistAttacks(now) {
		for (const o of occultists) {
			if (now - o.lastAttack >= 3000) {
				o.lastAttack = now;

				let target;
				let distance = Infinity;
				for (const player of Object.values(players)) {
					if (player.hp === 0) continue;
					const d = Math.hypot(player.x - o.x, player.y - o.y);
					if (d < distance) {
						target = player;
						distance = d;
					}
				}

				if (target && distance > 0) {
					occultistProjectiles.push({
						x: o.x,
						y: o.y,
						startX: o.x,
						startY: o.y,
						dx: (target.x - o.x) / distance,
						dy: (target.y - o.y) / distance
					});
				}
			}
		}
		occultistProjectiles = occultistProjectiles.filter(proj => {
			proj.x += proj.dx * 3;
			proj.y += proj.dy * 3;

			for (const player of Object.values(players)) {
				if (player.hp > 0 && Math.hypot(player.x - proj.x, player.y - proj.y) < 25) {
					player.hp--;
					return false;
				}
			}
			const traveled = Math.hypot(proj.x - proj.startX, proj.y - proj.startY);
			return traveled < 300;
		});
	}
	
	function dropGem(x, y) {
		gems.push({ x, y, id: Date.now() + Math.random() });
	}

    function damageAllMonsters(player, x, y, range) {
		for (let i = monsters.length - 1; i >= 0; i--) {
			const m = monsters[i];
			if (Math.hypot(x - m.x, y - m.y) < range) {
				m.hps -= player.skillLevel;
				if (m.hps <= 0) {
					dropGem(m.x, m.y);
					player.score++;
					monsters.splice(i, 1);
				}
			}
		}

		for (let i = occultists.length - 1; i >= 0; i--) {
			const o = occultists[i];
			if (Math.hypot(x - o.x, y - o.y) < range) {
				o.hps -= player.skillLevel;
				if (o.hps <= 0) {
					dropGem(o.x, o.y);
					player.score++;
					occultists.splice(i, 1);
				}
			}
		}
		
		for (let i = bestiall_lizards.length - 1; i >= 0; i--) {
			const l = bestiall_lizards[i];
			if (Math.hypot(x - l.x, y - l.y) < range) {
				l.hps -= player.skillLevel;
				if (l.hps <= 0) {
					dropGem(l.x, l.y);
					player.score++;
					bestiall_lizards.splice(i, 1);
				}
			}
		}
	}

    function updateFireballs(player, now) {
        player.fireballs = player.fireballs.filter((fireball) => {
            fireball.x += fireball.dx * FIREBALL_STEP;
            fireball.y += fireball.dy * FIREBALL_STEP;
            fireball.distance += FIREBALL_STEP;

            damageAllMonsters(player, fireball.x, fireball.y, 60);
            return now - fireball.createdAt < 800 && fireball.distance < fireball.maxDistance;
        });
    }

    function updateSkills(now) {
        for (const player of Object.values(players)) {
            if (player.hp === 0) continue;
			
			if (player.skillType === "laserbeam" && !player.laserActive) {
				player.laserActive = true;
				player.laserAngle = Math.random() * Math.PI * 2;
			}
            if (now - player.lastSkillTime >= 2000) {
                player.lastSkillTime = now;
                if (player.skillType === "circle") {
                    player.skillActiveUntil = now + 1000;
                }else if (player.skillType === "fireball") {
					const [dx, dy] = MOVE_DIRECTIONS[player.lastDirection];
					player.fireballs.push({
						x: player.x, y: player.y, dx, dy,
						distance: 0, maxDistance: 150, createdAt: now
					});
				}
            }
			if (player.skillType === "laserbeam" && player.laserActive) {
				const angle = player.laserAngle;
				const beamLength = 256;
				const steps = 10;

				for (let i = 1; i <= steps; i++) {
					const dist = (beamLength / steps) * i;
					const laserX = player.x + Math.cos(angle) * dist;
					const laserY = player.y + Math.sin(angle) * dist;

					damageAllMonsters(player, laserX, laserY, 30);
				}
			}
			if (player.skillType === "circle" && now < player.skillActiveUntil) {
				damageAllMonsters(player, player.x, player.y, 75);
			}
            if (player.skillType === "fireball") updateFireballs(player, now);
        }
    }

    function stop() {
        clearInterval(timer);
        timer = null;
    }

    function finish(finalPlayers) {
        stop();
        emit("game_over", finalPlayers);
        onFinish();
    }

    function update() {
        const now = Date.now();
        const remaining = Math.max(0, Math.ceil((GAME_DURATION - (now - gameStartTime)) / 1000));
        if (remaining !== timeLeft) {
            timeLeft = remaining;
            emit("time_update", timeLeft);
        }
        if (timeLeft === 0) {
            finish(snapshot(now).players);
            return;
        }

        const elapsedSeconds = Math.min(now - lastUpdate, SKILL_TICK_INTERVAL) / 1000;
        lastUpdate = now;
        movePlayers(MOVE_SPEED * elapsedSeconds);
		updateSpawning(now);
		moveAllMonsters(elapsedSeconds);
		updateContactDamage(now);
		updateOccultistAttacks(now);
        //moveMonster(elapsedSeconds);
		//moveOccultist(elapsedSeconds);
		//updateOccultistAttack(now);

        if (now >= nextSkillTick) {
            updateSkills(now);
            nextSkillTick = now + SKILL_TICK_INTERVAL;
        }
        const state = snapshot(now);
        emit("game_state", state);
        if (Object.values(players).every((player) => player.hp === 0)) finish(state.players);
    }

    function start() {
        gameStartTime = Date.now();
        lastUpdate = gameStartTime;
        nextSkillTick = gameStartTime + SKILL_TICK_INTERVAL;
        //randomizePosition(gem, GEM_RADIUS);
		lastSpawnTime = gameStartTime;
		spawnMonster();
        //randomMonster();
		//randomizePosition(occultist, MONSTER_RADIUS);
        emit("game_start", {
            ...snapshot(gameStartTime), timeLeft, world: WORLD, terrain: TERRAIN, maxHp: PLAYER_MAX_HP
        });
        timer = setInterval(update, UPDATE_INTERVAL);
    }

    return { start, move, stop };
}

module.exports = createMultiplayerMatch;
