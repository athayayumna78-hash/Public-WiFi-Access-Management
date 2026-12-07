
const { execFileSync } = require("child_process");

try {
    const result = execFileSync(
        "powershell.exe",
        [
            "-NoProfile",
            "-Command",
            "Get-NetNeighbor -AddressFamily IPv4 | Where-Object { $_.IPAddress -like '192.168.137.*' } | Select-Object IPAddress, LinkLayerAddress, State | ConvertTo-Json -Compress"
        ],
        { encoding: "utf8" }
    );

    const devices = result.trim() ? JSON.parse(result) : [];

    console.log("Perangkat pada jaringan hotspot:");

    for (const device of Array.isArray(devices) ? devices : [devices]) {
        if (device.IPAddress !== "192.168.137.255") {
            console.log({
                ip: device.IPAddress,
                mac: device.LinkLayerAddress,
                status: device.State
            });
        }
    }
} catch (error) {
    console.error("Gagal membaca perangkat:", error.message);
}
