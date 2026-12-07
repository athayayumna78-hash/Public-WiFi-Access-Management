
const Database = require("better-sqlite3");
const path = require("path");

// Membuat atau membuka database
const db = new Database(
    path.join(__dirname, "wifi_management.db")
);

// Membuat tabel perangkat pengunjung
db.exec(`
    CREATE TABLE IF NOT EXISTS devices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        visitor_name TEXT NOT NULL,
        device_name TEXT NOT NULL,
        mac_address TEXT,
        ip_address TEXT,
        status TEXT DEFAULT 'Pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

console.log("Database SQLite berhasil terhubung!");

module.exports = db;
