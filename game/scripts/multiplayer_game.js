// HW6e's Canvas game uses the connection owned by the parent Match Room.
window.MultiplayerGame = (function() {
    const canvas = $("canvas")[0];
    const ctx = canvas.getContext("2d");
    const gameArea = BoundingBox(ctx, 165, 60, 420, 800);
    const gemSprite = Gem(ctx, 427, 350, "green");
    const monsterSprite = Monster(ctx, 200, 400, "goblin");
    const skill = Skill(ctx, 200, 400, "skill_circle");
    const directions = { ArrowLeft: 1, ArrowUp: 2, ArrowRight: 3, ArrowDown: 4 };
    const keys = new Set();
    let gameCharacters = {};
    let state;
    let myId;
    let sendMove;
    let lastDirection = 0;
    let animationFrame = null;

    function sendDirection() {
        let direction = 0;
        for (const [key, value] of Object.entries(directions)) {
            if (keys.has(key)) direction = value;
        }
        if (direction === lastDirection) return;
        lastDirection = direction;
        sendMove(direction);
    }

    function init(move, backToLobby) {
        sendMove = move;
        $("#back-to-lobby").on("click", backToLobby);
        $(document).on("keydown keyup", (event) => {
            if (animationFrame === null || !Object.hasOwn(directions, event.key)) return;
            event.preventDefault();
            if (event.type === "keydown") {
                keys.add(event.key);
            } else {
                keys.delete(event.key);
            }
            sendDirection();
        });
        $(window).on("blur", () => {
            keys.clear();
            sendDirection();
        });
    }

    function update(nextState) {
        state = nextState;
        $("#myscore").text(state.players[myId].score);
    }

    function setTime(seconds) {
        $("#time").text(seconds);
    }

    function start(initialState, playerId) {
        myId = playerId;
        gameCharacters = Object.fromEntries(Object.entries(initialState.players).map(([id, player]) => [
            id, Player(ctx, player.x, player.y, gameArea)
        ]));
        update(initialState);
        setTime(initialState.timeLeft);
        $("#loading-screen").prop("hidden", true);
        canvas.focus();
        animationFrame = requestAnimationFrame(drawFrame);
    }

    function drawFrame(now) {
        const { players, gem, monster } = state;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        gemSprite.setXY(gem.x, gem.y);
        gemSprite.update(now);
        gemSprite.draw();
        monsterSprite.setXY(monster.x, monster.y);
        monsterSprite.update(now);
        monsterSprite.draw();

        ctx.fillStyle = "white";
        ctx.font = "12px Arial";
        ctx.fillText("HP: " + monster.hps, monster.x - 20, monster.y - 25);

        for (const [id, player] of Object.entries(players)) {
            const character = gameCharacters[id];
            if (player.skillActive) {
                skill.setXY(player.x, player.y);
                skill.update(now);
                skill.draw();
            }
            if (player.direction !== 0) {
                character.move(player.direction);
            } else {
                character.stop(1);
                character.stop(2);
                character.stop(3);
                character.stop(4);
            }
            character.setXY(player.x, player.y);
            character.update(now);
            character.draw();
            ctx.fillText(player.name + " (" + player.score + ")", player.x - 20, player.y - 25);
        }
        animationFrame = requestAnimationFrame(drawFrame);
    }

    function stop() {
        if (animationFrame !== null) cancelAnimationFrame(animationFrame);
        animationFrame = null;
        keys.clear();
        lastDirection = 0;
    }

    function finish(players) {
        stop();
        const scores = $("#final-scores").empty();
        for (const player of Object.values(players)) {
            $("<li>").text(player.name + ": " + player.score).appendTo(scores);
        }
        $("#game-over-screen").prop("hidden", false);
        $("#back-to-lobby").focus();
    }

    return { init, start, update, setTime, finish, stop };
})();
