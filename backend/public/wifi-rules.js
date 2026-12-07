
const form = document.getElementById("wifiRulesForm");
const message = document.getElementById("rulesMessage");
const logoutButton = document.getElementById("logoutButton");

const wifiStart = document.getElementById("wifiStart");
const wifiEnd = document.getElementById("wifiEnd");
const maxDuration = document.getElementById("maxDuration");
const usageRules = document.getElementById("usageRules");
const rulesEnabled = document.getElementById("rulesEnabled");

const prohibitedItemForm = document.getElementById("prohibitedItemForm");
const blockedItemType = document.getElementById("blockedItemType");
const blockedItemValue = document.getElementById("blockedItemValue");
const prohibitedItemsList = document.getElementById("prohibitedItemsList");
const prohibitedItemsMessage = document.getElementById("prohibitedItemsMessage");

function showMessage(element, text, success = false) {
    if (!element) return;

    element.textContent = text;
    element.style.color = success ? "#15803d" : "#dc2626";
}

async function handleUnauthorized(response) {
    if (response.status === 401) {
        window.location.href = "/login.html";
        return true;
    }

    return false;
}

// Load Wi-Fi rules
async function loadRules() {
    try {
        const response = await fetch("/api/wifi-rules", {
            method: "GET",
            credentials: "same-origin"
        });

        if (await handleUnauthorized(response)) return;

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to load Wi-Fi rules.");
        }

        wifiStart.value = result.wifi_start;
        wifiEnd.value = result.wifi_end;
        maxDuration.value = result.max_duration;
        usageRules.value = result.usage_rules;
        rulesEnabled.checked = result.rules_enabled;

    } catch (error) {
        console.error("Load rules error:", error);
        showMessage(message, error.message);
    }
}

// Save Wi-Fi rules
form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const data = {
        wifiStart: wifiStart.value,
        wifiEnd: wifiEnd.value,
        maxDuration: Number(maxDuration.value),
        usageRules: usageRules.value,
        rulesEnabled: rulesEnabled.checked
    };

    try {
        const response = await fetch("/api/wifi-rules", {
            method: "PUT",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });

        if (await handleUnauthorized(response)) return;

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to save Wi-Fi rules.");
        }

        showMessage(message, "Wi-Fi rules saved successfully!", true);

    } catch (error) {
        console.error("Save rules error:", error);
        showMessage(message, error.message);
    }
});

// Load prohibited websites and categories
async function loadProhibitedItems() {
    try {
        const response = await fetch("/api/prohibited-items", {
            method: "GET",
            credentials: "same-origin"
        });

        if (await handleUnauthorized(response)) return;

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to load prohibited list.");
        }

        prohibitedItemsList.replaceChildren();

        if (!result.items || result.items.length === 0) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 3;
            cell.textContent = "No prohibited websites or categories added yet.";

            row.appendChild(cell);
            prohibitedItemsList.appendChild(row);
            return;
        }

        result.items.forEach((item) => {
            const row = document.createElement("tr");

            const typeCell = document.createElement("td");
            typeCell.textContent = item.item_type === "site" ? "Website" : "Category";

            const valueCell = document.createElement("td");
            valueCell.textContent = item.item_value;

            const actionCell = document.createElement("td");
            const deleteButton = document.createElement("button");

            deleteButton.type = "button";
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", () => {
                deleteProhibitedItem(item.id);
            });

            actionCell.appendChild(deleteButton);
            row.append(typeCell, valueCell, actionCell);

            prohibitedItemsList.appendChild(row);
        });

    } catch (error) {
        console.error("Load prohibited items error:", error);
        showMessage(prohibitedItemsMessage, error.message);
    }
}

// Add prohibited website or category
prohibitedItemForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const data = {
        itemType: blockedItemType.value,
        itemValue: blockedItemValue.value.trim()
    };

    try {
        const response = await fetch("/api/prohibited-items", {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });

        if (await handleUnauthorized(response)) return;

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to add prohibited item.");
        }

        blockedItemValue.value = "";

        showMessage(prohibitedItemsMessage, result.message, true);
        await loadProhibitedItems();

    } catch (error) {
        console.error("Add prohibited item error:", error);
        showMessage(prohibitedItemsMessage, error.message);
    }
});

// Delete prohibited website or category
async function deleteProhibitedItem(id) {
    if (!window.confirm("Delete this item from the prohibited list?")) return;

    try {
        const response = await fetch(`/api/prohibited-items/${id}`, {
            method: "DELETE",
            credentials: "same-origin"
        });

        if (await handleUnauthorized(response)) return;

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Failed to delete prohibited item.");
        }

        showMessage(prohibitedItemsMessage, result.message, true);
        await loadProhibitedItems();

    } catch (error) {
        console.error("Delete prohibited item error:", error);
        showMessage(prohibitedItemsMessage, error.message);
    }
}

// Logout
if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        try {
            const response = await fetch("/api/logout", {
                method: "POST",
                credentials: "same-origin"
            });

            if (!response.ok) {
                throw new Error("Logout failed.");
            }

            window.location.href = "/login.html";

        } catch (error) {
            console.error("Logout error:", error);
            showMessage(message, "Logout failed. Please try again.");
        }
    });
}

// Load data when page opens
loadRules();
loadProhibitedItems();
