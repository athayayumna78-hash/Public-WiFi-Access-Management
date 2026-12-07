
const defaultDevices = [
    {
        id: 1,
        name: "Laptop ASUS",
        mac: "A4:B1:C2:D3:E4:F5",
        status: "Pending"
    },
    {
        id: 2,
        name: "Samsung Galaxy",
        mac: "B5:C2:D3:E4:F5:A6",
        status: "Approved"
    },
    {
        id: 3,
        name: "iPhone 13",
        mac: "C6:D3:E4:F5:A6:B7",
        status: "Pending"
    }
];

// LOAD DATA
let devices = JSON.parse(
    localStorage.getItem("wifiDevices")
) || defaultDevices;

let currentPage = "dashboard";

// SAVE DATA
function saveDevices() {
    localStorage.setItem(
        "wifiDevices",
        JSON.stringify(devices)
    );
}

// UPDATE STATISTICS
function updateStatistics() {
    document.getElementById("totalDevices").textContent =
        devices.length;

    document.getElementById("approvedDevices").textContent =
        devices.filter(d => d.status === "Approved").length;

    document.getElementById("pendingDevices").textContent =
        devices.filter(d => d.status === "Pending").length;

    document.getElementById("rejectedDevices").textContent =
        devices.filter(d => d.status === "Rejected").length;
}

// RENDER DEVICE TABLE
function renderDevices() {
    const table = document.getElementById("deviceTable");

    table.innerHTML = "";

    let filteredDevices = devices;

    if (currentPage === "requests") {
        filteredDevices = devices.filter(
            d => d.status === "Pending"
        );
    }

    if (currentPage === "approved") {
        filteredDevices = devices.filter(
            d => d.status === "Approved"
        );
    }

    filteredDevices.forEach(device => {
        const row = document.createElement("tr");

        const statusColor = {
            Pending: "#d97706",
            Approved: "#16a34a",
            Rejected: "#dc2626"
        };

        row.innerHTML = `
            <td>${device.name}</td>
            <td>${device.mac}</td>
            <td style="color: ${statusColor[device.status]}">
                ${device.status}
            </td>
            <td>
                ${
                    device.status === "Pending"
                    ? `
                        <button data-action="approve"
                            data-id="${device.id}">
                            Approve
                        </button>

                        <button data-action="reject"
                            data-id="${device.id}">
                            Reject
                        </button>
                    `
                    : "-"
                }
            </td>
        `;

        table.appendChild(row);
    });

    if (filteredDevices.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="4" style="text-align:center;">
                    No devices found.
                </td>
            </tr>
        `;
    }
}

// NAVIGATION
function navigate(page) {
    currentPage = page;

    const titles = {
        dashboard: "Dashboard",
        requests: "Device Requests",
        approved: "Approved Devices",
        settings: "Settings"
    };

    document.getElementById("pageTitle").textContent =
        titles[page];

    document.getElementById("tableTitle").textContent =
        page === "requests"
            ? "Pending Device Requests"
            : page === "approved"
            ? "Approved Devices"
            : "Device Registration";

    document.getElementById("statsSection").hidden =
        page !== "dashboard";

    document.getElementById("deviceSection").hidden =
        page === "settings";

    document.getElementById("settingsSection").hidden =
        page !== "settings";

    // ACTIVE MENU
    document.querySelectorAll(".sidebar a").forEach(link => {
        link.classList.toggle(
            "active",
            link.dataset.page === page
        );
    });

    updateStatistics();
    renderDevices();
}

// CLICK MENU
document.querySelector(".sidebar nav").addEventListener(
    "click",
    function(event) {
        const link = event.target.closest("a[data-page]");

        if (!link) return;

        event.preventDefault();

        navigate(link.dataset.page);

        history.replaceState(null, "", "#" + link.dataset.page);
    }
);

// APPROVE / REJECT
document.getElementById("deviceTable").addEventListener(
    "click",
    function(event) {
        const button = event.target.closest("button");

        if (!button) return;

        const id = Number(button.dataset.id);
        const action = button.dataset.action;

        const device = devices.find(d => d.id === id);

        if (!device || device.status !== "Pending") return;

        if (action === "approve") {
            device.status = "Approved";
        }

        if (action === "reject") {
            device.status = "Rejected";
        }

        saveDevices();

        updateStatistics();
        renderDevices();
    }
);

// START APPLICATION
updateStatistics();
navigate("dashboard");
