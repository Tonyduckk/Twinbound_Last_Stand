const { randomBytes } = require("node:crypto");
const session = require("express-session");

const MAX_AGE = 10 * 60 * 1000;
const secret = process.env.SESSION_SECRET || randomBytes(32).toString("hex");
const scopes = new Map();
const cookieName = (scope) => `game.sid.${scope}`;

// Each sign-in gets its own cookie name so another tab cannot overwrite it.
function signIn(req, res, next, user) {
    const scope = randomBytes(16).toString("hex");
    const middleware = session({
        name: cookieName(scope),
        secret,
        resave: false,
        saveUninitialized: false,
        rolling: true,
        cookie: { maxAge: MAX_AGE, httpOnly: true, sameSite: "lax", secure: "auto" }
    });

    middleware(req, res, (error) => {
        if (error) return next(error);
        req.session.user = user;
        scopes.set(scope, { middleware, expiresAt: Date.now() + MAX_AGE });
        res.json({ user, sessionScope: scope });
    });
}

function useScope(selectScope) {
    return (req, res, next) => {
        const scope = selectScope(req);
        const entry = scopes.get(scope);
        if (!entry) return next();

        entry.middleware(req, res, (error) => {
            if (error) return next(error);
            if (req.session?.user) {
                req.gameSessionScope = scope;
                entry.expiresAt = Date.now() + MAX_AGE;
            }
            next();
        });
    };
}

function clearScope(res, scope) {
    scopes.delete(scope);
    res.clearCookie(cookieName(scope));
}

// Let each expired scope and its session store be reclaimed.
setInterval(() => {
    const now = Date.now();
    for (const [scope, entry] of scopes) {
        if (entry.expiresAt <= now) scopes.delete(scope);
    }
}, 60000).unref();

module.exports = { signIn, useScope, clearScope };
