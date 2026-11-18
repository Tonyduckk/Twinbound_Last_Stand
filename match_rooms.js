const ROOM_CAPACITY = 2;
const CHARACTERS = ["melee", "cone", "laser"];

function registerMatchRooms(io) {
    const rooms = new Map();
    const occupiedAccounts = new Set();
    let nextRoomNumber = 1;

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

    function publishLobby(room) {
        io.to(roomChannel(room.code)).emit("room_state", room);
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
            rooms.delete(room.code);
        } else if (!room.playing) {
            for (const player of room.players) player.ready = false;
            publishLobby(room);
        }
        publishRooms();
    }

    io.on("connection", (socket) => {
        const sendError = (message) => socket.emit("room_error", message);
        const isInRoom = () => occupiedAccounts.has(socket.data.user.username);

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
            const room = rooms.get(socket.data.roomCode);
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
                io.to(roomChannel(room.code)).emit("game_start");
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
