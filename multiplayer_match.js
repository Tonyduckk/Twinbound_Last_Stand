// Adapted from HW6e/game.js. Each Match Room owns one game instance.
const { WORLD, TERRAIN } = require("./match_map");
const rollUpgradeOptions = require("./level_upgrades");
const createBossEncounter = require("./boss_encounter");
const { circleRadius, addLaserDirection, laserHitTest } = require("./attack_geometry");

const GAME_DURATION = 210000;
const UPDATE_INTERVAL = 10;
const ATTACK_TICK_INTERVAL = 100;
const AUTO_ATTACK_COOLDOWN = 1500;
const MOVE_SPEED = 360;
const MONSTER_SPEED = 120;
const DIAGONAL = Math.SQRT1_2;
const MOVE_DIRECTIONS = [
    [0, 0], [-1, 0], [0, -1], [1, 0], [0, 1],
    [-DIAGONAL, -DIAGONAL], [DIAGONAL, -DIAGONAL], [-DIAGONAL, DIAGONAL], [DIAGONAL, DIAGONAL]
];
const EDGE_PADDING = 56;
const PLAYER_MAX_HP = 5;
const PLAYER_MAX_LEVEL = 10;
const XP_PER_LEVEL = 10;
const PLAYER_RADIUS = 18;
const MONSTER_RADIUS = 12;
const MONSTER_STOP_DISTANCE = PLAYER_RADIUS + MONSTER_RADIUS;
const MUD_SLOW_PERCENT = 50;
const MUD_SPEED_MULTIPLIER = 1 - MUD_SLOW_PERCENT / 100;
const FIREBALL_STEP = 18;
const FIREBALL_RANGE = 225;
const CHEST_HOLD_TIME = 1000;
const GOD_MODE_SPEED_BONUS = 720;
const GOD_MODE_DAMAGE_BONUS = 9;
const GOD_MODE_ATTACK_RATE_BONUS = 4;
const ACTIVE_SKILL_COOLDOWN = 15000;
const GUARD_DURATION = 5000;
const FLAME_RING_RADIUS = 200;
const FLAME_RING_PUSH = 160;
const FLAME_RING_DURATION = 450;
const BLINK_DISTANCE = 220;
const RESPAWN_HOLD_TIME = 1500;
const RESPAWN_RANGE = 50;

const SOLIDS = TERRAIN.filter(({ type }) => type === "pond" || type === "rock");
const MUD_PATCHES = TERRAIN.filter(({ type }) => type === "mud");
const CACTI = TERRAIN.filter(({ type }) => type === "cactus");
const STATIONS = TERRAIN.filter(({ type }) => type === "station");
const CHESTS = TERRAIN.filter(({ type }) => type === "chest");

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

function offerNextUpgrade(player) {
    if (player.upgradeOffer || player.nextUpgradeLevel > player.characterLevel) return;
    player.upgradeOffer = {
        level: player.nextUpgradeLevel,
        options: rollUpgradeOptions(player.upgradeCounts, player.character)
    };
}

function levelUp(player) {
    if (player.characterLevel >= PLAYER_MAX_LEVEL) return;
    player.characterLevel++;
    player.hp = Math.min(player.maxHp, player.hp + 1);
    if (player.characterLevel === PLAYER_MAX_LEVEL) player.xp = 0;
    offerNextUpgrade(player);
}

function levelUpAutoAttack(player) {
    player.autoAttackLevel++;
    if (player.autoAttackType === "laserbeam") addLaserDirection(player.laserAngles);
}

function gainExperience(player) {
    const requiredXp = xpForNextLevel(player.characterLevel);
    if (requiredXp === 0) return;
    player.xp++;
    if (player.xp >= requiredXp) {
        player.xp -= requiredXp;
        levelUp(player);
    }
}

function moveEntity(entity, dx, dy, radius, slowOnMud = true) {
    // Bound each movement step so boosted players still collide with terrain.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 12));
    for (let step = 0; step < steps; step++) {
        const multiplier = (slowOnMud && isOnMud(entity) ? MUD_SPEED_MULTIPLIER : 1) / steps;
        const x = Math.max(EDGE_PADDING, Math.min(WORLD.width - EDGE_PADDING, entity.x + dx * multiplier));
        if (!SOLIDS.some((solid) => touches(x, entity.y, radius, solid))) entity.x = x;

        // Resolve the axes separately to let diagonal movement slide along surfaces.
        const y = Math.max(EDGE_PADDING, Math.min(WORLD.height - EDGE_PADDING, entity.y + dy * multiplier));
        if (!SOLIDS.some((solid) => touches(entity.x, y, radius, solid))) entity.y = y;
    }
}

function moveInStraightLine(entity, dx, dy, range, radius) {
    const horizontalLimit = dx === 0 ? Infinity : ((dx > 0 ? WORLD.width - EDGE_PADDING : EDGE_PADDING) - entity.x) / dx;
    const verticalLimit = dy === 0 ? Infinity : ((dy > 0 ? WORLD.height - EDGE_PADDING : EDGE_PADDING) - entity.y) / dy;
    let distance = Math.min(range, horizontalLimit, verticalLimit);
    for (const solid of SOLIDS) {
        // Intersect the travel ray with the same expanded ellipse used by normal movement.
        const radiusX = solid.radiusX + radius;
        const radiusY = solid.radiusY + radius;
        const x = (entity.x - solid.x) / radiusX;
        const y = (entity.y - solid.y) / radiusY;
        const vx = dx / radiusX;
        const vy = dy / radiusY;
        const a = vx * vx + vy * vy;
        const b = x * vx + y * vy;
        const discriminant = b * b - a * (x * x + y * y - 1);
        if (b >= 0 || discriminant < 0) continue;
        const contact = (-b - Math.sqrt(discriminant)) / a;
        distance = Math.min(distance, contact - 0.01);
    }
    distance = Math.max(0, distance);
    entity.x += dx * distance;
    entity.y += dy * distance;
}

function attackRate(player) {
    return player.attackFrequency + (player.godMode ? GOD_MODE_ATTACK_RATE_BONUS : 0);
}

function damagePlayer(player, now) {
    const guarded = player.character === "melee" && now < player.activeSkillUntil;
    if (player.hp === 0 || player.godMode || guarded) return false;
    player.hp--;
    if (player.hp === 0) {
        player.direction = 0;
        player.circleActiveUntil = 0;
        player.fireballs = [];
        player.laserActive = false;
        player.activeSkillUntil = 0;
        player.activeEffect = null;
        player.respawnHoldStartedAt = null;
    }
    return true;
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
        maxHp: PLAYER_MAX_HP,
        attackBonus: 0,
        attackFrequency: 1,
        moveSpeedMultiplier: 1,
        autoAttackLevel: 1,
        upgradeCounts: {},
        nextUpgradeLevel: 2,
        upgradeOffer: null,
        godMode: false,
        touchingCactus: false,
        direction: 0,
        lastDirection: 3,
        lastAutoAttackAt: 0,
        nextAttackTick: 0,
        circleActiveUntil: 0,
        autoAttackType: { melee: "circle", cone: "fireball", laser: "laserbeam" }[player.character] ?? "circle",
        activeSkillUntil: 0,
        activeSkillReadyAt: 0,
        activeEffect: null,
        fireballs: [],
        laserAngles: [],
        laserActive: false,
        lastContactDamage: 0,
        hasRespawn: false,
        respawnHoldStartedAt: null,
        timesRescued: 0
    }]));
    const knockbacks = new WeakMap();
    const isKnockedBack = (enemy) => knockbacks.has(enemy);
    const encounter = createBossEncounter(Object.values(players), { world: WORLD, moveEntity, damagePlayer, isKnockedBack });
    let collection = [];
    const monsters = [];
    const occultists = [];
    const bestiall_lizards = [];
    const smallEnemyGroups = [monsters, occultists, bestiall_lizards, encounter.witches];
    const enemyGroups = [...smallEnemyGroups, encounter.golems];
	let lastSpawnTime = 0;
	let occultistProjectiles = [];
	const SAFETY_DISTANCE = 180;
	
    const availableStations = new Set(STATIONS);
    const chests = CHESTS.map((feature) => ({ feature, holdStartedAt: null, opened: false }));
    let timer = null;
    let gameStartTime = 0;
    let lastUpdate = 0;
    let timeLeft = GAME_DURATION / 1000;

    function randomizePosition(entity, radius) {
        do {
            entity.x = EDGE_PADDING + Math.random() * (WORLD.width - EDGE_PADDING * 2);
            entity.y = EDGE_PADDING + Math.random() * (WORLD.height - EDGE_PADDING * 2);
        } while (TERRAIN.some((feature) => touches(entity.x, entity.y, radius, feature)));
    }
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
            maxHp: player.maxHp,
            upgradeOffer: player.hp > 0 ? player.upgradeOffer : null,
            godMode: player.godMode,
            autoAttackLevel: player.autoAttackLevel,
            activeSeconds: Math.ceil(Math.max(0, player.activeSkillUntil - now) / 1000),
            cooldownSeconds: Math.ceil(Math.max(0, player.activeSkillReadyAt - Math.max(now, player.activeSkillUntil)) / 1000),
            activeEffect: player.activeEffect?.until > now ? player.activeEffect : null,
            slowPercent: player.hp > 0 && isOnMud(player) ? MUD_SLOW_PERCENT : 0,
            direction: player.direction,
            autoAttackType: player.autoAttackType,
            circleActive: now < player.circleActiveUntil,
            circleRadius: circleRadius(player.autoAttackLevel),
            fireballs: player.fireballs,
            laserActive: player.laserActive,
            laserAngles: player.laserAngles,
            hasRespawn: player.hasRespawn,
            respawnProgress: player.respawnHoldStartedAt === null ? 0 :
                Math.min(1, (now - player.respawnHoldStartedAt) / RESPAWN_HOLD_TIME)
        }]));
        const chestStates = Object.fromEntries(chests.map(({ feature, holdStartedAt, opened }) => [
            feature.id,
            { opened, progress: holdStartedAt === null ? 0 : Math.min(1, (now - holdStartedAt) / CHEST_HOLD_TIME) }
        ]));
        return { players: visiblePlayers, collection, monsters, occultists, chests: chestStates,
				 occultistProjectiles, bestiall_lizards, ...encounter.snapshot(now, timeLeft),
				 stationIds: Array.from(availableStations, (station) => station.id)};
    }

    function move(playerId, direction) {
        if (timer === null || !Object.hasOwn(players, playerId) || players[playerId].hp === 0) return;
        if (!Number.isInteger(direction) || direction < 0 || direction >= MOVE_DIRECTIONS.length) return;
        players[playerId].direction = direction;
        if (direction !== 0) players[playerId].lastDirection = direction;
    }

    function toggleGodMode(playerId) {
        if (timer === null || !Object.hasOwn(players, playerId)) return;
        const player = players[playerId];
        if (player.hp === 0) return;
        player.godMode = !player.godMode;
        player.nextAttackTick = Date.now() + ATTACK_TICK_INTERVAL / attackRate(player);
    }

    function activateSkill(playerId) {
        if (timer === null || !Object.hasOwn(players, playerId)) return;
        const player = players[playerId];
        const now = Date.now();
        if (player.hp === 0 || now < player.activeSkillReadyAt) return;

        const [dx, dy] = MOVE_DIRECTIONS[player.lastDirection];
        if (player.character === "melee") {
            player.activeSkillUntil = now + GUARD_DURATION;
        } else if (player.character === "cone") {
            const until = now + FLAME_RING_DURATION;
            player.activeSkillUntil = until;
            for (const enemies of smallEnemyGroups) {
                for (const enemy of enemies) {
                    const offsetX = enemy.x - player.x;
                    const offsetY = enemy.y - player.y;
                    const distance = Math.hypot(offsetX, offsetY);
                    if (distance > FLAME_RING_RADIUS + MONSTER_RADIUS) continue;
                    knockbacks.set(enemy, {
                        dx: distance === 0 ? dx : offsetX / distance,
                        dy: distance === 0 ? dy : offsetY / distance,
                        travel: 0,
                        until
                    });
                }
            }
            player.activeEffect = { type: "flame", x: player.x, y: player.y, radius: FLAME_RING_RADIUS, until };
        } else if (player.character === "laser") {
            const { x, y } = player;
            moveInStraightLine(player, dx, dy, BLINK_DISTANCE, PLAYER_RADIUS);
            player.activeEffect = { type: "blink", x, y, endX: player.x, endY: player.y, until: now + 350 };
        }
        player.activeSkillReadyAt = Math.max(now, player.activeSkillUntil) + ACTIVE_SKILL_COOLDOWN;
    }

    function selectUpgrade(playerId, level, optionIndex) {
        if (timer === null || !Object.hasOwn(players, playerId)) return;
        const player = players[playerId];
        const offer = player.upgradeOffer;
        if (player.hp === 0 || !offer || offer.level !== level) return;
        if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= offer.options.length) return;

        const { stat, amount, title } = offer.options[optionIndex];
        if (stat === "autoAttackLevel") {
            levelUpAutoAttack(player);
        } else {
            player[stat] += amount;
        }
        if (stat === "maxHp") player.hp = Math.min(player.maxHp, player.hp + 1);
        player.upgradeCounts[stat] = (player.upgradeCounts[stat] || 0) + 1;
        player.nextUpgradeLevel++;
        player.upgradeOffer = null;
        offerNextUpgrade(player);
        return { title };
    }

    function updateChests(now) {
        const participants = Object.values(players);
        for (const chest of chests) {
            if (chest.opened) continue;
            const together = participants.length === 2 && participants.every((player) =>
                player.hp > 0 && touches(player.x, player.y, 0, chest.feature));
            if (!together) {
                chest.holdStartedAt = null;
                continue;
            }
            chest.holdStartedAt ??= now;
            if (now - chest.holdStartedAt < CHEST_HOLD_TIME) continue;
            chest.opened = true;
            for (const player of participants) levelUp(player);
        }
    }

    function updateRespawn(now) {
        const participants = Object.values(players);
        for (const player of participants) {
            if (player.hp > 0) continue;
            const rescuer = participants.find((teammate) => teammate.hp > 0 && teammate.hasRespawn &&
                Math.hypot(teammate.x - player.x, teammate.y - player.y) <= RESPAWN_RANGE);
            if (!rescuer) {
                player.respawnHoldStartedAt = null;
                continue;
            }

            player.respawnHoldStartedAt ??= now;
            if (now - player.respawnHoldStartedAt < RESPAWN_HOLD_TIME) continue;
            player.hp = player.maxHp;
            player.timesRescued++;
            player.respawnHoldStartedAt = null;
            rescuer.hasRespawn = false;
        }
    }

    function movePlayers(now, elapsedSeconds) {
        for (const player of Object.values(players)) {
            if (player.hp === 0) continue;
            const [dx, dy] = MOVE_DIRECTIONS[player.direction];
            const speed = MOVE_SPEED * player.moveSpeedMultiplier + (player.godMode ? GOD_MODE_SPEED_BONUS : 0);
            const step = speed * elapsedSeconds;
            moveEntity(player, dx * step, dy * step, PLAYER_RADIUS);

            const touchingCactus = CACTI.some((cactus) => touches(player.x, player.y, PLAYER_RADIUS, cactus));
            if (touchingCactus && !player.touchingCactus) damagePlayer(player, now);
            player.touchingCactus = touchingCactus;
            if (player.hp === 0) continue;

            for (const station of availableStations) {
                if (!touches(player.x, player.y, PLAYER_RADIUS, station)) continue;
                availableStations.delete(station);
                levelUpAutoAttack(player);
            }

            collection = collection.filter((item) => {
                if (Math.hypot(player.x - item.x, player.y - item.y) >= 35) return true;
                if (item.type === "gem") {
                    if (player.characterLevel >= PLAYER_MAX_LEVEL) return true;
                    gainExperience(player);
                } else if (item.type === "heal") {
                    if (player.hp >= player.maxHp) return true;
                    player.hp++;
                } else if (item.type === "respawn") {
                    if (player.hasRespawn) return true;
                    player.hasRespawn = true;
                }
                return false;
            });
        }
    }
	
	function spawnMonster(now) {
		const roll = Math.random();
		let type, hps, speed;
		const hpMultiplier = Math.min(1.5, 1 + Math.floor((now - gameStartTime) / 10000) * 0.04);

		if (roll < 0.4) {
			type = "goblin";
			hps = 20;
			speed = MONSTER_SPEED + 10;
		} else if (roll < 0.6) {
			type = "bestiallizard";
			hps = 40;
			speed = MONSTER_SPEED - 40;
		} else if (roll < 0.9) {
			type = "occultist";
			hps = 16;
			speed = MONSTER_SPEED - 10;
		} else {
			type = "witch";
			hps = 24;
			speed = MONSTER_SPEED;
		}

		const entity = {
			x: 0, y: 0,
			hps: Math.round(hps * hpMultiplier),
			type,
			speed,
			lastAttack: 0
		};
		randomizePosition(entity, MONSTER_RADIUS);

		if (type === "goblin") monsters.push(entity);
		else if (type === "occultist") occultists.push(entity);
		else if (type === "bestiallizard") bestiall_lizards.push(entity);
		else encounter.witches.push(entity);
	}
	function updateSpawning(now) {
		const elapsed = (now - gameStartTime) / 1000;
		const spawnInterval = encounter.golems.length ? 1500 :
			Math.max(1000, 2200 / Math.pow(1 + elapsed / 25, 1.2));

		if (now - lastSpawnTime >= spawnInterval) {
			lastSpawnTime = now;
			spawnMonster(now);
		}
	}

    function updateKnockbacks(now) {
        for (const enemies of smallEnemyGroups) {
            for (const enemy of enemies) {
                const push = knockbacks.get(enemy);
                if (!push) continue;
                if (push.travel === FLAME_RING_PUSH) {
                    knockbacks.delete(enemy);
                    continue;
                }
                const remaining = Math.max(0, (push.until - now) / FLAME_RING_DURATION);
                const travel = FLAME_RING_PUSH * (1 - remaining * remaining);
                const step = travel - push.travel;
                // Move quickly at first and slow down as the shove ends.
                moveEntity(enemy, push.dx * step, push.dy * step, MONSTER_RADIUS, false);
                push.travel = travel;
            }
        }
    }

    function moveAllMonsters(elapsedSeconds) {
		for (const m of monsters) {
			if (isKnockedBack(m)) continue;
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

			const step = Math.min(m.speed * elapsedSeconds, distance - MONSTER_STOP_DISTANCE);
			moveEntity(m,
				(target.x - m.x) * step / distance,
				(target.y - m.y) * step / distance,
				MONSTER_RADIUS);
		}

		for (const o of occultists) {
			if (isKnockedBack(o)) continue;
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
				const step = Math.min(o.speed * elapsedSeconds, distance - SAFETY_DISTANCE);
				moveEntity(o,
					(target.x - o.x) * step / distance,
					(target.y - o.y) * step / distance,
					MONSTER_RADIUS);
			}
		}
		
		for (const l of bestiall_lizards) {
			if (isKnockedBack(l)) continue;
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
            if (player.hp === 0 || player.godMode || now - player.lastContactDamage < 1000) continue;
            const touchesGoblin = monsters.some((enemy) =>
                !isKnockedBack(enemy) && Math.hypot(player.x - enemy.x, player.y - enemy.y) <= MONSTER_STOP_DISTANCE + 0.001);
            const touchesLizard = bestiall_lizards.some((enemy) =>
                !isKnockedBack(enemy) && Math.hypot(player.x - enemy.x, player.y - enemy.y) < 40);
            if ((touchesGoblin || touchesLizard) && damagePlayer(player, now)) {
                player.lastContactDamage = now;
            }
        }
    }

	function updateOccultistAttacks(now) {
		for (const o of occultists) {
			if (!isKnockedBack(o) && now - o.lastAttack >= 3000) {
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
					damagePlayer(player, now);
					return false;
				}
			}
			const traveled = Math.hypot(proj.x - proj.startX, proj.y - proj.startY);
			return traveled < 300;
		});
	}
	
	function dropItem(x, y) {
		const roll = Math.random();
		const type = roll < 0.8 ? "gem" : roll < 0.95 ? "heal" : "respawn";
		collection.push({ x, y, type });
	}

    function damageAllMonsters(player, isHit) {
        const damage = player.autoAttackLevel + player.attackBonus + (player.godMode ? GOD_MODE_DAMAGE_BONUS : 0);
        for (const enemies of enemyGroups) {
            for (let index = enemies.length - 1; index >= 0; index--) {
                const enemy = enemies[index];
                if (!isHit(enemy)) continue;
                enemy.hps -= damage;
                if (enemy.hps > 0) continue;
                enemies.splice(index, 1);
                if (enemies === encounter.golems) {
                    player.score *= 2;
                } else {
                    player.score++;
                    dropItem(enemy.x, enemy.y);
                }
            }
        }
    }

    function updateFireballs(player) {
        player.fireballs = player.fireballs.filter((fireball) => {
            const step = Math.min(FIREBALL_STEP, FIREBALL_RANGE - fireball.distance);
            fireball.x += fireball.dx * step;
            fireball.y += fireball.dy * step;
            fireball.distance += step;

            damageAllMonsters(player, (enemy) =>
                Math.hypot(fireball.x - enemy.x, fireball.y - enemy.y) < 60 + (enemy.radius ?? 0));
            return fireball.distance < FIREBALL_RANGE;
        });
    }

    function updateAutoAttacks(now) {
        for (const player of Object.values(players)) {
            if (player.hp === 0 || now < player.nextAttackTick) continue;
            const rate = attackRate(player);
            player.nextAttackTick = now + ATTACK_TICK_INTERVAL / rate;

            if (player.autoAttackType === "laserbeam") {
                player.laserActive = true;
                for (const angle of player.laserAngles) damageAllMonsters(player, laserHitTest(player, angle));
                continue;
            }

            const level = player.autoAttackLevel;
            const cooldown = Math.max(400, AUTO_ATTACK_COOLDOWN - (level - 1) * 300) / rate;
            if (now - player.lastAutoAttackAt >= cooldown) {
                player.lastAutoAttackAt = now;
                if (player.autoAttackType === "circle") {
                    player.circleActiveUntil = now + 1000;
                } else if (player.autoAttackType === "fireball") {
                    const [dx, dy] = MOVE_DIRECTIONS[player.lastDirection];
                    const heading = Math.atan2(dy, dx);
                    for (let index = 0; index < level; index++) {
                        const angle = heading + (index - (level - 1) / 2) * 0.3;
                        player.fireballs.push({
                            x: player.x, y: player.y, dx: Math.cos(angle), dy: Math.sin(angle),
                            distance: 0
                        });
                    }
                }
            }
            if (player.autoAttackType === "circle" && now < player.circleActiveUntil) {
                const radius = circleRadius(level);
                damageAllMonsters(player, (enemy) =>
                    Math.hypot(player.x - enemy.x, player.y - enemy.y) < radius + (enemy.radius ?? 0));
            }
            if (player.autoAttackType === "fireball") updateFireballs(player);
        }
    }

    function stop() {
        clearInterval(timer);
        timer = null;
    }

    function finish(now, reason) {
        stop();
        const outcome = reason === "boss-defeated" ? "Win" : "Lost";
        const results = Object.values(players).map(({ name, score, timesRescued, autoAttackLevel, characterLevel }) => ({
            name, score, timesRescued, autoAttackLevel, characterLevel
        }));
        const elapsedSeconds = Math.floor(Math.min(GAME_DURATION, now - gameStartTime) / 1000);
        emit("game_state", snapshot(now));
        emit("game_over", { players: results, maxLevel: PLAYER_MAX_LEVEL, elapsedSeconds, outcome, reason });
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
            finish(now, "time-expired");
            return;
        }

        const elapsedSeconds = Math.min(now - lastUpdate, ATTACK_TICK_INTERVAL) / 1000;
        lastUpdate = now;
        movePlayers(now, elapsedSeconds);
		updateSpawning(now);
        updateKnockbacks(now);
		moveAllMonsters(elapsedSeconds);
		updateContactDamage(now);
		updateOccultistAttacks(now);
        encounter.update(now, timeLeft, elapsedSeconds);
        updateChests(now);
        updateRespawn(now);
        updateAutoAttacks(now);
        if (encounter.isDefeated()) {
            finish(now, "boss-defeated");
            return;
        }
        if (Object.values(players).every((player) => player.hp === 0)) {
            finish(now, "team-down");
            return;
        }
        emit("game_state", snapshot(now));
    }

    function start() {
        gameStartTime = Date.now();
        lastUpdate = gameStartTime;
        for (const player of Object.values(players)) {
            player.nextAttackTick = gameStartTime + ATTACK_TICK_INTERVAL;
            if (player.autoAttackType === "laserbeam") addLaserDirection(player.laserAngles);
        }
		lastSpawnTime = gameStartTime;
		spawnMonster(gameStartTime);
        emit("game_start", {
            ...snapshot(gameStartTime), timeLeft, world: WORLD, terrain: TERRAIN, maxHp: PLAYER_MAX_HP
        });
        timer = setInterval(update, UPDATE_INTERVAL);
    }

    return { start, move, toggleGodMode, activateSkill, selectUpgrade, stop };
}

module.exports = createMultiplayerMatch;
