// HW6e's Canvas game uses the connection owned by the parent Match Room.
window.MultiplayerGame = (function() {
    const canvas = $("canvas")[0];
    const ctx = canvas.getContext("2d");
    const background = new Image();
    background.src = "images/background.png";
    const teammateArrow = new Image();
    teammateArrow.src = "images/skill32x32.png";
    // Existing arrow tile, facing left in the sprite sheet.
    const arrowFrame = { x: 512, y: 352, size: 32 };
    const gemSprite = Gem(ctx, 427, 350, "green");
    const monsterSprite = Monster(ctx, 200, 400, "goblin");
    const skill = Skill(ctx, 200, 400, "skill_circle");
    const fireballSprite = Fireball(ctx, 0, 0, "skill_fireball");
    const directions = { ArrowLeft: 1, ArrowUp: 2, ArrowRight: 3, ArrowDown: 4 };
    const keys = new Set();
    let gameCharacters = {};
    let state;
    let world;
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
        world = initialState.world;
        const gameArea = BoundingBox(ctx, 0, 0, world.height, world.width);
        gameCharacters = Object.fromEntries(Object.entries(initialState.players).map(([id, player]) => [
            id, Player(ctx, player.x, player.y, gameArea, player.character)
        ]));
        update(initialState);
        setTime(initialState.timeLeft);
        $("#loading-screen").prop("hidden", true);
        canvas.focus();
        animationFrame = requestAnimationFrame(drawFrame);
    }

    function drawTeammateArrow(player, teammate) {
        if (!teammate || !teammateArrow.naturalWidth) return;
        const dx = teammate.x - player.x;
        const dy = teammate.y - player.y;
        if (dx === 0 && dy === 0) return;

        const angle = Math.atan2(dy, dx);
        const orbitRadius = 40;
        const arrowSize = 24;
        ctx.save();
        ctx.translate(player.x + orbitRadius * Math.cos(angle), player.y + orbitRadius * Math.sin(angle));
        ctx.rotate(angle + Math.PI);
        ctx.imageSmoothingEnabled = false;
        ctx.shadowColor = "#173c4c";
        ctx.shadowBlur = 2;
        ctx.drawImage(teammateArrow, arrowFrame.x, arrowFrame.y, arrowFrame.size, arrowFrame.size,
            -arrowSize / 2, -arrowSize * 5 / 8, arrowSize, arrowSize);
        ctx.restore();
    }

    function drawFrame(now) {
        const { players, gem, monster } = state;
        const localPlayer = players[myId];
        const cameraX = Math.max(0, Math.min(world.width - canvas.width, localPlayer.x - canvas.width / 2));
        const cameraY = Math.max(0, Math.min(world.height - canvas.height, localPlayer.y - canvas.height / 2));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(-cameraX, -cameraY);

        if (background.naturalWidth) {
            ctx.drawImage(background, 0, 0, world.width, world.height);
        }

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
            if (player.skillType === "circle" && player.skillActive) {
                skill.setXY(player.x, player.y);
                skill.update(now);
                skill.draw();
            }
            for (const fireball of player.fireballs) {
                fireballSprite.setXY(fireball.x, fireball.y);
                fireballSprite.update(now);
                fireballSprite.draw();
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

        const [firstPlayer, secondPlayer] = Object.values(players);
        if (secondPlayer) {
            drawTeammateArrow(firstPlayer, secondPlayer);
            drawTeammateArrow(secondPlayer, firstPlayer);
        }
        ctx.restore();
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
