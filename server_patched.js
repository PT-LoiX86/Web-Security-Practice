const express = require("express");
const session = require("express-session");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const https = require("https");
const fs = require("fs");

const app = express();
const db = new Database("bank.db");

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
    session({
        secret: "csrf-demo-secret",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "none",
            secure: true
        }
    })
);

app.use(express.static("public"));

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        username TEXT,
        password TEXT,
        balance INTEGER
    )
`);

db.prepare(`
    INSERT OR REPLACE INTO users
    (id, username, password, balance)
    VALUES (1, 'victim', '123', 1000000)
`).run();

app.post("/login", (req, res) => {
    const user = db.prepare(`
        SELECT * FROM users
        WHERE username = ? AND password = ?
    `).get(req.body.username, req.body.password);

    if (!user) {
        return res.status(401).send("Login failed");
    }

    req.session.userId = user.id;

    // CSRF patch
    req.session.csrfToken = crypto
        .randomBytes(32)
        .toString("hex");

    res.redirect("/bank.html");
});

app.post("/reset-balance", (req, res) => {
    if (!req.session.userId) {
        return res.status(401).send("Not logged in");
    }

    db.prepare(`
        UPDATE users
        SET balance = 1000000
        WHERE id = ?
    `).run(req.session.userId);

    res.redirect("/bank.html");
});

app.post("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/login.html");
    });
});

app.get("/me", (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({
            loggedIn: false
        });
    }

    const user = db.prepare(`
        SELECT username, balance
        FROM users
        WHERE id = ?
    `).get(req.session.userId);

    res.json({
        loggedIn: true,
        username: user.username,
        balance: user.balance,
        csrfToken: req.session.csrfToken
    });
});

app.post("/transfer", (req, res) => {
    if (!req.session.userId) {
        return res.status(401).send("Not logged in");
    }

    // CSRF patch
    if (
        !req.body.csrfToken ||
        req.body.csrfToken !== req.session.csrfToken
    ) {
        console.log(
            `[CSRF BLOCKED] ${req.method} ${req.path} | ` +
            `user=${req.session.userId} | ` +
            `amount=${req.body.amount || "unknown"}`
        );

        return res.status(403).send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>403 Forbidden</title>
            </head>
            <body>
                <h1>403 Forbidden</h1>

                <p>
                    Invalid or missing CSRF token.
                </p>

                <button onclick="location.href='/bank.html'">
                    ← Back
                </button>
            </body>
            </html>
        `);
    }

    const amount = Number(req.body.amount);

    if (!amount || amount <= 0) {
        return res.status(400).send("Invalid amount");
    }

    const result = db.prepare(`
        UPDATE users
        SET balance = balance - ?
        WHERE id = ?
        AND balance >= ?
    `).run(
        amount,
        req.session.userId,
        amount
    );

    if (result.changes === 0) {
        return res.redirect("/bank-failed.html");
    }

    res.redirect(
        `/bank-success.html?amount=${amount}`
    );
});

const sslOptions = {
    key: fs.readFileSync("./certificates/bank.test+1-key.pem"),
    cert: fs.readFileSync("./certificates/bank.test+1.pem")
};

https.createServer(sslOptions, app).listen(3000, () => {
    console.log("=================================");
    console.log("SECURE BANK");
    console.log("https://bank.test:3000");
    console.log("=================================");
}); 