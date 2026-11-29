const MatchRoom = (function() {
    const socket = io({ autoConnect: false });
    const characterIntros = {
        melee: {
            attack: "Strikes in a circle. Auto Attack upgrades widen the strike and increase damage.",
            active: "Guard grants 5 seconds of invulnerability, followed by a 15-second cooldown."
        },
        cone: {
            attack: "Fires toward your last movement direction. Auto Attack upgrades add fireballs to the spread.",
            active: "Flame Ring pushes nearby small monsters away in all directions and leaves their HP intact. Cooldown is 15 seconds."
        },
        laser: {
            attack: "Fires a continuous beam. Auto Attack upgrades add a beam in a new direction.",
            active: "Blink moves you forward up to 220 px and stops at the edge of a pond or rock. Cooldown is 15 seconds."
        }
    };
    let myPlayer = null;
    let matchId = null;
    let game = null;

    function closeGame() {
        if (matchId === null) return;
        game?.stop();
        game = null;
        matchId = null;
        $("#match-game-page").hide();
        $("#match-game-frame").removeAttr("src");
        $("#game-room-content-page").show();
        Music.play("room");
    }

    function showRoomList() {
        closeGame();
        myPlayer = null;
        $("#room-lobby").hide();
        $("#room-entry").show();
    }

    function loadGame(id) {
        matchId = id;
        $("#game-room-content-page").hide();
        $("#match-game-frame").attr("src", TabSession.gameUrl("multiplayer.html"));
        $("#match-game-page").show();
    }

    function connectGameFrame() {
        if (matchId === null) return;
        if (this.contentWindow.location.pathname === "/") {
            GameRoom.sessionEnded();
            return;
        }
        const frameGame = this.contentWindow.MultiplayerGame;
        if (!frameGame || frameGame === game) return;

        const id = matchId;
        game = frameGame;
        game.init(
            (direction) => {
                if (socket.connected && id === matchId) socket.emit("move", id, direction);
            },
            closeGame,
            () => {
                if (socket.connected && id === matchId) socket.emit("toggle_god_mode", id);
            },
            (level, optionIndex, onResult) => {
                if (!socket.connected || id !== matchId) {
                    onResult({ error: "The match connection has ended." });
                    return;
                }
                socket.emit("select_upgrade", id, level, optionIndex, onResult);
            },
            () => {
                if (socket.connected && id === matchId) socket.emit("activate_skill", id);
            }
        );
        socket.emit("game_loaded", id);
    }

    function renderCharacterIntro(character) {
        const intro = characterIntros[character];
        $("#character-attack").text(intro.attack);
        $("#character-active").text(intro.active);
    }

    function renderRooms(rooms) {
        const list = $("#room-list").empty();
        if (rooms.length === 0) {
            $("<li>").text("No rooms yet.").appendTo(list);
        }

        for (const room of rooms) {
            const full = room.playerCount >= room.capacity;
            const status = room.playing ? "In Game" : full ? "Full" : "Join Room";
            const item = $("<li>").addClass("room-list-item").appendTo(list);
            $("<span>").text(`Room ${room.code} (${room.playerCount}/${room.capacity})`).appendTo(item);
            $("<button>", { type: "button" })
                .text(status)
                .attr("aria-label", `${status} ${room.code}`)
                .prop("disabled", room.playing || full)
                .on("click", () => send("join_room", room.code))
                .appendTo(item);
        }
    }

    function renderLobby(room) {
        myPlayer = room.players.find((player) => player.id === socket.id);
        if (!myPlayer) return;

        $("#room-entry").hide();
        $("#room-lobby").show();
        $("#room-code").text(room.code);
        $("#room-message").text("");
        const list = $("#room-players").empty();
        const select = $("#character-select");
        const characterName = (id) => select.find(`option[value="${id}"]`).text();

        for (const player of room.players) {
            const name = player.id === socket.id ? `${player.name} (You)` : player.name;
            const status = player.ready ? "Ready" : "Not Ready";
            $("<li>").text(`${name} · ${characterName(player.character)} · ${status}`).appendTo(list);
        }
        if (room.players.length === 1) {
            $("<li>").text("Waiting for a teammate…").appendTo(list);
        }
        select.val(myPlayer.character).prop("disabled", room.playing);
        renderCharacterIntro(myPlayer.character);
        $("#ready-button").text(myPlayer.ready ? "Cancel Ready" : "Ready")
            .prop("disabled", room.playing);
    }

    function send(event, ...args) {
        if (!socket.connected) return;
        $("#room-message").text("");
        socket.emit(event, ...args);
    }

    function init() {
        $("#create-room-button").on("click", () => send("create_room"));
        $("#character-select").on("change", function() {
            renderCharacterIntro(this.value);
            send("select_character", this.value);
        });
        $("#ready-button").on("click", () => {
            if (myPlayer) send("ready", !myPlayer.ready);
        });
        $("#leave-room-button, #return-to-rooms-button").on("click", () => send("leave_room"));
        $("#match-game-frame").on("load", connectGameFrame);
        $("#music-toggle").on("click", (event) => {
            if (!game || !event.originalEvent?.detail) return;
            document.getElementById("match-game-frame").contentDocument?.activeElement?.focus();
        });
        // Keyboard events in the outer page do not reach the game iframe.
        document.addEventListener("keydown", (event) => game?.handleActionKey(event));

        socket.on("connect", () => {
            $("#room-message").text("");
            $("#create-room-button").prop("disabled", false);
        });
        socket.on("connect_error", (error) => {
            if (error.data?.code === "SESSION_ENDED") {
                GameRoom.sessionEnded();
                return;
            }
            $("#room-message").text(error.message);
        });
        socket.on("room_list", renderRooms);
        socket.on("room_state", renderLobby);
        socket.on("room_error", (message) => $("#room-message").text(message));
        socket.on("room_left", showRoomList);
        socket.on("game_loading", loadGame);
        socket.on("game_start", (state) => {
            if (!game) return;
            game.start(state, socket.id);
            Music.play("battle");
        });
        socket.on("game_state", (state) => {
            if (!game) return;
            game.update(state);
            if (state.boss_golem?.length) Music.play("boss");
        });
        socket.on("upgrade_applied", (applied) => game?.showUpgradeFeedback(applied));
        socket.on("time_update", (seconds) => game?.setTime(seconds));
        socket.on("game_over", (result) => {
            if (!game) return;
            game.finish(result);
            Music.play(result.outcome === "Win" ? "victory" : "defeat");
        });
        socket.on("game_cancelled", (message) => {
            closeGame();
            $("#room-message").text(message);
        });
        socket.on("disconnect", (reason) => {
            if (reason === "io client disconnect") return;
            if (reason === "io server disconnect") {
                GameRoom.sessionEnded();
                return;
            }
            showRoomList();
            $("#room-list").empty();
            $("#create-room-button").prop("disabled", true);
            $("#room-message").text("Connection lost. Reconnecting…");
        });
    }

    function connect() {
        $("#room-message").text("Connecting to match rooms…");
        socket.io.opts.query = { scope: TabSession.getScope() };
        socket.connect();
    }

    function disconnect() {
        socket.disconnect();
        showRoomList();
        $("#room-list").empty();
        $("#create-room-button").prop("disabled", true);
        $("#room-message").text("");
    }

    return { init, connect, disconnect };
})();
