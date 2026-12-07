
const refreshButton = document.getElementById("refreshButton");
const logoutButton = document.getElementById("logoutButton");

const hotspotTableBody = document.getElementById("hotspotTableBody");
const hotspotMessage = document.getElementById("hotspotMessage");

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

// Load hotspot devices
async function loadHotspotDevices() {
    hotspotTableBody.innerHTML = `
        <tr><td colspan="5">Loading hotspot users...</td></tr>
    `;

    hotspotMessage.textContent = "";

    try {
        const response = await fetch("/api/hotspot-devices");
        const result = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = "/login.html";
                return;
            }

            throw new Error(
                result.message || "Failed to load hotspot users."
            );
        }

        const devices = result.devices || [];

        // Update total detected devices
        document.getElementById("totalDevices").textContent =
            devices.length;

        if (devices.length === 0) {
            hotspotTableBody.innerHTML = `
                <tr><td colspan="5">No hotspot users detected.</td></tr>
            `;
            return;
        }

        hotspotTableBody.innerHTML = devices.map((device, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(device.ip)}</td>
                <td>${escapeHTML(device.mac)}</td>
                <td>${escapeHTML(device.state)}</td>
                <td> 
                    <button data-ip="${escapeHTML(device.ip)}"
                         data-blocked="${device.mac === "02-00-00-00-00-01"}">
                           ${device.mac === "02-00-00-00-00-01" ? "Unblock" : "Block"}
                    </button>
                    <button data-limit="${escapeHTML(device.ip)}">Limit</button>
               </td>
            </tr>
        `).join("");

        hotspotMessage.style.color = "green";
        hotspotMessage.textContent =
            `${devices.length} hotspot device record(s) detected.`;

    } catch (error) {
        hotspotTableBody.innerHTML = `
            <tr><td colspan="5">Unable to load hotspot users.</td></tr>
        `;

        hotspotMessage.style.color = "red";
        hotspotMessage.textContent = error.message;
    }
}

// Refresh dashboard
async function refreshDashboard() {
    refreshButton.disabled = true;
    refreshButton.textContent = "Loading...";

    await loadHotspotDevices();

    refreshButton.disabled = false;
    refreshButton.textContent = "Refresh Data";
}

// Logout
logoutButton.addEventListener("click", async () => {
    if (!confirm("Are you sure you want to logout?")) {
        return;
    }

    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";

    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "Logout failed.");
        }

        window.location.href = "/login.html";

    } catch (error) {
        hotspotMessage.style.color = "red";
        hotspotMessage.textContent = error.message;

        logoutButton.disabled = false;
        logoutButton.textContent = "Logout";
    }
});

// Refresh button
refreshButton.addEventListener("click", refreshDashboard);

// Initial load
refreshDashboard();

// Klik tombol Block / Unblock
hotspotTableBody.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-ip]");
    if (!button) return;

    button.disabled = true;

    const response = await fetch("/api/hotspot-devices/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            ip: button.dataset.ip,
            blocked: button.dataset.blocked !== "true"
        })
    });
    const result = await response.json();

    if (!response.ok) {
        alert(result.message);
        button.disabled = false;
        return;
    }

    await loadHotspotDevices();
});

// Klik tombol Limit
hotspotTableBody.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-limit]");
    if (!button) return;

    const input = prompt("Batas kecepatan dalam Mbps (0 = lepas limit):", "1");
    if (input === null || input.trim() === "") return;

    button.disabled = true;

    const response = await fetch("/api/hotspot-devices/limit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: button.dataset.limit, mbps: Number(input) })
    });
    const result = await response.json();

    alert(result.message);
    button.disabled = false;
});