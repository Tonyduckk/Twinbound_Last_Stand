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
    const laserSprite = Laserbeam(ctx, 128, 0, "skill_laserbeam");
    const encounter = EncounterSprites(ctx);
    const playerColors = ["#68dfff", "#ffd166"];
    const playerPanels = Array.from(document.querySelectorAll(".player-status"), (card) => ({
        card,
        name: card.querySelector(".player-name"),
        hearts: card.querySelector(".player-hearts"),
        characterLevel: card.querySelector(".character-level"),
        xpText: card.querySelector(".experience-value"),
        xpBar: card.querySelector(".experience-bar"),
        skillLevel: card.querySelector(".skill-level"),
        slowStatus: card.querySelector(".player-slow"),
        godStatus: card.querySelector(".player-god")
    }));
    const scoreDisplay = $("#myscore")[0];
    const timeDisplay = $("#time")[0];
    const upgradePanel = document.querySelector("#level-up-choices");
    const upgradeHeading = document.querySelector("#upgrade-heading");
    const upgradeFeedback = document.querySelector("#upgrade-feedback");
    const upgradeOptions = Array.from(upgradePanel.querySelectorAll(".upgrade-option"), (button) => ({
        button,
        name: button.querySelector(".upgrade-name"),
        detail: button.querySelector(".upgrade-detail")
    }));
    const upgradeKeys = new Map([
        ["q", 0], ["KeyQ", 0],
        ["w", 1], ["KeyW", 1],
        ["e", 2], ["KeyE", 2]
    ]);
    const arrowKeys = new Set(["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]);
    // Rows are up, neutral, down. Columns are left, neutral, right.
    const directions = [[5, 2, 6], [1, 0, 3], [7, 4, 8]];
    const spriteDirections = [0, 1, 2, 3, 4, 1, 3, 1, 3];
    const keys = new Set();
    let gameCharacters = {};
    let state;
    let world;
    let myId;
    let playerIds;
    let sendMove;
    let sendUpgrade;
    let pendingUpgrade = null;
    let upgradeResponseTimeout;
    let upgradeFeedbackTimeout;
    let lastDirection = 0;
    let animationFrame = null;

    function sendDirection() {
        const horizontal = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
        const vertical = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
        const direction = directions[vertical + 1][horizontal + 1];
        if (direction === lastDirection) return;
        lastDirection = direction;
        sendMove(direction);
    }

    function setPendingUpgrade(request) {
        clearTimeout(upgradeResponseTimeout);
        pendingUpgrade = request;
        for (const { button } of upgradeOptions) button.disabled = request !== null;
    }

    function finishUpgradeRequest(request, result) {
        if (pendingUpgrade !== request) return;
        if (result?.applied) {
            showUpgradeFeedback(result.applied);
            return;
        }
        setPendingUpgrade(null);
        showUpgradeStatus(result?.error ?? "Unable to apply the upgrade. Select it again.");
    }

    function chooseUpgrade(index) {
        const player = state?.players[myId];
        const offer = player?.upgradeOffer;
        const option = offer?.options?.[index];
        if (animationFrame === null || !option || pendingUpgrade) return;
        if (typeof sendUpgrade !== "function") {
            showUpgradeStatus("Reload the full browser tab to update the upgrade controls.");
            return;
        }
        const request = { level: offer.level, title: option.title, savedForNormal: player.godMode };
        setPendingUpgrade(request);
        showUpgradeStatus("Applying upgrade…", 0);
        upgradeResponseTimeout = setTimeout(() => finishUpgradeRequest(request, {
            error: "No reply from the server. Select the upgrade again."
        }), 3000);
        try {
            sendUpgrade(offer.level, index, (result) => finishUpgradeRequest(request, result));
        } catch (error) {
            console.error("Could not send the upgrade selection.", error);
            finishUpgradeRequest(request, { error: "Unable to send the upgrade. Reload this browser tab." });
        }
        canvas.focus({ preventScroll: true });
    }

    function handleUpgradeKey(event) {
        if (animationFrame === null || upgradePanel.hidden || event.defaultPrevented ||
            event.ctrlKey || event.metaKey || event.altKey) return false;
        const index = upgradeKeys.get(event.key?.toLowerCase()) ?? upgradeKeys.get(event.code);
        if (index === undefined) return false;

        event.preventDefault();
        if (event.type === "keydown" && !event.repeat) chooseUpgrade(index);
        return true;
    }

    function init(move, backToLobby, toggleGodMode, selectUpgrade) {
        sendMove = move;
        sendUpgrade = selectUpgrade;
        $("#back-to-lobby").on("click", backToLobby);
        upgradeOptions.forEach(({ button }, index) =>
            button.addEventListener("click", () => chooseUpgrade(index)));
        $(document).on("keydown keyup", (event) => {
            if (animationFrame === null) return;
            if (handleUpgradeKey(event.originalEvent ?? event)) return;
            if (event.key?.toLowerCase() === "g") {
                event.preventDefault();
                if (event.type === "keydown" && !event.originalEvent?.repeat) toggleGodMode();
                return;
            }
            if (!arrowKeys.has(event.key)) return;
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

    function prepareHud(players) {
        for (const [index, id] of playerIds.entries()) {
            const { card, name, hearts, xpBar } = playerPanels[index];
            name.textContent = players[id].name;
            name.title = players[id].name;
            xpBar.setAttribute("aria-label", players[id].name + " character experience");
            card.style.setProperty("--player-color", playerColors[index]);
            card.classList.toggle("local-player", id === myId);
            hearts.replaceChildren();
        }
    }

    function renderHealth(hearts, { hp, maxHp }) {
        while (hearts.children.length < maxHp) {
            const heart = new Image();
            heart.src = "images/red-heart-svgrepo-com.svg";
            heart.alt = "";
            hearts.append(heart);
        }
        hearts.setAttribute("aria-label", hp + "/" + maxHp + " HP");
        Array.from(hearts.children).forEach((heart, index) => heart.classList.toggle("lost", index >= hp));
    }

    function renderExperience(panel, player) {
        const isMaxLevel = player.xpToNextLevel === 0;
        panel.characterLevel.textContent = isMaxLevel ? "Lv. MAX" : "Lv. " + player.characterLevel;
        panel.xpText.textContent = isMaxLevel ? "" : player.xp + "/" + player.xpToNextLevel + " XP";
        panel.xpBar.max = isMaxLevel ? 1 : player.xpToNextLevel;
        panel.xpBar.value = isMaxLevel ? 1 : player.xp;
        panel.xpBar.setAttribute("aria-valuetext", isMaxLevel ?
            "Maximum character level" : player.xp + " of " + player.xpToNextLevel + " XP");
    }

    function renderUpgradeOffer(offer) {
        upgradePanel.hidden = !offer;
        if (!offer) return;
        upgradeHeading.textContent = "Choose a Lv. " + offer.level + " upgrade";
        offer.options.forEach(({ title, detail }, index) => {
            upgradeOptions[index].name.textContent = title;
            upgradeOptions[index].detail.textContent = detail;
        });
    }

    function showUpgradeStatus(message, duration = 3000) {
        clearTimeout(upgradeFeedbackTimeout);
        upgradeFeedback.hidden = false;
        upgradeFeedback.textContent = message;
        if (duration > 0) upgradeFeedbackTimeout = setTimeout(() => { upgradeFeedback.hidden = true; }, duration);
    }

    function showUpgradeFeedback({ title, savedForNormal }) {
        if (animationFrame === null) return;
        setPendingUpgrade(null);
        showUpgradeStatus(title + (savedForNormal ? " saved for Normal Mode" : " upgraded"));
    }

    function update(nextState) {
        const previous = state?.players;
        const remainingStations = nextState.stationIds;
        if (remainingStations && remainingStations.length !== state?.stationIds?.length) {
            arena.removeCollectedStations(remainingStations);
        }
        state = nextState;
        const localPlayer = state.players[myId];
        const offer = localPlayer.upgradeOffer;
        if (previous?.[myId]?.upgradeOffer?.level !== offer?.level) renderUpgradeOffer(offer);
        if (pendingUpgrade && pendingUpgrade.level !== offer?.level) {
            // An offer only advances after an accepted choice while the player is alive.
            if (localPlayer.hp > 0) showUpgradeFeedback(pendingUpgrade);
            else {
                setPendingUpgrade(null);
                upgradeFeedback.hidden = true;
            }
        }
        if (previous?.[myId]?.score !== localPlayer.score) {
            scoreDisplay.textContent = localPlayer.score;
        }
        for (const [index, id] of playerIds.entries()) {
            const player = state.players[id];
            const panel = playerPanels[index];
            const { hearts, skillLevel, slowStatus, godStatus } = panel;
            if (previous?.[id]?.hp !== player.hp || previous?.[id]?.maxHp !== player.maxHp) {
                renderHealth(hearts, player);
            }
            if (previous?.[id]?.characterLevel !== player.characterLevel || previous?.[id]?.xp !== player.xp) {
                renderExperience(panel, player);
            }
            if (previous?.[id]?.skillLevel !== player.skillLevel) skillLevel.textContent = player.skillLevel;
            if (previous?.[id]?.godMode !== player.godMode) godStatus.hidden = !player.godMode;
            if (previous?.[id]?.slowPercent !== player.slowPercent) {
                slowStatus.hidden = !player.slowPercent;
                if (!slowStatus.hidden) slowStatus.textContent = "Slow −" + player.slowPercent + "%";
            }
        }
    }

    function formatTime(seconds) {
        return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    }

    function setTime(seconds) {
        timeDisplay.textContent = formatTime(seconds);
    }

    function start(initialState, playerId) {
        encounter.reset();
        myId = playerId;
        world = initialState.world;
        playerIds = Object.keys(initialState.players);
        arena.setLayout(world, initialState.terrain);
        const gameArea = BoundingBox(ctx, 0, 0, world.height, world.width);
        gameCharacters = Object.fromEntries(Object.entries(initialState.players).map(([id, player]) => [
            id, Player(ctx, player.x, player.y, gameArea, player.character)
        ]));
        prepareHud(initialState.players);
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
        const { players, gems, monsters, occultists, bestiall_lizards, occultistProjectiles, chests } = state;
        const localPlayer = players[myId];
        const cameraX = Math.max(0, Math.min(world.width - canvas.width, localPlayer.x - canvas.width / 2));
        const cameraY = Math.max(0, Math.min(world.height - canvas.height, localPlayer.y - canvas.height / 2));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(-cameraX, -cameraY);

        arena.draw(cameraX, cameraY, chests);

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
        encounter.draw(state, now);
        ctx.fillStyle = "white";
        ctx.font = "12px Arial";
        for (const [id, player] of Object.entries(players)) {
            const character = gameCharacters[id];
            if (player.skillType === "circle" && player.skillActive) {
                skill.setScale(4.5 * player.circleRadius / 75);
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
            if (player.laserActive && player.hp > 0) {
                laserSprite.update(now);
                for (const angle of player.laserAngles) {
                    ctx.save();
                    ctx.translate(player.x, player.y);
                    ctx.rotate(angle);
                    laserSprite.draw();
                    ctx.restore();
                }
            }
            if (player.direction !== 0) {
                character.move(spriteDirections[player.direction]);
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
        arena.drawMinimap(visiblePlayers, playerColors, chests);
        animationFrame = requestAnimationFrame(drawFrame);
    }

    function stop() {
        if (animationFrame !== null) cancelAnimationFrame(animationFrame);
        animationFrame = null;
        keys.clear();
        lastDirection = 0;
        upgradePanel.hidden = true;
        setPendingUpgrade(null);
        clearTimeout(upgradeFeedbackTimeout);
        upgradeFeedback.hidden = true;
    }

    function finish({ players, maxLevel, elapsedSeconds, outcome }) {
        stop();
        $("#match-outcome").text(outcome).attr("data-outcome", outcome);
        $("#match-duration").text(formatTime(elapsedSeconds));
        const scores = $("#final-scores").empty();
        for (const player of players) {
            const row = $("<tr>").appendTo(scores);
            $("<th>", { scope: "row" }).text(player.name).appendTo(row);
            const level = player.characterLevel === maxLevel ? "MAX" : player.characterLevel;
            for (const value of [player.score, player.timesRescued, player.skillLevel, level]) {
                $("<td>").text(value).appendTo(row);
            }
        }
        $("#game-over-screen").prop("hidden", false);
        $("#back-to-lobby").focus();
    }

    return { init, start, update, setTime, finish, stop, handleUpgradeKey, showUpgradeFeedback };
})();
