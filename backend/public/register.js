
const form = document.getElementById("registrationForm");
const message = document.getElementById("message");
const submitButton = document.getElementById("submitButton");

let statusCheckInterval = null;

function startStatusCheck(userId) {
    if (statusCheckInterval) {
        clearInterval(statusCheckInterval);
    }

    statusCheckInterval = setInterval(async function () {
        try {
            const response = await fetch(
                `/api/registration-status/${userId}`,
                { cache: "no-store" }
            );

            if (!response.ok) {
                throw new Error("Unable to check registration status.");
            }

            const result = await response.json();

            if (result.status === "approved") {
                clearInterval(statusCheckInterval);
                statusCheckInterval = null;

                message.style.color = "green";
                message.textContent =
                    "ACCESS APPROVED! Your device registration has been approved by the administrator.";

            } else if (
                result.status === "rejected" ||
                result.status === "blocked"
            ) {
                clearInterval(statusCheckInterval);
                statusCheckInterval = null;

                message.style.color = "red";
                message.textContent =
                    result.status === "blocked"
                        ? "ACCESS BLOCKED. This device has been blocked."
                        : "REGISTRATION REJECTED. Please contact the administrator.";

            } else {
                message.style.color = "#b7791f";
                message.textContent =
                    "Registration pending. Waiting for administrator approval...";
            }

        } catch (error) {
            message.style.color = "red";
            message.textContent =
                "Unable to check status. Please check your connection.";
        }
    }, 3000);
}

form.addEventListener("submit", async function(event) {
    event.preventDefault();

    const visitor_name =
        document.getElementById("visitorName").value.trim();

    const device_name =
        document.getElementById("deviceName").value.trim();

    const mac_address =
        document.getElementById("macAddress").value.trim();

    if (!visitor_name || !device_name) {
        message.style.color = "red";
        message.textContent = "Please fill in all required fields.";
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Registering...";
    message.textContent = "";

    try {
        const response = await fetch("/api/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                visitor_name,
                device_name,
                mac_address: mac_address || null
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "Registration failed.");
        }

        if (!result.userId) {
            throw new Error("Registration ID was not received.");
        }

        message.style.color = "#b7791f";
        message.textContent =
            "Registration successful! Waiting for administrator approval...";

        form.reset();

        startStatusCheck(result.userId);

    } catch (error) {
        message.style.color = "red";
        message.textContent =
            error.message || "An error occurred. Please try again.";

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Register Device";
    }
});
