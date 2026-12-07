
const express = require("express");
const { execFile } = require("child_process");

function createHotspotRouter(requireAdmin) {
    const router = express.Router();

    router.get("/api/hotspot-devices", requireAdmin, (req, res) => {
        const script = `
            Get-NetNeighbor -AddressFamily IPv4 |
            Where-Object {
                $_.IPAddress -like '192.168.137.*' -and
                $_.IPAddress -ne '192.168.137.255' -and
                $_.LinkLayerAddress -ne 'FF-FF-FF-FF-FF-FF'
            } |
            Select-Object IPAddress, LinkLayerAddress, State |
            ConvertTo-Json -Compress
        `;

        execFile(
            "powershell.exe",
            ["-NoProfile", "-Command", script],
            { encoding: "utf8", timeout: 10000, maxBuffer: 1024 * 1024 },
            (error, stdout) => {
                if (error) {
                    console.error("Hotspot detection error:", error.message);

                    return res.status(500).json({
                        success: false,
                        message: "Unable to read hotspot devices."
                    });
                }

                try {
                    const output = stdout.trim();
                    const parsed = output ? JSON.parse(output) : [];

                    const devices = (Array.isArray(parsed) ? parsed : [parsed])
                        .map(device => ({
                            ip: device.IPAddress,
                            mac: device.LinkLayerAddress,
                            state: device.State
                        }));

                    res.json({
                        success: true,
                        devices
                    });

                } catch (parseError) {
                    console.error("Hotspot data error:", parseError.message);

                    res.status(500).json({
                        success: false,
                        message: "Unable to process hotspot device data."
                    });
                }
            }
        );
    });

    router.post("/api/hotspot-devices/block", requireAdmin, (req, res) => {
        const { ip, blocked } = req.body;

        // 1. Hanya terima IP perangkat hotspot
        if (!/^192\.168\.137\.([2-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/.test(ip) ||
            typeof blocked !== "boolean") {
            return res.status(400).json({ success: false, message: "Data tidak valid." });
        }

        // 2. Perintah yang sama dengan yang kamu ketik tadi
        let script = "$ErrorActionPreference='Stop'; " +
            "$i=(Get-NetIPAddress -IPAddress '192.168.137.1').InterfaceIndex; " +
            `Get-NetNeighbor -InterfaceIndex $i -IPAddress '${ip}' -ErrorAction SilentlyContinue | Remove-NetNeighbor -Confirm:$false; `;

        if (blocked) {
            script += `New-NetNeighbor -InterfaceIndex $i -IPAddress '${ip}' -LinkLayerAddress '02-00-00-00-00-01' -State Permanent -PolicyStore ActiveStore | Out-Null`;
        }

        // 3. Jalankan
        execFile("powershell.exe", ["-NoProfile", "-Command", script], { timeout: 10000 }, (error) => {
            if (error) {
                console.error("Block error:", error.message);
                return res.status(500).json({ success: false, message: "Gagal. Jalankan server sebagai Administrator." });
            }
            res.json({ success: true, blocked });
        });
    });

    const { spawn } = require("child_process");
    const path = require("path");
    const limiters = new Map(); // IP -> proses limit.py

    router.post("/api/hotspot-devices/limit", requireAdmin, (req, res) => {
        const { ip, mbps } = req.body;

        // 1. Cek input
        if (!/^192\.168\.137\.([2-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/.test(ip) ||
            typeof mbps !== "number" || !(mbps >= 0 && mbps <= 1000)) {
            return res.status(400).json({ success: false, message: "Data tidak valid." });
        }

        // 2. Matikan limit lama untuk IP ini
        if (limiters.has(ip)) {
            limiters.get(ip).kill();
            limiters.delete(ip);
        }

        // 3. Angka 0 berarti tanpa batas
        if (mbps === 0) {
            return res.json({ success: true, message: "Limit dilepas." });
        }

        // 4. Jalankan limit.py
        const child = spawn("python", [path.join(__dirname, "limit.py"), ip, String(mbps)]);
        limiters.set(ip, child);

        let errorText = "";
        child.stderr.on("data", data => errorText += data);
        child.on("error", err => errorText += err.message);

        // 5. Tunggu sebentar, pastikan tidak langsung mati
        setTimeout(() => {
            if (child.exitCode !== null || !child.pid) {
                limiters.delete(ip);
                console.error("Limit error:", errorText);
                return res.status(500).json({ success: false, message: "Limit gagal dijalankan." });
            }
            res.json({ success: true, message: `${ip} dibatasi ${mbps} Mbps.` });
        }, 1500);
    });

    return router;
}

module.exports = createHotspotRouter;
