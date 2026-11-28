const express = require("express");

// Additional packages for handling authentication
const argon2 = require("argon2");
const fs = require("fs");
const path = require("path");
const { createServer } = require("node:http");
const { Server } = require("socket.io");
const registerMatchRooms = require("./match_rooms");
const gameSessions = require("./game_sessions");

// Create the Express app
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const usersFile = path.join(__dirname, "data", "users.json");

function readUsers() {
    return JSON.parse(fs.readFileSync(usersFile, "utf8"));
}

function saveUsers(users) {
    const temporaryFile = usersFile + "." + process.pid + ".tmp";
    try {
        fs.writeFileSync(temporaryFile, JSON.stringify(users, null, " "));
        fs.renameSync(temporaryFile, usersFile);
    } finally {
        fs.rmSync(temporaryFile, { force: true });
    }
}

// Use the json middleware to parse JSON data
app.use(express.json());

const useHeaderSession = gameSessions.useScope((req) => req.get("X-Game-Session"));
io.engine.use(gameSessions.useScope((req) => req._query?.scope));

io.use((socket, next) => {
    const user = socket.request.session?.user;
    if (!user) {
        const error = new Error("Your session ended. Please sign in again.");
        error.data = { code: "SESSION_ENDED" };
        return next(error);
    }

    socket.data.user = user;
    socket.join(`session:${socket.request.sessionID}`);
    socket.use((_event, allow) => {
        socket.request.session.reload((error) => {
            if (error || socket.request.session.user?.username !== user.username) {
                socket.disconnect(true);
                return;
            }
            allow();
        });
    });
    next();
});
registerMatchRooms(io);

// The entry page reads the current tab's scope before opening single-player.
app.get(["/game/", "/game/gem_rush.html"], (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.sendFile(path.join(__dirname, "game", "entry.html"));
});

// Use the same scoped cookie for the gameplay page and its relative assets.
app.use("/game/session/:scope",
    gameSessions.useScope((req) => req.params.scope),
    (req, res, next) => {
        res.set("Cache-Control", "no-store");
        if (!req.session?.user) return res.redirect("/");
        next();
    },
    express.static(path.join(__dirname, "game"), { index: "gem_rush.html" })
);
app.use("/game", (_req, res) => res.redirect("/"));

// Use the Lab 5 login page as the project entry point.
app.use(express.static(path.join(__dirname, "public")));

// This helper function checks whether the text only contains word characters
function containWordCharsOnly(text) {
    return /^\w+$/.test(text);
}

// Handle the /register endpoint
app.post("/register", async (req, res) => {
    //
    // C. Reading the json input
    //

    // Get the JSON data from the body
    const { username, avatar, name, password } = req.body;

    //
    // D. Reading the users.json file
    //

    // Add your code here
    const users = readUsers();
    //
    // E. Checking for the user data correctness
    //
    if (!username){
        res.json({ error: "Username cannot be empty." });
        return;
    }
    if (!avatar){
        res.json({ error: "avatar cannot be empty." });
        return;
    }
    if (!name){
        res.json({ error: "name cannot be empty." });
        return;
    }
    if (!password){
        res.json({ error: "password cannot be empty." });
        return;
    }
    if (!containWordCharsOnly(username)){
        res.json({ error: "The username can only contain underscores, letters, or numbers." });
        return;
    }
    if (username in users){
        res.json({ error: "username already exists." });
        return;
    }
    // Add your code here

    //
    // G. Adding the new user account
    //

    // Hash the password
    const hash = await argon2.hash(password);

    // Add your code here
    const latestUsers = readUsers();
    if (username in latestUsers) return res.json({ error: "username already exists." });
    latestUsers[username] = { name, avatar, password: hash };
    //
    // H. Saving the users.json file
    //

    // Add your code here
    saveUsers(latestUsers);
    //
    // I. Sending a success response to the browser
    //
 
    res.json({ success: true });
});

// Handle the /signin endpoint
app.post("/signin", async (req, res, next) => {
    res.set("Cache-Control", "no-store");

    // Get the JSON data from the body
    const { username, password } = req.body;

    //
    // D. Reading the users.json file
    //

    // Add your code here
    const users = readUsers();
    //
    // E. Checking for username/password
    //

    // Add your code here
    if (!(username in users)){
        res.json({ error: "Incorrect username/password." });
        return;
    }
    // REPLACE THIS CODE WITH YOUR CODE
    const user = users[username];

    // If password is incorrect, return an error
    const verified = await argon2.verify(user.password, password);
    if (!verified) {
        res.json({ error: "Incorrect username/password." });
        return;
    }

    //
    // G. Sending a success response with the user account
    //

    // Add your code here
    gameSessions.signIn(req, res, next, {
        username, avatar: user.avatar, name: user.name,
        guideSeen: readUsers()[username]?.guideSeen === true
    });
});

// Handle the /validate endpoint
app.get("/validate", useHeaderSession, (req, res) => {
    res.set("Cache-Control", "no-store");

    //
    // B. Getting req.session.user
    //

    // Add your code here
    const user = req.session?.user;
    if (!user) {
        res.json({ error: "You have not signed in." });
        return;
    }

    //
    // D. Sending a success response with the user account
    //

    res.json({ user: {
        username: user.username, avatar: user.avatar, name: user.name,
        guideSeen: readUsers()[user.username]?.guideSeen === true
    } });
});

app.post("/guide/seen", useHeaderSession, (req, res) => {
    const username = req.session?.user?.username;
    if (!username) return res.status(401).json({ error: "You have not signed in." });

    const users = readUsers();
    if (!Object.hasOwn(users, username)) return res.status(401).json({ error: "You have not signed in." });
    if (!users[username].guideSeen) {
        users[username].guideSeen = true;
        saveUsers(users);
    }
    res.json({ success: true });
});

// Handle the /signout endpoint
app.get("/signout", useHeaderSession, (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!req.session?.user) return res.json({ success: true });

    const sessionId = req.sessionID;
    req.session.destroy((error) => {
        if (error) return res.status(500).json({ error: "Unable to sign out." });
        gameSessions.clearScope(res, req.gameSessionScope);
        io.in(`session:${sessionId}`).disconnectSockets();
        res.json({ success: true });
    });
});

// Use a web server to listen at port 8000
const port = process.env.PORT || 8000;
httpServer.listen(port, () => {
    console.log(`The game server has started at http://localhost:${port}`);
});
