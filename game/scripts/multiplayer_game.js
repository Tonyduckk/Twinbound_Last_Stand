// HW6e's Canvas game uses the connection owned by the parent Match Room.
window.MultiplayerGame = (function() {
    const canvas = $("#arena")[0];
    const ctx = canvas.getContext("2d");
    const arena = ArenaMap(ctx, $("#minimap")[0]);
    const teammateArrow = new Image();
    teammateArrow.src = "images/skill32x32.png";
    // Existing arrow tile, facing left in the sprite sheet.
    const arrowFrame = { x: 512, y: 352, size: 32 };
    const itemSprites = {
        gem: Collection(ctx, "gem"), heal: Collection(ctx, "heal"), respawn: Collection(ctx, "respawn")
    };
    const monsterSprite = Monster(ctx, 200, 400, "goblin");
	const occultistSprite = Monster(ctx, 300, 300, "occultist");
	const bestial_lizardSprite = Monster(ctx, 300, 300, "bestial_lizard");
    const skill = Skill(ctx, 200, 400, "skill_circle");
    const fireballSprite = Fireball(ctx, 0, 0, "skill_fireball");
    const laserSprite = Laserbeam(ctx, 128, 0, "skill_laserbeam");
    const encounter = EncounterSprites(ctx);
    const playerColors = ["#68dfff", "#ffd166"];
    const abilityNames = { melee: "Guard", cone: "Flame Ring", laser: "Blink" };
    const playerPanels = Array.from(document.querySelectorAll(".player-status"), (card) => ({
        card,
        name: card.querySelector(".player-name"),
        respawnIcon: card.querySelector(".respawn-icon"),
        hearts: card.querySelector(".player-hearts"),
        characterLevel: card.querySelector(".character-level"),
        xpText: card.querySelector(".experience-value"),
        xpBar: card.querySelector(".experience-bar"),
        autoAttackLevel: card.querySelector(".auto-attack-level"),
        abilityStatus: card.querySelector(".ability-status"),
        abilityButton: card.querySelector(".ability-button"),
        slowStatus: card.querySelector(".player-slow"),
        godStatus: card.querySelector(".player-god")
    }));
    const scoreDisplay = $("#myscore")[0];
    const timeDisplay = $("#time")[0];
    const bossAlert = document.querySelector("#boss-alert");
    const bossHealth = document.querySelector("#boss-health");
    const bossHp = bossHealth.querySelector("strong");
    const bossHealthBar = bossHealth.querySelector("progress");
    const bossMapKey = document.querySelector(".boss-key");
    const upgradePanel = document.querySelector("#level-up-choices");
    const upgradeHeading = document.querySelector("#upgrade-heading");
    const upgradeFeedback = document.querySelector("#upgrade-feedback");
    const upgradeOptions = Array.from(upgradePanel.querySelectorAll(".upgrade-option"), (button) => ({
        button,
        name: button.querySelector(".upgrade-name"),
        detail: button.querySelector(".upgrade-detail")
    }));
    const upgradeKeys = ["1", "2", "3"];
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
    let sendToggleGodMode;
    let sendActiveSkill;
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
        const request = { level: offer.level, title: option.title };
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

    function castActiveSkill() {
        const player = state?.players[myId];
        if (animationFrame === null || !player?.hp || player.activeSeconds || player.cooldownSeconds) return;
        sendActiveSkill();
    }

    function handleActionKey(event) {
        if (animationFrame === null || event.defaultPrevented ||
            event.ctrlKey || event.metaKey || event.altKey) return false;
        const key = event.code?.startsWith("Digit") ? event.code.slice(5) : event.key;
        const index = upgradeKeys.indexOf(key);
        let action;
        if (index >= 0 && !upgradePanel.hidden) {
            action = () => chooseUpgrade(index);
        } else if (event.code === "KeyG" || event.key?.toLowerCase() === "g") {
            action = sendToggleGodMode;
        } else if ((event.code === "Space" || event.key === " ") &&
            !event.target?.closest?.("button, input, select, textarea, a[href], [contenteditable]")) {
            action = castActiveSkill;
        }
        if (!action) return false;

        event.preventDefault();
        if (event.type === "keydown" && !event.repeat) action();
        return true;
    }

    function init(move, backToLobby, toggleGodMode, selectUpgrade, activateSkill) {
        sendMove = move;
        sendUpgrade = selectUpgrade;
        sendToggleGodMode = toggleGodMode;
        sendActiveSkill = activateSkill;
        $("#back-to-lobby").on("click", backToLobby);
        upgradeOptions.forEach(({ button }, index) =>
            button.addEventListener("click", () => chooseUpgrade(index)));
        for (const { abilityButton } of playerPanels) {
            abilityButton.addEventListener("click", () => {
                castActiveSkill();
                canvas.focus({ preventScroll: true });
            });
        }
        $(document).on("keydown keyup", (event) => {
            if (animationFrame === null) return;
            if (handleActionKey(event.originalEvent ?? event)) return;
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
            const { card, name, hearts, xpBar, abilityButton } = playerPanels[index];
            name.textContent = players[id].name;
            name.title = players[id].name;
            xpBar.setAttribute("aria-label", players[id].name + " character experience");
            card.style.setProperty("--player-color", playerColors[index]);
            card.classList.toggle("local-player", id === myId);
            abilityButton.hidden = id !== myId;
            abilityButton.setAttribute("aria-label", "Cast " + abilityNames[players[id].character] + " (Space)");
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

    function renderAbility(panel, player) {
        let status = "Ready";
        if (player.hp === 0) status = "Down";
        else if (player.activeSeconds) status = "Active " + player.activeSeconds + "s";
        else if (player.cooldownSeconds) status = player.cooldownSeconds + "s cooldown";
        panel.abilityStatus.textContent = abilityNames[player.character] + " · " + status;
        panel.abilityButton.disabled = status !== "Ready";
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

    function showUpgradeFeedback({ title }) {
        if (animationFrame === null) return;
        setPendingUpgrade(null);
        showUpgradeStatus(title + " upgraded");
    }

    function update(nextState) {
        const previous = state?.players;
        const previousLanding = state?.bossLanding;
        const previousBoss = state?.boss_golem[0];
        const remainingStations = nextState.stationIds;
        if (remainingStations && remainingStations.length !== state?.stationIds?.length) {
            arena.removeCollectedStations(remainingStations);
        }
        state = nextState;
        const { bossLanding } = state;
        const boss = state.boss_golem[0];
        if (previousLanding?.seconds !== bossLanding?.seconds) {
            bossAlert.hidden = !bossLanding;
            if (bossLanding) bossAlert.textContent = "Golem arrives at the center in " + bossLanding.seconds + "s";
        }
        if (previousBoss?.hps !== boss?.hps || previousBoss?.maxHp !== boss?.maxHp) {
            bossHealth.hidden = !boss;
            if (boss) {
                const hp = Math.ceil(boss.hps);
                bossHp.textContent = hp + "/" + boss.maxHp;
                bossHealthBar.max = boss.maxHp;
                bossHealthBar.value = boss.hps;
                bossHealthBar.setAttribute("aria-valuetext", hp + " of " + boss.maxHp + " HP");
            }
        }
        bossMapKey.hidden = !(boss || bossLanding);
        const localPlayer = state.players[myId];
        if (previous?.[myId]?.hp === 0 && localPlayer.hp > 0) {
            lastDirection = 0;
            sendDirection();
        }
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
            const { hearts, autoAttackLevel, slowStatus, godStatus } = panel;
            if (previous?.[id]?.hp !== player.hp || previous?.[id]?.maxHp !== player.maxHp) {
                renderHealth(hearts, player);
            }
            if (previous?.[id]?.hasRespawn !== player.hasRespawn) panel.respawnIcon.hidden = !player.hasRespawn;
            if (previous?.[id]?.characterLevel !== player.characterLevel || previous?.[id]?.xp !== player.xp) {
                renderExperience(panel, player);
            }
            if (previous?.[id]?.autoAttackLevel !== player.autoAttackLevel) autoAttackLevel.textContent = player.autoAttackLevel;
            if (previous?.[id]?.hp !== player.hp || previous?.[id]?.activeSeconds !== player.activeSeconds ||
                previous?.[id]?.cooldownSeconds !== player.cooldownSeconds) renderAbility(panel, player);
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

    function drawActiveSkill(player) {
        const effect = player.activeEffect;
        if (!player.activeSeconds && !effect) return;

        ctx.save();
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (effect?.type === "flame") {
            ctx.strokeStyle = "#ffb354";
            ctx.arc(effect.x, effect.y, effect.radius, 0, Math.PI * 2);
        } else if (effect?.type === "blink") {
            ctx.strokeStyle = "#9dcaffb0";
            ctx.lineWidth = 7;
            ctx.lineCap = "round";
            ctx.moveTo(effect.x, effect.y);
            ctx.lineTo(effect.endX, effect.endY);
        } else {
            ctx.strokeStyle = "#9af6ff";
            ctx.arc(player.x, player.y, 28, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
    }

    function drawScene(now) {
        const { players, collection, monsters, occultists, bestiall_lizards, occultistProjectiles, chests } = state;
        const localPlayer = players[myId];
        const cameraX = Math.max(0, Math.min(world.width - canvas.width, localPlayer.x - canvas.width / 2));
        const cameraY = Math.max(0, Math.min(world.height - canvas.height, localPlayer.y - canvas.height / 2));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(-cameraX, -cameraY);

        arena.draw(cameraX, cameraY, chests);

        for (const item of collection) itemSprites[item.type].setXY(item.x, item.y).update(now).draw();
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
            if (player.respawnProgress > 0) {
                ctx.save();
                ctx.strokeStyle = "#ffd166";
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(player.x, player.y, 40, -Math.PI / 2, -Math.PI / 2 + player.respawnProgress * Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
            if (player.circleActive) {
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
            drawActiveSkill(player);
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
        arena.drawMinimap(visiblePlayers, playerColors, chests, state.bossLanding ?? state.boss_golem[0]);
    }

    function drawFrame(now) {
        drawScene(now);
        animationFrame = requestAnimationFrame(drawFrame);
    }

    function stop() {
        if (animationFrame !== null) cancelAnimationFrame(animationFrame);
        animationFrame = null;
        keys.clear();
        lastDirection = 0;
        bossHealth.hidden = true;
        upgradePanel.hidden = true;
        setPendingUpgrade(null);
        clearTimeout(upgradeFeedbackTimeout);
        upgradeFeedback.hidden = true;
    }

    function finish({ players, maxLevel, elapsedSeconds, outcome, reason }) {
        stop();
        if (state) drawScene(performance.now());
        $("#match-outcome").text(outcome).attr("data-outcome", outcome);
        const lossReason = {
            "time-expired": "Time ran out before the Golem was defeated.",
            "team-down": "Both players were knocked out."
        }[reason];
        $("#match-reason").text(lossReason ?? "").prop("hidden", !lossReason);
        $("#match-duration").text(formatTime(elapsedSeconds));
        const scores = $("#final-scores").empty();
        const rankedPlayers = [...players].sort((first, second) => second.score - first.score);
        let rank = 1;
        for (const [index, player] of rankedPlayers.entries()) {
            if (player.score !== rankedPlayers[index - 1]?.score) rank = index + 1;
            const row = $("<tr>").appendTo(scores);
            $("<td>").text(rank).appendTo(row);
            $("<th>", { scope: "row" }).text(player.name).appendTo(row);
            const level = player.characterLevel === maxLevel ? "MAX" : player.characterLevel;
            for (const value of [player.score, player.timesRescued, player.autoAttackLevel, level]) {
                $("<td>").text(value).appendTo(row);
            }
        }
        $("#game-over-screen").prop("hidden", false);
        $("#back-to-lobby").focus();
    }

    return { init, start, update, setTime, finish, stop, handleActionKey, showUpgradeFeedback };
})();
