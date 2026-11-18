const MatchRoom = (function() {
    const socket = io({ autoConnect: false });
    let myPlayer = null;

    function showRoomList() {
        myPlayer = null;
        $("#room-lobby").hide();
        $("#room-entry").show();
        if ($("#match-game-frame").attr("src")) {
            $("#match-game-page").hide();
            $("#match-game-frame").removeAttr("src");
            $("#game-room-content-page").show();
        }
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
            send("select_character", this.value);
        });
        $("#ready-button").on("click", () => {
            if (myPlayer) send("ready", !myPlayer.ready);
        });
        $("#leave-room-button, #return-to-rooms-button").on("click", () => send("leave_room"));

        socket.on("connect", () => {
            $("#room-message").text("");
            $("#create-room-button").prop("disabled", false);
        });
        socket.on("connect_error", (error) => $("#room-message").text(error.message));
        socket.on("room_list", renderRooms);
        socket.on("room_state", renderLobby);
        socket.on("room_error", (message) => $("#room-message").text(message));
        socket.on("room_left", showRoomList);
        socket.on("game_start", () => {
            $("#game-room-content-page").hide();
            $("#match-game-frame").attr("src", "/game/");
            $("#match-game-page").show();
        });
        socket.on("disconnect", (reason) => {
            if (reason === "io client disconnect") return;
            if (reason === "io server disconnect") {
                window.location.replace("/");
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
