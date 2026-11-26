// HW6e's Canvas game uses the connection owned by the parent Match Room.
window.MultiplayerGame = (function() {
    const canvas = $("#arena")[0];
    const ctx = canvas.getContext("2d");
    const arena = ArenaMap(ctx, $("#minimap")[0]);
    const teammateArrow = new Image();
    teammateArrow.src = "images/skill32x32.png";
    // Existing arrow tile, facing left in the sprite sheet.
    const arrowFrame = { x: 512, y: 352, size: 32 };
    const gemSprite = Gem(ctx, 427, 350, "green");
    const monsterSprite = Monster(ctx, 200, 400, "goblin");
	const occultistSprite = Monster(ctx, 300, 300, "occultist");
	const bestial_lizardSprite = Monster(ctx, 300, 300, "bestial_lizard");
    const skill = Skill(ctx, 200, 400, "skill_circle");
    const fireballSprite = Fireball(ctx, 0, 0, "skill_fireball");
	const laserSprite = Laserbeam(ctx, 0, 0, "skill_laserbeam");
    const playerColors = ["#68dfff", "#ffd166"];
    const playerPanels = Array.from(document.querySelectorAll(".player-status"), (card) => ({
        card,
        name: card.querySelector(".player-name"),
        hearts: card.querySelector(".player-hearts"),
        characterLevel: card.querySelector(".character-level"),
        xpText: card.querySelector(".experience-value"),
        xpBar: card.querySelector(".experience-bar"),
        skillLevel: card.querySelector(".skill-level"),
        slowStatus: card.querySelector(".player-slow")
    }));
    const scoreDisplay = $("#myscore")[0];
    const timeDisplay = $("#time")[0];
    const directions = { ArrowLeft: 1, ArrowUp: 2, ArrowRight: 3, ArrowDown: 4 };
    const keys = new Set();
    let gameCharacters = {};
    let state;
    let world;
    let myId;
    let playerIds;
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

    function prepareHud(players, maxHp) {
        for (const [index, id] of playerIds.entries()) {
            const { card, name, hearts, xpBar } = playerPanels[index];
            name.textContent = players[id].name;
            name.title = players[id].name;
            xpBar.setAttribute("aria-label", players[id].name + " character experience");
            card.style.setProperty("--player-color", playerColors[index]);
            card.classList.toggle("local-player", id === myId);
            hearts.replaceChildren();
            for (let hp = 0; hp < maxHp; hp++) {
                const heart = new Image();
                heart.src = "images/red-heart-svgrepo-com.svg";
                heart.alt = "";
                hearts.append(heart);
            }
        }
    }

    function renderExperience(panel, player) {
        const isMaxLevel = player.xpToNextLevel === 0;
        panel.characterLevel.textContent = "Lv. " + player.characterLevel;
        panel.xpText.textContent = isMaxLevel ? "MAX" : player.xp + "/" + player.xpToNextLevel + " XP";
        panel.xpBar.max = isMaxLevel ? 1 : player.xpToNextLevel;
        panel.xpBar.value = isMaxLevel ? 1 : player.xp;
        panel.xpBar.setAttribute("aria-valuetext", isMaxLevel ?
            "Maximum character level" : player.xp + " of " + player.xpToNextLevel + " XP");
    }

    function update(nextState) {
        const previous = state?.players;
        const remainingStations = nextState.stationIds;
        if (remainingStations && remainingStations.length !== state?.stationIds?.length) {
            arena.removeCollectedStations(remainingStations);
        }
        state = nextState;
        if (previous?.[myId]?.score !== state.players[myId].score) {
            scoreDisplay.textContent = state.players[myId].score;
        }
        for (const [index, id] of playerIds.entries()) {
            const player = state.players[id];
            const panel = playerPanels[index];
            const { hearts, skillLevel, slowStatus } = panel;
            if (previous?.[id]?.hp !== player.hp) {
                hearts.setAttribute("aria-label", player.hp + "/" + hearts.children.length + " HP");
                for (const [heartIndex, heart] of Array.from(hearts.children).entries()) {
                    heart.classList.toggle("lost", heartIndex >= player.hp);
                }
            }
            if (previous?.[id]?.characterLevel !== player.characterLevel || previous?.[id]?.xp !== player.xp) {
                renderExperience(panel, player);
            }
            if (previous?.[id]?.skillLevel !== player.skillLevel) skillLevel.textContent = player.skillLevel;
            if (previous?.[id]?.slowPercent !== player.slowPercent) {
                slowStatus.hidden = !player.slowPercent;
                if (!slowStatus.hidden) slowStatus.textContent = "Slow −" + player.slowPercent + "%";
            }
        }
    }

    function setTime(seconds) {
        timeDisplay.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    }

    function start(initialState, playerId) {
        myId = playerId;
        world = initialState.world;
        playerIds = Object.keys(initialState.players);
        arena.setLayout(world, initialState.terrain);
        const gameArea = BoundingBox(ctx, 0, 0, world.height, world.width);
        gameCharacters = Object.fromEntries(Object.entries(initialState.players).map(([id, player]) => [
            id, Player(ctx, player.x, player.y, gameArea, player.character)
        ]));
        prepareHud(initialState.players, initialState.maxHp);
        state = null;
        update(initialState);
        setTime(initialState.timeLeft);
        $("#hud").prop("hidden", false);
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
        const { players, gems, monsters, occultists, bestiall_lizards, occultistProjectiles} = state;
        const localPlayer = players[myId];
        const cameraX = Math.max(0, Math.min(world.width - canvas.width, localPlayer.x - canvas.width / 2));
        const cameraY = Math.max(0, Math.min(world.height - canvas.height, localPlayer.y - canvas.height / 2));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(-cameraX, -cameraY);

        arena.draw(cameraX, cameraY);

		if (gems) {
			for (const gem of gems) {
				gemSprite.setXY(gem.x, gem.y);
				gemSprite.update(now);
				gemSprite.draw();
			}
		}
        if (monsters) {
			for (const m of monsters) {
				monsterSprite.setXY(m.x, m.y);
				monsterSprite.update(now);
				monsterSprite.draw();
				ctx.fillStyle = "white";
				ctx.font = "12px Arial";
				ctx.fillText("HP: " + m.hps, m.x - 20, m.y - 25);
			}
		}
		if (occultists) {
			for (const o of occultists) {
				occultistSprite.setXY(o.x, o.y);
				occultistSprite.update(now);
				occultistSprite.draw();
				ctx.fillStyle = "white";
				ctx.font = "12px Arial";
				ctx.fillText("HP: " + o.hps, o.x - 20, o.y - 25);
			}
		}
		if (bestiall_lizards) {
			for (const l of bestiall_lizards) {
				bestial_lizardSprite.setXY(l.x, l.y);
				bestial_lizardSprite.update(now);
				bestial_lizardSprite.draw();
				ctx.fillText("HP: " + l.hps, l.x - 20, l.y - 25);
			}
		}
		if (occultistProjectiles) {
			for (const proj of occultistProjectiles) {
				ctx.fillStyle = "red";
				ctx.beginPath();
				ctx.arc(proj.x, proj.y, 6, 0, Math.PI * 2);
				ctx.fill();
			}
		}
		

        for (const [id, player] of Object.entries(players)) {
            const character = gameCharacters[id];
            if (player.skillType === "circle" && player.skillActive) {
                skill.setXY(player.x, player.y);
                skill.update(now);
                skill.draw();
            }
            for (const fireball of player.fireballs) {
				const angle = Math.atan2(fireball.dy, fireball.dx);

				ctx.save();
				ctx.translate(fireball.x, fireball.y);
				ctx.rotate(angle);

				fireballSprite.setXY(0, 0);
				fireballSprite.update(now);
				fireballSprite.draw();

				ctx.restore();
            }
			if (player.skillType === "laserbeam" && player.laserActive && player.hp > 0) {
				const angle = player.laserAngle || 0;

				ctx.save();
				ctx.translate(player.x, player.y);
				ctx.rotate(angle);

				laserSprite.setXY(128, 0);
				laserSprite.update(now);
				laserSprite.draw();

				ctx.restore();
			}
            if (player.direction !== 0) {
                character.move(player.direction);
            } else {
                character.stop(1);
                character.stop(2);
                character.stop(3);
                character.stop(4);
            }
            ctx.save();
            if (player.hp === 0) ctx.globalAlpha = .42;
            character.setXY(player.x, player.y);
            character.update(now);
            character.draw();
            ctx.fillText(player.name + " (" + player.score + ")", player.x - 20, player.y - 25);
            ctx.restore();
        }

        const visiblePlayers = playerIds.map((id) => players[id]);
        const [firstPlayer, secondPlayer] = visiblePlayers;
        if (secondPlayer) {
            drawTeammateArrow(firstPlayer, secondPlayer);
            drawTeammateArrow(secondPlayer, firstPlayer);
        }
        ctx.restore();
        arena.drawMinimap(visiblePlayers, playerColors);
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
