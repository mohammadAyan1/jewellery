
import jwt from "jsonwebtoken";
import db from "../config/db.js";
import { randomUUID } from "crypto";

export const optinalAuth = async (req, res, next) => {
    try {
        // =====================================
        // 1. Check JWT Secret
        // =====================================

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                success: false,
                message: "Server configuration error."
            });
        }

        // =====================================
        // 2. Get User Token
        // Cookie -> Authorization Header
        // =====================================

        let token = req.cookies?.token;

        if (!token) {
            const authHeader = req.headers.authorization;

            if (authHeader?.startsWith("Bearer ")) {
                token = authHeader.split(" ")[1];
            }
        }

        let user = null;

        // =====================================
        // 3. Verify User Token If Available
        // =====================================

        if (token) {
            try {
                const decoded = jwt.verify(
                    token,
                    process.env.JWT_SECRET
                );

                if (!decoded.id) {
                    return res.status(401).json({
                        success: false,
                        message: "Invalid authentication token."
                    });
                }

                const [users] = await db.execute(
                    `SELECT
id,
    name,
    email,
    phone,
    country_code,
    image_url,
    otp_verify,
    role,
    is_deactive
                    FROM users
                    WHERE id = ?
    LIMIT 1`,
                    [decoded.id]
                );

                if (users.length > 0) {
                    user = users[0];

                    // Reject deactivated users.
                    if (Number(user.is_deactive) === 1) {
                        return res.status(403).json({
                            success: false,
                            message: "Your account is deactivated."
                        });
                    }
                }
            } catch (error) {
                if (
                    error.name === "TokenExpiredError" ||
                    error.name === "JsonWebTokenError" ||
                    error.name === "NotBeforeError"
                ) {
                    return res.status(401).json({
                        success: false,
                        message: "Invalid or expired user token."
                    });
                }

                throw error;
            }
        }

        // =====================================
        // 4. If User Is Logged In
        // =====================================

        if (user) {
            req.user = {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                country_code: user.country_code,
                image_url: user.image_url,
                otp_verify: Number(user.otp_verify),
                role: user.role,
                guestId: null
            };

            return next();
        }

        // =====================================
        // 5. Get Existing Guest Token
        // Cookie -> guestToken Header
        // =====================================

        let guestToken = req.cookies?.guestToken;

        if (!guestToken) {
            const guestHeader = req.headers.guesttoken;

            if (guestHeader?.startsWith("Bearer ")) {
                guestToken = guestHeader.split(" ")[1];
            } else if (guestHeader) {
                // Also support sending the raw JWT
                // directly in the guestToken header.
                guestToken = guestHeader;
            }
        }

        let guestId = null;

        // =====================================
        // 6. Verify Existing Guest Token
        // =====================================

        if (guestToken) {
            try {
                const guestDecoded = jwt.verify(
                    guestToken,
                    process.env.JWT_SECRET
                );

                if (
                    typeof guestDecoded.guestId !== "string" ||
                    !guestDecoded.guestId
                ) {
                    return res.status(401).json({
                        success: false,
                        message: "Invalid guest token."
                    });
                }

                guestId = guestDecoded.guestId;
            } catch (error) {
                if (
                    error.name === "TokenExpiredError" ||
                    error.name === "JsonWebTokenError" ||
                    error.name === "NotBeforeError"
                ) {
                    // Expired or invalid guest tokens are
                    // replaced with a new guest identity.
                    guestId = null;
                } else {
                    throw error;
                }
            }
        }

        // =====================================
        // 7. Generate Guest ID If Missing
        // =====================================

        if (!guestId) {
            guestId = randomUUID();

            const newGuestToken = jwt.sign(
                {
                    guestId
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: "30d"
                }
            );

            // =====================================
            // 8. Save Guest Token In Cookie
            // =====================================

            const isProduction =
                process.env.NODE_ENV === "production";

            res.cookie("guestToken", newGuestToken, {
                httpOnly: true,
                secure: isProduction,
                sameSite: isProduction ? "none" : "lax",
                maxAge: 30 * 24 * 60 * 60 * 1000,
                path: "/"
            });
        }

        // =====================================
        // 9. Set Guest User Details
        // =====================================

        req.user = {
            id: null,
            name: null,
            email: null,
            phone: null,
            country_code: null,
            image_url: null,
            otp_verify: null,
            role: null,
            guestId
        };

        // =====================================
        // 10. Continue To Controller
        // =====================================

        return next();

    } catch (error) {
        console.error("Optional Auth Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error during authentication."
        });
    }
};

export default optinalAuth;
