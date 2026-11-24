// Adapted from HW6e/game.js. Each Match Room owns one game instance.
const GAME_DURATION = 20000;
const UPDATE_INTERVAL = 10;
const SKILL_TICK_INTERVAL = 100;
const MOVE_SPEED = 360;
const MOVE_DIRECTIONS = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]];
const WORLD = { width: 1708, height: 960 };
const EDGE_PADDING = 56;
const FIREBALL_STEP = 12;

function createMultiplayerMatch(lobbyPlayers, emit, onFinish) {
    const players = Object.fromEntries(lobbyPlayers.map((player, index) => [player.id, {
        name: player.name,
        character: player.character,
        x: WORLD.width / 2 - 30 + index * 60,
        y: WORLD.height / 2,
        score: 0,
        direction: 0,
        lastDirection: 3,
        lastSkillTime: 0,
        skillActiveUntil: 0,
        skillType: player.character === "melee" ? "circle" : "fireball",
        fireballs: []
    }]));
    const gem = {};
    const monster = { hps: 15 };
    let timer = null;
    let gameStartTime = 0;
    let lastUpdate = 0;
    let nextSkillTick = 0;
    let timeLeft = GAME_DURATION / 1000;

    function randomizePosition(entity) {
        entity.x = EDGE_PADDING + Math.random() * (WORLD.width - EDGE_PADDING * 2);
        entity.y = EDGE_PADDING + Math.random() * (WORLD.height - EDGE_PADDING * 2);
    }

    function randomMonster() {
        randomizePosition(monster);
        monster.hps = 15;
    }

    function snapshot(now) {
        const visiblePlayers = Object.fromEntries(Object.entries(players).map(([id, player]) => [id, {
            name: player.name,
            character: player.character,
            x: player.x,
            y: player.y,
            score: player.score,
            direction: player.direction,
            skillType: player.skillType,
            skillActive: now < player.skillActiveUntil,
            fireballs: player.fireballs
        }]));
        return { players: visiblePlayers, gem, monster };
    }

    function move(playerId, direction) {
        if (timer === null || !Object.hasOwn(players, playerId)) return;
        if (!Number.isInteger(direction) || direction < 0 || direction >= MOVE_DIRECTIONS.length) return;
        players[playerId].direction = direction;
        if (direction !== 0) players[playerId].lastDirection = direction;
    }

    function movePlayers(distance) {
        for (const player of Object.values(players)) {
            const [dx, dy] = MOVE_DIRECTIONS[player.direction];
            player.x = Math.max(EDGE_PADDING, Math.min(WORLD.width - EDGE_PADDING, player.x + dx * distance));
            player.y = Math.max(EDGE_PADDING, Math.min(WORLD.height - EDGE_PADDING, player.y + dy * distance));

            if (Math.hypot(player.x - gem.x, player.y - gem.y) < 35) {
                player.score++;
                randomizePosition(gem);
            }
        }
    }

    function damageMonster() {
        monster.hps--;
        if (monster.hps <= 0) randomMonster();
    }

    function updateFireballs(player, now) {
        player.fireballs = player.fireballs.filter((fireball) => {
            fireball.x += fireball.dx * FIREBALL_STEP;
            fireball.y += fireball.dy * FIREBALL_STEP;
            fireball.distance += FIREBALL_STEP;

            if (Math.hypot(fireball.x - monster.x, fireball.y - monster.y) < 60) {
                damageMonster();
            }
            return now - fireball.createdAt < 600 || fireball.distance < fireball.maxDistance;
        });
    }

    function updateSkills(now) {
        for (const player of Object.values(players)) {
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
                damageMonster();
            }
            if (player.skillType === "fireball") updateFireballs(player, now);
        }
    }

    function stop() {
        clearInterval(timer);
        timer = null;
    }

    function update() {
        const now = Date.now();
        const remaining = Math.max(0, Math.ceil((GAME_DURATION - (now - gameStartTime)) / 1000));
        if (remaining !== timeLeft) {
            timeLeft = remaining;
            emit("time_update", timeLeft);
        }
        if (timeLeft === 0) {
            stop();
            emit("game_over", snapshot(now).players);
            onFinish();
            return;
        }

        movePlayers(MOVE_SPEED * Math.min(now - lastUpdate, SKILL_TICK_INTERVAL) / 1000);
        lastUpdate = now;

        if (now >= nextSkillTick) {
            updateSkills(now);
            nextSkillTick = now + SKILL_TICK_INTERVAL;
        }
        emit("game_state", snapshot(now));
    }

    function start() {
        gameStartTime = Date.now();
        lastUpdate = gameStartTime;
        nextSkillTick = gameStartTime + SKILL_TICK_INTERVAL;
        randomizePosition(gem);
        randomMonster();
        emit("game_start", { ...snapshot(gameStartTime), timeLeft, world: WORLD });
        timer = setInterval(update, UPDATE_INTERVAL);
    }

    return { start, move, stop };
}

module.exports = createMultiplayerMatch;
