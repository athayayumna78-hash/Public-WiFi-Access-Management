
const express = require("express");
const path = require("path");

module.exports = function createViolationRouter(db, requireAdmin) {
    const router = express.Router();

    // Create violation records table
    const createTableSql = `
        CREATE TABLE IF NOT EXISTS violation_records (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            violation_type VARCHAR(100) NOT NULL,
            description TEXT NOT NULL,
            action_taken ENUM('Warning', 'Blocked', 'No action') NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `;

    db.query(createTableSql, (err) => {
        if (err) {
            console.error(
                "Failed to create violation records table:",
                err.message
            );
        } else {
            console.log("Violation records table is ready!");
        }
    });

    // Protect violation records page
    router.get("/violations.html", requireAdmin, (req, res) => {
        res.sendFile(
            path.join(__dirname, "public", "violations.html")
        );
    });

    // Get violation records
    router.get("/api/violations", requireAdmin, (req, res) => {
        const sql = `
            SELECT
                vr.id,
                vr.user_id,
                u.visitor_name,
                u.device_name,
                vr.violation_type,
                vr.description,
                vr.action_taken,
                vr.created_at
            FROM violation_records vr
            INNER JOIN users u ON vr.user_id = u.id
            ORDER BY vr.created_at DESC, vr.id DESC
        `;

        db.query(sql, (err, results) => {
            if (err) {
                console.error(
                    "Get violations error:",
                    err.message
                );

                return res.status(500).json({
                    success: false,
                    message: "Failed to retrieve violation records."
                });
            }

            res.json({
                success: true,
                violations: results
            });
        });
    });

    // Add violation record
    router.post("/api/violations", requireAdmin, (req, res) => {
        const {
            userId,
            violationType,
            description,
            actionTaken
        } = req.body;

        const allowedTypes = [
            "Accessing prohibited website",
            "Accessing prohibited content",
            "Exceeding usage limit",
            "Other"
        ];

        const allowedActions = [
            "Warning",
            "Blocked",
            "No action"
        ];

        const id = Number(userId);

        if (!Number.isInteger(id) || id < 1) {
            return res.status(400).json({
                success: false,
                message: "Please select a valid visitor device."
            });
        }

        if (!allowedTypes.includes(violationType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid violation type."
            });
        }

        if (
            typeof description !== "string" ||
            !description.trim() ||
            description.trim().length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: "Description is required and must not exceed 1000 characters."
            });
        }

        if (!allowedActions.includes(actionTaken)) {
            return res.status(400).json({
                success: false,
                message: "Invalid action taken."
            });
        }

        // Check whether the selected device exists
        db.query(
            "SELECT id FROM users WHERE id = ? LIMIT 1",
            [id],
            (checkError, users) => {
                if (checkError) {
                    console.error(
                        "Check visitor error:",
                        checkError.message
                    );

                    return res.status(500).json({
                        success: false,
                        message: "Failed to verify visitor device."
                    });
                }

                if (users.length === 0) {
                    return res.status(404).json({
                        success: false,
                        message: "Visitor device not found."
                    });
                }

                const insertSql = `
                    INSERT INTO violation_records
                    (
                        user_id,
                        violation_type,
                        description,
                        action_taken
                    )
                    VALUES (?, ?, ?, ?)
                `;

                db.query(
                    insertSql,
                    [
                        id,
                        violationType,
                        description.trim(),
                        actionTaken
                    ],
                    (insertError, result) => {
                        if (insertError) {
                            console.error(
                                "Save violation error:",
                                insertError.message
                            );

                            return res.status(500).json({
                                success: false,
                                message: "Failed to save violation record."
                            });
                        }

                        // If admin selected Blocked, update device status
                        if (actionTaken === "Blocked") {
                            db.query(
                                "UPDATE users SET status = 'blocked' WHERE id = ?",
                                [id],
                                (blockError) => {
                                    if (blockError) {
                                        console.error(
                                            "Block visitor error:",
                                            blockError.message
                                        );

                                        return res.status(500).json({
                                            success: false,
                                            message: "Violation was recorded, but device status could not be updated."
                                        });
                                    }

                                    res.status(201).json({
                                        success: true,
                                        message: "Violation recorded and device blocked successfully!",
                                        id: result.insertId
                                    });
                                }
                            );

                            return;
                        }

                        res.status(201).json({
                            success: true,
                            message: "Violation recorded successfully!",
                            id: result.insertId
                        });
                    }
                );
            }
        );
    });

    return router;
};
