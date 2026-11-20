// Adapted from HW6e/game.js. Each Match Room owns one game instance.
const GAME_DURATION = 20000;
const UPDATE_INTERVAL = 50;
const SKILL_TICK_INTERVAL = 100;
const MOVE_SPEED = 120; // HW6e moved 2 pixels per frame at 60 FPS.
const MOVE_DIRECTIONS = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]];

function createMultiplayerMatch(lobbyPlayers, emit, onFinish) {
    const players = Object.fromEntries(lobbyPlayers.map((player, index) => [player.id, {
        name: player.name,
        character: player.character,
        x: 397 + index * 60,
        y: 240,
        score: 0,
        direction: 0,
        lastSkillTime: 0,
        skillActiveUntil: 0
    }]));
    const gem = { x: 400, y: 240 };
    const monster = { x: 200, y: 400, hps: 15 };
    let timer = null;
    let gameStartTime = 0;
    let lastUpdate = 0;
    let nextSkillTick = 0;
    let timeLeft = GAME_DURATION / 1000;

    function randomGem() {
        gem.x = 180 + Math.random() * 500;
        gem.y = 80 + Math.random() * 320;
    }

    function randomMonster() {
        monster.x = 180 + Math.random() * 500;
        monster.y = 80 + Math.random() * 320;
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
            skillActive: now < player.skillActiveUntil
        }]));
        return { players: visiblePlayers, gem, monster };
    }

    function move(playerId, direction) {
        if (timer === null || !Object.hasOwn(players, playerId)) return;
        if (!Number.isInteger(direction) || direction < 0 || direction >= MOVE_DIRECTIONS.length) return;
        players[playerId].direction = direction;
    }

    function movePlayers(distance) {
        for (const player of Object.values(players)) {
            const [dx, dy] = MOVE_DIRECTIONS[player.direction];
            player.x = Math.max(180, Math.min(670, player.x + dx * distance));
            player.y = Math.max(80, Math.min(400, player.y + dy * distance));

            if (Math.hypot(player.x - gem.x, player.y - gem.y) < 35) {
                player.score++;
                randomGem();
            }
        }
    }

    function updateSkills(now) {
        for (const player of Object.values(players)) {
            if (now - player.lastSkillTime >= 2000) {
                player.lastSkillTime = now;
                player.skillActiveUntil = now + 1000;
            }
            if (now < player.skillActiveUntil && Math.hypot(player.x - monster.x, player.y - monster.y) < 75) {
                monster.hps--;
                if (monster.hps <= 0) randomMonster();
            }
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
        randomGem();
        randomMonster();
        emit("game_start", { ...snapshot(gameStartTime), timeLeft });
        timer = setInterval(update, UPDATE_INTERVAL);
    }

    return { start, move, stop };
}

module.exports = createMultiplayerMatch;
