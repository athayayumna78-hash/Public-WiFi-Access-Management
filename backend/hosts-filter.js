const fs = require("fs");
const { execFile } = require("child_process");

const HOSTS = "C:\\Windows\\System32\\drivers\\etc\\hosts";
const TAG = "#wifiblok";

function syncHosts(db) {
    db.query("SELECT item_value FROM prohibited_items WHERE item_type = 'site'", (err, rows) => {
        if (err) return console.error("Filter error:", err.message);

        try {
            // 1. Buang baris blokir lama
            const lines = fs.readFileSync(HOSTS, "utf8")
                .split(/\r?\n/)
                .filter(line => !line.includes(TAG));

            // 2. Tambahkan semua situs dari database
            for (const row of rows) {
                const domain = row.item_value.toLowerCase().replace(/^www\./, "");
                lines.push(`0.0.0.0 ${domain} ${TAG}`);
                lines.push(`0.0.0.0 www.${domain} ${TAG}`);
            }

            // 3. Simpan dan segarkan DNS
            fs.writeFileSync(HOSTS, lines.join("\r\n").trimEnd() + "\r\n");
            execFile("ipconfig", ["/flushdns"], () => console.log("Content filter updated."));
        } catch (e) {
            console.error("Gagal menulis hosts. Run as administrator.", e.message);
        }
    });
}

module.exports = syncHosts;