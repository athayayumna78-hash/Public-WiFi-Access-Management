
const userSelect = document.getElementById("userId");
const violationForm = document.getElementById("violationForm");
const violationTableBody = document.getElementById("violationTableBody");
const formMessage = document.getElementById("formMessage");
const message = document.getElementById("message");
const saveButton = document.getElementById("saveButton");
const refreshButton = document.getElementById("refreshButton");
const logoutButton = document.getElementById("logoutButton");

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatDateWIB(dateValue) {
    if (!dateValue) {
        return "Not available";
    }

    const date = new Date(dateValue);

    if (isNaN(date.getTime())) {
        return "Invalid date";
    }

    return new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).format(date);
}

// Load registered devices into the form
async function loadDevices() {
    try {
        const response = await fetch("/api/devices");
        const result = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = "/login.html";
                return;
            }

            throw new Error(result.message || "Failed to load devices.");
        }

        const devices = result.devices || [];

        userSelect.innerHTML = `
            <option value="">Select visitor device</option>
        `;

        if (devices.length === 0) {
            userSelect.innerHTML = `
                <option value="">No registered devices found</option>
            `;
            return;
        }

        devices.forEach(device => {
            const option = document.createElement("option");

            option.value = device.id;
            option.textContent =
                `${device.visitor_name} - ${device.device_name} (ID: ${device.id})`;

            userSelect.appendChild(option);
        });

    } catch (error) {
        userSelect.innerHTML = `
            <option value="">Failed to load devices</option>
        `;

        formMessage.style.color = "red";
        formMessage.textContent = error.message;
    }
}

// Load violation history
async function loadViolations() {
    refreshButton.disabled = true;
    refreshButton.textContent = "Loading...";

    try {
        const response = await fetch("/api/violations");
        const result = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = "/login.html";
                return;
            }

            throw new Error(result.message || "Failed to load violation records.");
        }

        const records = result.violations || [];

        if (records.length === 0) {
            violationTableBody.innerHTML = `
                <tr>
                    <td colspan="7">No violation records found.</td>
                </tr>
            `;
            return;
        }

        violationTableBody.innerHTML = records.map(record => `
            <tr>
                <td>${Number(record.id)}</td>
                <td>${escapeHTML(record.visitor_name)}</td>
                <td>${escapeHTML(record.device_name)}</td>
                <td>${escapeHTML(record.violation_type)}</td>
                <td>${escapeHTML(record.description)}</td>
                <td>${escapeHTML(record.action_taken)}</td>
                <td>${escapeHTML(formatDateWIB(record.created_at))}</td>
            </tr>
        `).join("");

        message.textContent = "";

    } catch (error) {
        message.style.color = "red";
        message.textContent = error.message;

    } finally {
        refreshButton.disabled = false;
        refreshButton.textContent = "Refresh Data";
    }
}

// Save violation record
violationForm.addEventListener("submit", async event => {
    event.preventDefault();

    const userId = Number(userSelect.value);
    const violationType = document.getElementById("violationType").value;
    const description = document.getElementById("description").value.trim();
    const actionTaken = document.getElementById("actionTaken").value;

    if (!Number.isInteger(userId) || userId < 1) {
        formMessage.style.color = "red";
        formMessage.textContent = "Please select a visitor device.";
        return;
    }

    if (!violationType || !description || !actionTaken) {
        formMessage.style.color = "red";
        formMessage.textContent = "Please complete all fields.";
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {
        const response = await fetch("/api/violations", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                userId,
                violationType,
                description,
                actionTaken
            })
        });

        const result = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = "/login.html";
                return;
            }

            throw new Error(result.message || "Failed to save violation.");
        }

        formMessage.style.color = "green";
        formMessage.textContent = result.message;

        violationForm.reset();

        await loadViolations();

    } catch (error) {
        formMessage.style.color = "red";
        formMessage.textContent = error.message;

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save Violation";
    }
});

// Refresh data
refreshButton.addEventListener("click", async () => {
    await loadDevices();
    await loadViolations();
});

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
        message.style.color = "red";
        message.textContent = error.message;

        logoutButton.disabled = false;
        logoutButton.textContent = "Logout";
    }
});

// Initial load
loadDevices();
loadViolations();
