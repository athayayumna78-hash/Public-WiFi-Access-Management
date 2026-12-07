
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const fs = require("fs");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

rl.question("Create admin password: ", async (password) => {
    if (password.length < 12) {
        console.log("Password must be at least 12 characters.");
        rl.close();
        return;
    }

    const hash = await bcrypt.hash(password, 12);
    const secret = crypto.randomBytes(32).toString("hex");

    const envPath = ".env";
    let env = fs.readFileSync(envPath, "utf8");

    env = env.replace(
        /^ADMIN_PASSWORD_HASH=.*$/m,
        `ADMIN_PASSWORD_HASH=${hash}`
    );

    env = env.replace(
        /^SESSION_SECRET=.*$/m,
        `SESSION_SECRET=${secret}`
    );

    fs.writeFileSync(envPath, env);

    console.log("\nAdmin configuration saved successfully.");
    console.log("Username: admin");
    console.log("Password hash and session secret saved to .env");

    rl.close();
});
