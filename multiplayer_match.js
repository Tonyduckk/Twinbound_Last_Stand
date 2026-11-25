// Adapted from HW6e/game.js. Each Match Room owns one game instance.
const { WORLD, TERRAIN } = require("./match_map");

const GAME_DURATION = 20000;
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
const GEM_RADIUS = 10;
const MUD_SLOW_PERCENT = 20;
const MUD_SPEED_MULTIPLIER = 1 - MUD_SLOW_PERCENT / 100;
const FIREBALL_STEP = 12;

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
        skillType: player.character === "melee" ? "circle" : "fireball",
        fireballs: []
    }]));
    const gem = {};
    const monster = { hps: 15 };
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

    function randomMonster() {
        randomizePosition(monster, MONSTER_RADIUS);
        monster.hps = 15;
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
            skillLevel: player.skillLevel,
            slowPercent: player.hp > 0 && isOnMud(player) ? MUD_SLOW_PERCENT : 0,
            direction: player.direction,
            skillType: player.skillType,
            skillActive: now < player.skillActiveUntil,
            fireballs: player.fireballs
        }]));
        return { players: visiblePlayers, gem, monster, stationIds: Array.from(availableStations, (station) => station.id) };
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
                continue;
            }

            for (const station of availableStations) {
                if (!touches(player.x, player.y, PLAYER_RADIUS, station)) continue;
                availableStations.delete(station);
                player.skillLevel++;
            }

            if (Math.hypot(player.x - gem.x, player.y - gem.y) < 35) {
                gainExperience(player);
                randomizePosition(gem, GEM_RADIUS);
            }
        }
    }

    function moveMonster(elapsedSeconds) {
        let target;
        let distance = Infinity;
        for (const player of Object.values(players)) {
            if (player.hp === 0) continue;
            const distanceToPlayer = Math.hypot(player.x - monster.x, player.y - monster.y);
            if (distanceToPlayer < distance) {
                target = player;
                distance = distanceToPlayer;
            }
        }
        if (!target || distance <= MONSTER_STOP_DISTANCE) return;
        const step = Math.min(MONSTER_SPEED * elapsedSeconds, distance - MONSTER_STOP_DISTANCE);
        moveEntity(monster, (target.x - monster.x) * step / distance,
            (target.y - monster.y) * step / distance, MONSTER_RADIUS);
    }

    function damageMonster(player) {
        monster.hps -= player.skillLevel;
        if (monster.hps <= 0) {
            player.score++;
            randomMonster();
        }
    }

    function updateFireballs(player, now) {
        player.fireballs = player.fireballs.filter((fireball) => {
            fireball.x += fireball.dx * FIREBALL_STEP;
            fireball.y += fireball.dy * FIREBALL_STEP;
            fireball.distance += FIREBALL_STEP;

            if (Math.hypot(fireball.x - monster.x, fireball.y - monster.y) < 60) {
                damageMonster(player);
            }
            return now - fireball.createdAt < 600 || fireball.distance < fireball.maxDistance;
        });
    }

    function updateSkills(now) {
        for (const player of Object.values(players)) {
            if (player.hp === 0) continue;
            if (now - player.lastSkillTime >= 2000) {
                player.lastSkillTime = now;
                if (player.skillType === "circle") {
                    player.skillActiveUntil = now + 1000;
                } else {
                    const [dx, dy] = MOVE_DIRECTIONS[player.lastDirection];
                    player.fireballs.push({
                        x: player.x, y: player.y, dx, dy,
                        distance: 0, maxDistance: 150, createdAt: now
                    });
                }
            }
            if (player.skillType === "circle" && now < player.skillActiveUntil &&
                Math.hypot(player.x - monster.x, player.y - monster.y) < 75) {
                damageMonster(player);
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
        moveMonster(elapsedSeconds);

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
        randomizePosition(gem, GEM_RADIUS);
        randomMonster();
        emit("game_start", {
            ...snapshot(gameStartTime), timeLeft, world: WORLD, terrain: TERRAIN, maxHp: PLAYER_MAX_HP
        });
        timer = setInterval(update, UPDATE_INTERVAL);
    }

    return { start, move, stop };
}

module.exports = createMultiplayerMatch;
