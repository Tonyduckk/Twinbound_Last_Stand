const express = require("express");

// Additional packages for handling authentication
const argon2 = require("argon2");
const fs = require("fs");
const path = require("path");
const session = require("express-session");
const { createServer } = require("node:http");
const { Server } = require("socket.io");
const registerMatchRooms = require("./match_rooms");

// Create the Express app
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const usersFile = path.join(__dirname, "data", "users.json");

// Use the json middleware to parse JSON data
app.use(express.json());

// Use the session middleware to maintain sessions
const gameSession = session({
    secret: "game",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { maxAge: 300000 }
});
app.use(gameSession);
io.engine.use(gameSession);

io.use((socket, next) => {
    const user = socket.request.session?.user;
    if (!user) return next(new Error("Please sign in to view rooms."));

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

// Only signed-in users can open the Lab 3 game and its assets.
app.use("/game", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!req.session.user) return res.redirect("/");
    next();
}, express.static(path.join(__dirname, "game"), { index: "gem_rush.html" }));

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
    const users = JSON.parse(fs.readFileSync(usersFile, "utf8"));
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
    users[username] = {name, avatar, password: hash}; 
    //
    // H. Saving the users.json file
    //

    // Add your code here
    fs.writeFileSync(usersFile, JSON.stringify(users, null, " "));
    //
    // I. Sending a success response to the browser
    //
 
    res.json({ success: true });
});

// Handle the /signin endpoint
app.post("/signin", async (req, res) => {
    // Get the JSON data from the body
    const { username, password } = req.body;

    //
    // D. Reading the users.json file
    //

    // Add your code here
    const users = JSON.parse(fs.readFileSync(usersFile, "utf8"));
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
    req.session.user = {username, avatar: user.avatar, name: user.name};
    res.json({ user: {username, avatar: user.avatar, name: user.name} });
});

// Handle the /validate endpoint
app.get("/validate", (req, res) => {

    //
    // B. Getting req.session.user
    //

    // Add your code here
    const user = req.session.user;
    if (!user) {
        res.json({ error: "You have not signed in." });
        return;
    }

    //
    // D. Sending a success response with the user account
    //

    res.json({ user: {username: user.username, avatar: user.avatar, name: user.name} });
});

// Handle the /signout endpoint
app.get("/signout", (req, res) => {
    const sessionId = req.sessionID;
    req.session.destroy((error) => {
        if (error) return res.status(500).json({ error: "Unable to sign out." });
        res.clearCookie("connect.sid");
        io.in(`session:${sessionId}`).disconnectSockets();
        res.json({ success: true });
    });
});

// Use a web server to listen at port 8000
const port = process.env.PORT || 8000;
httpServer.listen(port, () => {
    console.log(`The game server has started at http://localhost:${port}`);
});
