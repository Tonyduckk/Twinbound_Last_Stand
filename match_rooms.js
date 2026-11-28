const createMultiplayerMatch = require("./multiplayer_match");

const ROOM_CAPACITY = 2;
const CHARACTERS = ["melee", "cone", "laser"];
const GAME_LOAD_TIMEOUT = 20000;

function registerMatchRooms(io) {
    const rooms = new Map();
    const occupiedAccounts = new Set();
    let nextRoomNumber = 1;
    let nextMatchId = 1;

    const roomChannel = (code) => `match:${code}`;

    function roomList() {
        return Array.from(rooms.values(), (room) => ({
            code: room.code,
            playerCount: room.players.length,
            capacity: ROOM_CAPACITY,
            playing: room.playing
        }));
    }

    function publishRooms() {
        io.emit("room_list", roomList());
    }

    function publishLobby({ code, playing, players }) {
        io.to(roomChannel(code)).emit("room_state", { code, playing, players });
    }

    function resetMatch(room) {
        if (room.match) {
            clearTimeout(room.match.loadTimeout);
            room.match.game.stop();
            delete room.match;
        }
        room.playing = false;
        for (const player of room.players) player.ready = false;
    }

    function cancelMatch(room, message) {
        resetMatch(room);
        publishLobby(room);
        publishRooms();
        io.to(roomChannel(room.code)).emit("game_cancelled", message);
    }

    function prepareMatch(room) {
        const channel = io.to(roomChannel(room.code));
        const game = createMultiplayerMatch(
            room.players,
            (event, data) => channel.emit(event, data),
            () => {
                resetMatch(room);
                publishLobby(room);
                publishRooms();
            }
        );
        room.match = {
            id: nextMatchId++,
            game,
            loadedPlayers: new Set(),
            loadTimeout: setTimeout(() => {
                cancelMatch(room, "The game did not finish loading. Ready up to try again.");
            }, GAME_LOAD_TIMEOUT)
        };
        channel.emit("game_loading", room.match.id);
    }

    function joinRoom(socket, room) {
        room.players.push({
            id: socket.id,
            name: socket.data.user.name,
            character: CHARACTERS[0],
            ready: false
        });
        occupiedAccounts.add(socket.data.user.username);
        socket.data.roomCode = room.code;
        socket.join(roomChannel(room.code));
        publishLobby(room);
        publishRooms();
    }

    function leaveRoom(socket) {
        const room = rooms.get(socket.data.roomCode);
        if (!room) return;

        socket.leave(roomChannel(room.code));
        delete socket.data.roomCode;
        occupiedAccounts.delete(socket.data.user.username);
        room.players = room.players.filter((player) => player.id !== socket.id);

        if (room.players.length === 0) {
            resetMatch(room);
            rooms.delete(room.code);
        } else if (room.match) {
            cancelMatch(room, "Your teammate left the match.");
            return;
        } else {
            for (const player of room.players) player.ready = false;
            publishLobby(room);
        }
        publishRooms();
    }

    io.on("connection", (socket) => {
        const sendError = (message) => socket.emit("room_error", message);
        const isInRoom = () => occupiedAccounts.has(socket.data.user.username);
        const currentRoom = () => rooms.get(socket.data.roomCode);

        socket.emit("room_list", roomList());

        socket.on("create_room", () => {
            if (isInRoom()) return sendError("Your account is already in a room.");

            const code = String(nextRoomNumber++).padStart(3, "0");
            const room = { code, playing: false, players: [] };
            rooms.set(code, room);
            joinRoom(socket, room);
        });

        socket.on("join_room", (code) => {
            if (isInRoom()) return sendError("Your account is already in a room.");

            const room = rooms.get(code);
            if (!room) return sendError("This room no longer exists.");
            if (room.playing) return sendError("This match has already started.");
            if (room.players.length >= ROOM_CAPACITY) return sendError("This room is full.");

            joinRoom(socket, room);
        });

        function getWaitingRoom() {
            const room = currentRoom();
            if (room && !room.playing) return room;
        }

        socket.on("select_character", (character) => {
            const room = getWaitingRoom();
            if (!room || !CHARACTERS.includes(character)) return;

            const player = room.players.find((entry) => entry.id === socket.id);
            if (player.character === character) return;
            player.character = character;
            player.ready = false;
            publishLobby(room);
        });

        socket.on("ready", (ready) => {
            const room = getWaitingRoom();
            if (!room || typeof ready !== "boolean") return;

            const player = room.players.find((entry) => entry.id === socket.id);
            player.ready = ready;
            room.playing = room.players.length === ROOM_CAPACITY &&
                room.players.every((entry) => entry.ready);
            publishLobby(room);

            if (room.playing) {
                publishRooms();
                prepareMatch(room);
            }
        });

        socket.on("game_loaded", (matchId) => {
            const match = currentRoom()?.match;
            if (!match || match.id !== matchId || match.loadedPlayers.has(socket.id)) return;
            match.loadedPlayers.add(socket.id);

            if (match.loadedPlayers.size === ROOM_CAPACITY) {
                clearTimeout(match.loadTimeout);
                match.game.start();
            }
        });

        socket.on("move", (matchId, direction) => {
            const match = currentRoom()?.match;
            if (match && match.id === matchId) match.game.move(socket.id, direction);
        });

        socket.on("toggle_god_mode", (matchId) => {
            const match = currentRoom()?.match;
            if (match && match.id === matchId) match.game.toggleGodMode(socket.id);
        });

        socket.on("activate_skill", (matchId) => {
            const match = currentRoom()?.match;
            if (match && match.id === matchId) match.game.activateSkill(socket.id);
        });

        socket.on("select_upgrade", (matchId, level, optionIndex, reply) => {
            const match = currentRoom()?.match;
            if (!match || match.id !== matchId) {
                if (typeof reply === "function") reply({ error: "This match has ended." });
                return;
            }
            const applied = match.game.selectUpgrade(socket.id, level, optionIndex);
            if (typeof reply === "function") {
                reply(applied ? { applied } : { error: "That upgrade is no longer available." });
            } else if (applied) {
                socket.emit("upgrade_applied", applied);
            }
        });

        socket.on("leave_room", () => {
            leaveRoom(socket);
            socket.emit("room_left");
        });

        socket.on("disconnect", () => leaveRoom(socket));
    });
}

module.exports = registerMatchRooms;
