
require("dotenv").config();

const express = require("express");
const path = require("path");
const cors = require("cors");
const mysql = require("mysql2");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const bcrypt = require("bcryptjs");

const createViolationRouter = require("./violation-router");
const syncHosts = require("./hosts-filter");
const createHotspotRouter = require("./hotspot-router");

const app = express();
const PORT = 3000;

// Check required configuration
if (
    !process.env.ADMIN_USERNAME ||
    !process.env.ADMIN_PASSWORD_HASH ||
    !process.env.SESSION_SECRET
) {
    console.error("Admin configuration is incomplete. Check your .env file.");
    process.exit(1);
}

// MySQL connection
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "",
    database: "public_wifi"
});

// MySQL session storage
const sessionStore = new MySQLStore({
    host: "localhost",
    port: 3306,
    user: "root",
    password: "",
    database: "public_wifi",
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000,
    expiration: 30 * 60 * 1000,
    createDatabaseTable: true
});

// Middleware
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    name: "connect.sid",
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: false,
        maxAge: 30 * 60 * 1000
    }
}));

// Database connection
db.connect((err) => {
    if (err) {
        console.error("Database connection failed:", err.message);
        return;
    }

    console.log("Database connected successfully!");

    // Create Wi-Fi rules table
    const createRulesTable = `
        CREATE TABLE IF NOT EXISTS wifi_rules (
            id INT PRIMARY KEY,
            wifi_start TIME NOT NULL,
            wifi_end TIME NOT NULL,
            max_duration INT NOT NULL,
            usage_rules TEXT NOT NULL,
            rules_enabled BOOLEAN NOT NULL DEFAULT TRUE,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP
        )
    `;

    db.query(createRulesTable, (tableError) => {
        if (tableError) {
            console.error("Failed to create Wi-Fi rules table:", tableError.message);
            return;
        }

        const insertDefault = `
            INSERT IGNORE INTO wifi_rules
            (
                id,
                wifi_start,
                wifi_end,
                max_duration,
                usage_rules,
                rules_enabled
            )
            VALUES (
                1,
                '08:00:00',
                '17:00:00',
                120,
                '1. Do not access prohibited websites.
2. Do not use the network for illegal activities.
3. Do not share Wi-Fi access with unauthorized users.
4. Follow the administrator instructions.',
                TRUE
            )
        `;

        db.query(insertDefault, (insertError) => {
            if (insertError) {
                console.error("Failed to initialize Wi-Fi rules:", insertError.message);
                return;
            }

            console.log("Wi-Fi rules database is ready!");

            // Create Wi-Fi rules history table
            const createHistoryTable = `
                CREATE TABLE IF NOT EXISTS wifi_rules_history (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    wifi_start TIME NOT NULL,
                    wifi_end TIME NOT NULL,
                    max_duration INT NOT NULL,
                    usage_rules TEXT NOT NULL,
                    rules_enabled BOOLEAN NOT NULL,
                    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `;

            db.query(createHistoryTable, (historyError) => {
                if (historyError) {
                    console.error("Failed to create history table:", historyError.message);
                    return;
                }

                console.log("Wi-Fi rules history table is ready!");

                // Create prohibited websites/categories table
                const createProhibitedItemsTable = `
                    CREATE TABLE IF NOT EXISTS prohibited_items (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        item_type ENUM('site', 'category') NOT NULL,
                        item_value VARCHAR(255) NOT NULL,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE KEY unique_prohibited_item (item_type, item_value)
                    )
                `;

                db.query(createProhibitedItemsTable, (prohibitedError) => {
                    if (prohibitedError) {
                        console.error(
                            "Failed to create prohibited items table:",
                            prohibitedError.message
                        );
                        return;
                    }

                    console.log("Prohibited websites/categories table is ready!");
                });
            });
        });
    });
});

// Authentication middleware
function requireAdmin(req, res, next) {
    if (!req.session || !req.session.isAdmin) {
        return res.status(401).json({
            success: false,
            message: "Please login as administrator."
        });
    }

    next();
}

// Violation records router
app.use(createViolationRouter(db, requireAdmin));

// Hotspot device detection router
app.use(createHotspotRouter(requireAdmin));

// Protect Admin Dashboard
app.get("/admin.html", (req, res) => {
    if (!req.session || !req.session.isAdmin) {
        return res.redirect("/login.html");
    }

    res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// Protect Wi-Fi Rules page
app.get("/wifi-rules.html", (req, res) => {
    if (!req.session || !req.session.isAdmin) {
        return res.redirect("/login.html");
    }

    res.sendFile(path.join(__dirname, "public", "wifi-rules.html"));
});

// Protect Rules History page
app.get("/wifi-rules-history.html", (req, res) => {
    if (!req.session || !req.session.isAdmin) {
        return res.redirect("/login.html");
    }

    res.sendFile(path.join(__dirname, "public", "wifi-rules-history.html"));
});

// Login API
app.post("/api/login", async (req, res) => {
    const { username, password } = req.body;

    if (
        typeof username !== "string" ||
        typeof password !== "string"
    ) {
        return res.status(400).json({
            success: false,
            message: "Username and password are required."
        });
    }

    try {
        const validUsername =
            username === process.env.ADMIN_USERNAME;

        const validPassword = await bcrypt.compare(
            password,
            process.env.ADMIN_PASSWORD_HASH
        );

        if (!validUsername || !validPassword) {
            return res.status(401).json({
                success: false,
                message: "Incorrect username or password."
            });
        }

        req.session.regenerate((err) => {
            if (err) {
                return res.status(500).json({
                    success: false,
                    message: "Unable to create login session."
                });
            }

            req.session.isAdmin = true;

            req.session.save((saveError) => {
                if (saveError) {
                    return res.status(500).json({
                        success: false,
                        message: "Unable to save login session."
                    });
                }

                res.json({
                    success: true,
                    message: "Login successful!"
                });
            });
        });

    } catch (error) {
        console.error("Login error:", error.message);

        res.status(500).json({
            success: false,
            message: "An error occurred during login."
        });
    }
});

// Logout API
app.post("/api/logout", requireAdmin, (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Logout failed."
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
});

// Registration API
app.post("/api/register", (req, res) => {
    const {
        visitor_name,
        device_name,
        mac_address
    } = req.body;

    if (
        typeof visitor_name !== "string" ||
        typeof device_name !== "string" ||
        !visitor_name.trim() ||
        !device_name.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: "Visitor name and device name are required."
        });
    }

    const macAddress =
        typeof mac_address === "string" && mac_address.trim()
            ? mac_address.trim()
            : null;

    if (macAddress) {
        const checkSql = `
            SELECT id FROM users
            WHERE mac_address = ?
            AND status = 'blocked'
            LIMIT 1
        `;

        db.query(checkSql, [macAddress], (checkError, results) => {
            if (checkError) {
                console.error("Block check error:", checkError.message);

                return res.status(500).json({
                    success: false,
                    message: "Unable to verify device status."
                });
            }

            if (results.length > 0) {
                return res.status(403).json({
                    success: false,
                    message: "This device has been blocked."
                });
            }

            insertRegistration();
        });
    } else {
        insertRegistration();
    }

    function insertRegistration() {
        const sql = `
            INSERT INTO users
            (visitor_name, device_name, mac_address)
            VALUES (?, ?, ?)
        `;

        db.query(
            sql,
            [
                visitor_name.trim(),
                device_name.trim(),
                macAddress
            ],
            (err, result) => {
                if (err) {
                    console.error("Registration error:", err.message);

                    return res.status(500).json({
                        success: false,
                        message: "Registration failed."
                    });
                }

                res.status(201).json({
                    success: true,
                    message: "Registration successful!",
                    userId: result.insertId
                });
            }
        );
    }
});

// Check registration status (guest)
app.get("/api/registration-status/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            success: false,
            message: "Invalid registration ID."
        });
    }

    const sql = `
        SELECT status
        FROM users
        WHERE id = ?
        LIMIT 1
    `;

    db.query(sql, [id], (err, results) => {
        if (err) {
            console.error("Status check error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Unable to check registration status."
            });
        }

        if (results.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Registration not found."
            });
        }

        res.json({
            success: true,
            status: results[0].status
        });
    });
});

// Get registered devices (admin only)
app.get("/api/devices", requireAdmin, (req, res) => {
    const sql = `
        SELECT id, visitor_name, device_name,
               mac_address, created_at, status
        FROM users
        ORDER BY created_at DESC
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Retrieval error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Failed to retrieve device data."
            });
        }

        res.json({
            success: true,
            devices: results
        });
    });
});

// Update device status (admin only)
app.patch("/api/devices/:id/status", requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            success: false,
            message: "Invalid device ID."
        });
    }

    const allowedStatuses = [
        "approved",
        "rejected",
        "blocked"
    ];

    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
            success: false,
            message: "Invalid device status."
        });
    }

    const sql = `
        UPDATE users
        SET status = ?
        WHERE id = ?
    `;

    db.query(sql, [status, id], (err, result) => {
        if (err) {
            console.error("Status update error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Failed to update device status."
            });
        }

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Device not found."
            });
        }

        res.json({
            success: true,
            message: `Device status changed to ${status}.`
        });
    });
});

// Get Wi-Fi rules (admin only)
app.get("/api/wifi-rules", requireAdmin, (req, res) => {
    const sql = `
        SELECT
            wifi_start,
            wifi_end,
            max_duration,
            usage_rules,
            rules_enabled
        FROM wifi_rules
        WHERE id = 1
        LIMIT 1
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Get Wi-Fi rules error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Failed to retrieve Wi-Fi rules."
            });
        }

        if (results.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Wi-Fi rules not found."
            });
        }

        const rules = results[0];

        res.json({
            success: true,
            wifi_start: String(rules.wifi_start).slice(0, 5),
            wifi_end: String(rules.wifi_end).slice(0, 5),
            max_duration: rules.max_duration,
            usage_rules: rules.usage_rules,
            rules_enabled: Boolean(rules.rules_enabled)
        });
    });
});

// Save Wi-Fi rules and record history (admin only)
app.put("/api/wifi-rules", requireAdmin, (req, res) => {
    const {
        wifiStart,
        wifiEnd,
        maxDuration,
        usageRules,
        rulesEnabled
    } = req.body;

    const validTime = (value) =>
        typeof value === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

    if (!validTime(wifiStart) || !validTime(wifiEnd)) {
        return res.status(400).json({
            success: false,
            message: "Invalid Wi-Fi operating time."
        });
    }

    if (
        !Number.isInteger(maxDuration) ||
        maxDuration < 1 ||
        maxDuration > 1440
    ) {
        return res.status(400).json({
            success: false,
            message: "Maximum duration must be between 1 and 1440 minutes."
        });
    }

    if (
        typeof usageRules !== "string" ||
        !usageRules.trim() ||
        usageRules.length > 5000
    ) {
        return res.status(400).json({
            success: false,
            message: "Usage rules are required and must not exceed 5000 characters."
        });
    }

    if (typeof rulesEnabled !== "boolean") {
        return res.status(400).json({
            success: false,
            message: "Invalid rules status."
        });
    }

    const updateSql = `
        UPDATE wifi_rules
        SET
            wifi_start = ?,
            wifi_end = ?,
            max_duration = ?,
            usage_rules = ?,
            rules_enabled = ?
        WHERE id = 1
    `;

    const values = [
        wifiStart,
        wifiEnd,
        maxDuration,
        usageRules.trim(),
        rulesEnabled
    ];

    db.query(updateSql, values, (updateError) => {
        if (updateError) {
            console.error("Save Wi-Fi rules error:", updateError.message);

            return res.status(500).json({
                success: false,
                message: "Failed to save Wi-Fi rules."
            });
        }

        const historySql = `
            INSERT INTO wifi_rules_history
            (
                wifi_start,
                wifi_end,
                max_duration,
                usage_rules,
                rules_enabled
            )
            VALUES (?, ?, ?, ?, ?)
        `;

        db.query(historySql, values, (historyError) => {
            if (historyError) {
                console.error("Save history error:", historyError.message);

                return res.status(500).json({
                    success: false,
                    message: "Rules were updated, but history could not be saved."
                });
            }

            res.json({
                success: true,
                message: "Wi-Fi rules and history saved successfully!"
            });
        });
    });
});

// Get Wi-Fi rules history (admin only)
app.get("/api/wifi-rules-history", requireAdmin, (req, res) => {
    const sql = `
        SELECT
            id,
            wifi_start,
            wifi_end,
            max_duration,
            usage_rules,
            rules_enabled,
            changed_at
        FROM wifi_rules_history
        ORDER BY changed_at DESC, id DESC
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Get history error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Failed to retrieve Wi-Fi rules history."
            });
        }

        res.json({
            success: true,
            history: results
        });
    });
});

// Get prohibited websites/categories (admin only)
app.get("/api/prohibited-items", requireAdmin, (req, res) => {
    const sql = `
        SELECT id, item_type, item_value, created_at
        FROM prohibited_items
        ORDER BY created_at DESC, id DESC
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Get prohibited items error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Failed to retrieve prohibited items."
            });
        }

        res.json({
            success: true,
            items: results
        });
    });
});

// Add a prohibited website/category (admin only)
app.post("/api/prohibited-items", requireAdmin, (req, res) => {
    const { itemType, itemValue } = req.body;

    if (!["site", "category"].includes(itemType)) {
        return res.status(400).json({
            success: false,
            message: "Choose either site or category."
        });
    }

    if (
        typeof itemValue !== "string" ||
        !itemValue.trim() ||
        itemValue.trim().length > 255
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter a value with a maximum of 255 characters."
        });
    }

    const cleanValue = itemValue.trim();

    if (itemType === "site") {
        const domainPattern =
            /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

        if (!domainPattern.test(cleanValue)) {
            return res.status(400).json({
                success: false,
                message: "Enter a domain only, for example: example.com"
            });
        }
    }

    const sql = `
        INSERT INTO prohibited_items (item_type, item_value)
        VALUES (?, ?)
    `;

    db.query(sql, [itemType, cleanValue], (err, result) => {
        if (err) {
            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    success: false,
                    message: "This item is already in the prohibited list."
                });
            }

            console.error("Add prohibited item error:", err.message);

            return res.status(500).json({
                success: false,
                message: "Failed to add prohibited item."
            });
        }

        syncHosts(db);

        res.status(201).json({
            success: true,
            message: "Prohibited item added successfully!",
            id: result.insertId
        });
    });
});

// Delete a prohibited website/category (admin only)
app.delete("/api/prohibited-items/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            success: false,
            message: "Invalid prohibited item ID."
        });
    }

    db.query(
        "DELETE FROM prohibited_items WHERE id = ?",
        [id],
        (err, result) => {
            if (err) {
                console.error("Delete prohibited item error:", err.message);

                return res.status(500).json({
                    success: false,
                    message: "Failed to delete prohibited item."
                });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Prohibited item not found."
                });
            }

            syncHosts(db);
            res.json({
                success: true,
                message: "Prohibited item deleted successfully."
            });
        }
    );
});

// Serve frontend files
app.use(express.static(path.join(__dirname, "public")));

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log("Server is accessible from local network.");
});
