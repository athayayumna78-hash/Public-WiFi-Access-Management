
const historyTable = document.getElementById("historyTable");
const historyMessage = document.getElementById("historyMessage");
const refreshButton = document.getElementById("refreshButton");
const logoutButton = document.getElementById("logoutButton");

// Load history from database
async function loadHistory() {
    historyTable.innerHTML = `
        <tr>
            <td colspan="7">Loading history...</td>
        </tr>
    `;

    historyMessage.textContent = "";

    try {
        const response = await fetch("/api/wifi-rules-history", {
            credentials: "same-origin"
        });

        if (response.status === 401) {
            window.location.href = "/login.html";
            return;
        }

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to load history.");
        }

        historyTable.innerHTML = "";

        if (result.history.length === 0) {
            historyTable.innerHTML = `
                <tr>
                    <td colspan="7">No history available yet.</td>
                </tr>
            `;
            return;
        }

        result.history.forEach((item, index) => {
            const row = document.createElement("tr");

            const values = [
                index + 1,
                String(item.wifi_start).slice(0, 5),
                String(item.wifi_end).slice(0, 5),
                `${item.max_duration} minutes`
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            const statusCell = document.createElement("td");
            const status = document.createElement("span");

            const isEnabled = Boolean(item.rules_enabled);

            status.textContent = isEnabled ? "Active" : "Inactive";
            status.className = isEnabled
                ? "status-active"
                : "status-inactive";

            statusCell.appendChild(status);
            row.appendChild(statusCell);

            const rulesCell = document.createElement("td");
            rulesCell.className = "rules-text";
            rulesCell.textContent = item.usage_rules;
            row.appendChild(rulesCell);

            const dateCell = document.createElement("td");
            const date = new Date(item.changed_at);

            dateCell.textContent = isNaN(date.getTime())
                ? item.changed_at
                : date.toLocaleString("id-ID");

            row.appendChild(dateCell);

            historyTable.appendChild(row);
        });

    } catch (error) {
        console.error("History error:", error);

        historyTable.innerHTML = `
            <tr>
                <td colspan="7">Unable to load history.</td>
            </tr>
        `;

        historyMessage.textContent = error.message;
    }
}

// Refresh history
refreshButton.addEventListener("click", loadHistory);

// Logout
logoutButton.addEventListener("click", async () => {
    try {
        await fetch("/api/logout", {
            method: "POST",
            credentials: "same-origin"
        });

        window.location.href = "/login.html";

    } catch (error) {
        historyMessage.textContent = "Logout failed.";
    }
});

// Load history when page opens
loadHistory();
