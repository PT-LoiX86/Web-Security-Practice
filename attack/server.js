const express = require("express");
const https = require("https");
const fs = require("fs");

const app = express();

app.use(express.static("public"));

const sslOptions = {
    key: fs.readFileSync("../certificates/bank.test+1-key.pem"),
    cert: fs.readFileSync("../certificates/bank.test+1.pem")
};

https.createServer(sslOptions, app).listen(4000, () => {
    console.log("=================================");
    console.log("ATTACK WEBSITE");
    console.log("https://attack.test:4000");
    console.log("=================================");
});