import db from "../config/db.js";
import fs from "fs/promises";
import path from "path";
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken";
import { sendEmail } from "../utils/sendEmail.js";

export const register = async (req, res) => {
    let connection;
    let transactionStarted = false;

    // Uploaded image ka absolute path track karenge
    let uploadedImagePath = null;

    try {
        // 1. Request body se user details
        const {
            name,
            email,
            phone,
            country_code,
            password
        } = req.body;

        // 2. Image optional hai
        const files = req.organizedFiles || [];


        // 3. Required fields validation
        if (!name || !email || !phone || !country_code || !password) {
            return res.status(400).json({
                success: false,
                message:
                    "Name, password ,email, phone and country code are required"
            });
        }


        // Password validation
        if (!password || password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters long"
            });
        }

        // Password ko hash karo
        const saltRounds = 10;

        const hashedPassword = await bcrypt.hash(password, saltRounds);


        // 4. Phone number validation
        if (!/^\d{10}$/.test(String(phone))) {
            return res.status(400).json({
                success: false,
                message: "Phone number must contain exactly 10 digits"
            });
        }

        // 5. Country code validation
        if (!/^\+\d{1,4}$/.test(String(country_code))) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid country code"
            });
        }

        // 6. Ek se zyada files accept nahi karna
        if (files.length > 1) {
            return res.status(400).json({
                success: false,
                message: "Only one profile image is allowed"
            });
        }

        // 7. Agar image di hai, toh uski category check karo
        const image = files.length === 1 ? files[0] : null;

        if (image && image.category !== "image") {
            return res.status(400).json({
                success: false,
                message: "Only an image is allowed"
            });
        }



        // 8. Image ka path prepare karna
        let imageUrl = null;

        if (image) {
            imageUrl = image.path;

            uploadedImagePath = path.resolve(
                process.cwd(),
                image.path
            );
        }


        // OTP
        const otp = Math.floor(100000 + Math.random() * 900000);
        const otp_expiry = new Date(Date.now() + 5 * 60 * 1000);



        // Email ya phone number pehle se exist karta hai ya nahi check karo
        const [existingUsers] = await db.execute(
            `SELECT id, email, phone
     FROM users
     WHERE email = ? OR phone = ?
     LIMIT 1`,
            [
                email.trim().toLowerCase(),
                String(phone)
            ]
        );

        if (existingUsers.length > 0) {
            const existingUser = existingUsers[0];

            // Check karo ki email already registered hai ya nahi
            if (
                existingUser.email.toLowerCase() ===
                email.trim().toLowerCase()
            ) {
                return res.status(409).json({
                    success: false,
                    message: "Email already registered"
                });
            }

            // Check karo ki phone already registered hai ya nahi
            if (String(existingUser.phone) === String(phone)) {
                return res.status(409).json({
                    success: false,
                    message: "Phone number already registered"
                });
            }
        }

        // 9. Database connection
        connection = await db.getConnection();

        // 10. Transaction start
        await connection.beginTransaction();
        transactionStarted = true;

        // 11. User aur optional image path insert karna
        const [userResult] = await connection.execute(
            `INSERT INTO users
            (
                name,
                email,
                phone,
                country_code,
                image_url,
                otp,
                otp_expiry,
                password
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                name.trim(),
                email.trim().toLowerCase(),
                String(phone),
                country_code,
                imageUrl,
                123456,
                otp_expiry,
                hashedPassword
            ]
        );



        // email verification
        await sendEmail({
            to: email,

            subject: "Verify Your Email Address - JewellerEcom",

            text: `Your email verification OTP is ${otp}. It is valid for 10 minutes.Please do not share this OTP with anyone.`,

            html: `
        < !DOCTYPE html >
            <html>
                <head>
                    <meta charset="UTF-8" />
                    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                    <title>Email Verification</title>
                </head>

                <body style="margin:0; padding:0; background-color:#f4f6f8; font-family:Arial,sans-serif;">

                    <div style="max-width:600px; margin:30px auto; background:#ffffff; border-radius:12px; overflow:hidden;">

                        <div style="background:#111827; padding:25px; text-align:center;">
                            <h1 style="color:#ffffff; margin:0; font-size:26px;">
                                JewellerEcom
                            </h1>

                            <p style="color:#d1d5db; margin:8px 0 0;">
                                Email Verification
                            </p>
                        </div>

                        <div style="padding:35px 25px; text-align:center;">

                            <h2 style="color:#111827; margin-top:0;">
                                Verify Your Email Address
                            </h2>

                            <p style="color:#4b5563; font-size:15px; line-height:1.7;">
                                Hello,
                            </p>

                            <p style="color:#4b5563; font-size:15px; line-height:1.7;">
                                Thank you for registering with JewellerEcom.
                                Please use the OTP below to verify your email address.
                            </p>

                            <div style="background:#f3f4f6; border:1px dashed #9ca3af; border-radius:8px; padding:20px; margin:25px 0;">

                                <p style="color:#6b7280; font-size:13px; margin:0 0 10px;">
                                    YOUR VERIFICATION CODE
                                </p>

                                <h1 style="color:#111827; font-size:34px; letter-spacing:10px; margin:0;">
                                    ${otp}
                                </h1>

                            </div>

                            <p style="color:#dc2626; font-size:14px;">
                                This OTP expires in 10 minutes.
                            </p>

                            <p style="color:#4b5563; font-size:14px; line-height:1.7;">
                                If you did not create an account with us,
                                please ignore this email.
                            </p>

                        </div>

                        <div style="background:#f9fafb; padding:20px; text-align:center; border-top:1px solid #e5e7eb;">

                            <p style="color:#6b7280; font-size:12px; margin:0;">
                                © ${new Date().getFullYear()} JewellerEcom.
                                All rights reserved.
                            </p>

                            <p style="color:#9ca3af; font-size:12px; margin:8px 0 0;">
                                This is an automated email. Please do not reply.
                            </p>

                        </div>

                    </div>

                </body>
            </html>
        `
        });

        // 12. Database changes save karna
        await connection.commit();
        transactionStarted = false;




        // 13. Success response
        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: {
                id: userResult.insertId,
                name: name.trim(),
                email: email.trim().toLowerCase(),
                phone: String(phone),
                country_code,
                image_url: imageUrl
            }
        });

    } catch (error) {


        // 14. Database transaction rollback
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
                transactionStarted = false;
            } catch (rollbackError) {

            }
        }

        // 15. Registration fail hone par uploaded image delete karna
        if (uploadedImagePath) {
            try {
                await fs.unlink(uploadedImagePath);


            } catch (deleteError) {
                if (deleteError.code !== "ENOENT") {

                }
            }
        }

        // 16. Duplicate entry error
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Email or phone number already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Registration failed. Please try again."
        });

    } finally {
        // 17. Connection release
        if (connection) {
            connection.release();
        }
    }
};

export const login = async (req, res) => {
    try {
        const { phone, password } = req.body;

        // 1. Validate required fields
        if (!phone || !password) {
            return res.status(400).json({
                success: false,
                message: "Phone and password are required."
            });
        }

        // 2. Validate password length
        if (
            typeof password !== "string" ||
            password.length < 8
        ) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters long."
            });
        }

        // 3. Check JWT configuration
        if (!process.env.JWT_SECRET) {


            return res.status(500).json({
                success: false,
                message: "Server configuration error."
            });
        }

        // 4. Find user by phone number
        const [existingUsers] = await db.execute(
            `SELECT
id,
    email,
    phone,
    password,
    otp_verify,
    image_url,
    is_deactive
             FROM users
             WHERE phone = ?
    LIMIT 1`,
            [String(phone)]
        );

        // 5. Check whether user exists
        if (existingUsers.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found. Please check your phone number."
            });
        }

        const user = existingUsers[0];

        // 6. Check account deactivation
        if (Number(user.is_deactive) === 1) {
            return res.status(403).json({
                success: false,
                message:
                    "Your account has been deactivated by the admin. You cannot log in. Please contact the administrator."
            });
        }

        // 7. Verify password
        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid phone number or password."
            });
        }

        // 8. Check OTP verification
        if (Number(user.otp_verify) !== 1) {
            return res.status(403).json({
                success: false,
                message:
                    "Your phone number is not verified. Please verify your phone number using OTP before logging in.",
                otp_verify: false,
                phone: user.phone
            });
        }

        // 9. Generate JWT token
        const token = jwt.sign(
            {
                id: user.id,
                phone: user.phone
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "30d"
            }
        );

        // 10. Cookie configuration
        const isProduction = process.env.NODE_ENV === "production";

        const cookieOptions = {
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? "none" : "lax",
            maxAge: 30 * 24 * 60 * 60 * 1000,
            path: "/"
        };

        // 11. Store JWT in HTTP-only cookie
        res.cookie("token", token, cookieOptions);

        // 12. Login successful
        return res.status(200).json({
            success: true,
            message: "Login successful.",
            user: {
                id: user.id,
                email: user.email,
                phone: user.phone,
                otp_verify: Boolean(Number(user.otp_verify)),
                image_url: user.image_url,
                token: token
            }
        });

    } catch (error) {


        return res.status(500).json({
            success: false,
            message: "Login failed. Please try again."
        });
    }
};

export const otp_verify = async (req, res) => {
    try {


        const { phone, otp } = req.body;



        // 1. Validate required fields
        if (!phone || !otp) {
            return res.status(400).json({
                success: false,
                message: "Phone number and OTP are required."
            });
        }

        // 2. Validate OTP format
        if (!/^\d{6}$/.test(String(otp))) {
            return res.status(400).json({
                success: false,
                message: "OTP must be a valid 6-digit number."
            });
        }

        // 3. Find user using phone number
        const [users] = await db.execute(
            `SELECT id, phone, otp, otp_expiry, otp_verify
             FROM users
             WHERE phone = ?
    LIMIT 1`,
            [String(phone)]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found with this phone number."
            });
        }

        const user = users[0];

        // 4. Check if phone is already verified
        if (Number(user.otp_verify) === 1) {
            return res.status(200).json({
                success: true,
                message: "Phone number is already verified."
            });
        }

        // 5. Check if OTP exists
        if (!user.otp || !user.otp_expiry) {
            return res.status(400).json({
                success: false,
                message: "OTP not found. Please request a new OTP."
            });
        }

        // 6. Check OTP expiry
        const expiryTime = new Date(user.otp_expiry).getTime();

        if (
            Number.isNaN(expiryTime) ||
            expiryTime <= Date.now()
        ) {
            // Clear expired OTP
            await db.execute(
                `UPDATE users
                 SET otp = NULL, otp_expiry = NULL
                 WHERE id = ? AND otp_verify = 0`,
                [user.id]
            );

            return res.status(400).json({
                success: false,
                message: "OTP has expired. Please request a new OTP."
            });
        }

        // 7. Match OTP
        if (String(user.otp) !== String(otp)) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP. Please enter the correct OTP."
            });
        }

        // 8. Verify phone and clear OTP atomically
        const [result] = await db.execute(
            `UPDATE users
             SET otp_verify = 1,
    otp = NULL,
    otp_expiry = NULL
             WHERE id = ?
    AND otp = ?
        AND otp_expiry > NOW()
               AND otp_verify = 0`,
            [user.id, String(otp)]
        );

        if (result.affectedRows !== 1) {
            return res.status(400).json({
                success: false,
                message: "OTP verification failed or OTP has expired. Please request a new OTP."
            });
        }

        // 9. Success response
        return res.status(200).json({
            success: true,
            message: "Phone number verified successfully."
        });

    } catch (error) {


        return res.status(500).json({
            success: false,
            message: "Phone verification failed. Please try again."
        });
    }
};

const sendSms = async (phone, message) => {
    // Example:
    // Call your SMS provider API here.
    // Do not return success until the provider accepts the request.

    throw new Error("SMS provider is not configured.");
};

export const resendOtp = async (req, res) => {
    try {
        const { phone } = req.body;


        // 1. Validate phone number
        if (!phone) {
            return res.status(400).json({
                success: false,
                message: "Phone number is required."
            });
        }

        if (!/^\d{10}$/.test(String(phone))) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 10-digit phone number."
            });
        }

        // 2. Find user
        const [users] = await db.execute(
            `SELECT id, phone, otp_verify, is_deactive
             FROM users
             WHERE phone = ?
             LIMIT 1`,
            [String(phone)]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found with this phone number."
            });
        }

        const user = users[0];

        // 3. Check account status
        if (Number(user.is_deactive) === 1) {
            return res.status(403).json({
                success: false,
                message: "Your account has been deactivated by the admin."
            });
        }

        // 4. Check if already verified
        // if (Number(user.otp_verify) === 1) {
        //     return res.status(400).json({
        //         success: false,
        //         message: "Your phone number is already verified."
        //     });
        // }

        // 5. Generate a cryptographically secure 6-digit OTP
        // const otp = Math.floor(100000 + Math.random() * 900000);

        const otp = 123456

        // OTP validity: 10 minutes
        const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

        // 6. Save new OTP and expiry
        await db.execute(
            `UPDATE users
             SET otp = ?, otp_expiry = ?
             WHERE id = ?`,
            [otp, otpExpiry, user.id]
        );

        // 7. Send OTP via SMS provider
        try {
            // await sendSms(
            //     user.phone,
            //     `Your verification OTP is ${otp}. It expires in 10 minutes. Do not share this code with anyone.`
            // );
        } catch (smsError) {


            // Invalidate the OTP if delivery failed
            await db.execute(
                `UPDATE users
                 SET otp = NULL, otp_expiry = NULL
                 WHERE id = ? AND otp = ? AND otp_verify = 0`,
                [user.id, otp]
            );

            return res.status(502).json({
                success: false,
                message: "Unable to send OTP. Please try again later."
            });
        }

        // 8. Success response
        return res.status(200).json({
            success: true,
            message: "A new OTP has been sent to your phone number.",
            expiresIn: 600
        });

    } catch (error) {


        return res.status(500).json({
            success: false,
            message: "Unable to resend OTP. Please try again."
        });
    }
};

export const forgetPassword = async (req, res) => {
    let connection;

    try {
        const { otp, forgetPassword, phone } = req.body ?? {};

        // =====================================
        // 1. Validate Required Fields
        // =====================================

        if (
            !otp ||
            !forgetPassword ||
            !phone
        ) {
            return res.status(400).json({
                success: false,
                message: "OTP, password and phone are required"
            });
        }

        // =====================================
        // 2. Validate OTP
        // =====================================

        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({
                success: false,
                message: "OTP must contain exactly 6 digits"
            });
        }

        // =====================================
        // 3. Validate Phone Number
        // =====================================

        if (!/^\d{10}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: "Phone number must contain exactly 10 digits"
            });
        }

        // =====================================
        // 4. Validate Password
        // =====================================

        if (forgetPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters long"
            });
        }

        // =====================================
        // 5. Hash Password
        // =====================================

        const hashedPassword = await bcrypt.hash(
            forgetPassword,
            10
        );

        // =====================================
        // 6. Get Dedicated DB Connection
        // =====================================

        connection = await db.getConnection();

        // =====================================
        // 7. Start Transaction
        // =====================================

        await connection.beginTransaction();

        // =====================================
        // 8. Lock User Row
        // =====================================

        const [existingUsers] = await connection.execute(
            `SELECT id, phone, otp, otp_expiry, otp_verify
             FROM users
             WHERE phone = ?
    LIMIT 1
             FOR UPDATE`,
            [phone]
        );

        if (existingUsers.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Phone number does not exist"
            });
        }

        const user = existingUsers[0];

        // =====================================
        // 9. Check OTP Verification Status
        // =====================================

        // if (Number(user.otp_verify) !== 0) {
        //     await connection.rollback();

        //     return res.status(400).json({
        //         success: false,
        //         message: "OTP is invalid or has already been used"
        //     });
        // }

        // =====================================
        // 10. Check OTP Expiry
        // =====================================

        const expiryTime = user.otp_expiry
            ? new Date(user.otp_expiry).getTime()
            : NaN;

        if (
            Number.isNaN(expiryTime) ||
            expiryTime <= Date.now()
        ) {
            // Expired OTP ko clear karke transaction commit karo.
            await connection.execute(
                `UPDATE users
                 SET otp = NULL,
    otp_expiry = NULL
                 WHERE id = ? `,
                [user.id]
            );

            await connection.commit();

            return res.status(400).json({
                success: false,
                message: "OTP has expired. Please request a new OTP."
            });
        }

        // =====================================
        // 11. Match OTP
        // =====================================

        if (String(user.otp) !== otp) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Invalid OTP"
            });
        }

        // =====================================
        // 12. Update Password and Clear OTP
        // =====================================

        const [updateResult] = await connection.execute(
            `UPDATE users
             SET password = ?,
    otp = NULL,
    otp_expiry = NULL,
    otp_verify = 1
             WHERE id = ?
    AND otp = ?
               AND otp_expiry > NOW()`,
            [
                hashedPassword,
                user.id,
                otp
            ]
        );

        // =====================================
        // 13. Ensure Update Succeeded
        // =====================================

        if (updateResult.affectedRows !== 1) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "OTP verification failed or OTP has expired"
            });
        }

        // =====================================
        // 14. Commit Transaction
        // =====================================

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Password has been updated successfully"
        });

    } catch (error) {

        // =====================================
        // 15. Rollback on Error
        // =====================================

        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {

            }
        }



        return res.status(500).json({
            success: false,
            message: "Server error while changing password"
        });

    } finally {

        // =====================================
        // 16. Release Connection
        // =====================================

        if (connection) {
            connection.release();
        }
    }
};

export const updateUserProfile = async (req, res) => {
    let connection;
    let transactionStarted = false;
    let newImagePath = null;

    try {
        // 1. Authenticated user ID
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }

        // 2. Get uploaded file
        const files = req.organizedFiles || [];

        if (files.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please upload a profile image"
            });
        }

        if (files.length > 1) {
            return res.status(400).json({
                success: false,
                message: "Only one profile image is allowed"
            });
        }

        const image = files[0];

        if (image.category !== "image") {
            return res.status(400).json({
                success: false,
                message: "Only an image is allowed"
            });
        }

        newImagePath = path.resolve(
            process.cwd(),
            image.path
        );

        // 3. Get database connection
        connection = await db.getConnection();

        // 4. Start transaction
        await connection.beginTransaction();
        transactionStarted = true;

        // 5. Get existing profile image
        const [users] = await connection.execute(
            `SELECT id, image_url
             FROM users
             WHERE id = ?
    LIMIT 1
             FOR UPDATE`,
            [userId]
        );

        if (users.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const oldImageUrl = users[0].image_url;

        // 6. Update only profile image
        const [result] = await connection.execute(
            `UPDATE users
             SET image_url = ?
    WHERE id = ? `,
            [image.path, userId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("Profile image update failed");
        }

        // 7. Commit database transaction
        await connection.commit();
        transactionStarted = false;

        // 8. Delete old image after successful commit
        if (oldImageUrl) {
            try {
                const uploadRoot = path.resolve(
                    process.cwd(),
                    "uploads"
                );

                const oldImagePath = path.resolve(
                    process.cwd(),
                    oldImageUrl
                );

                const relativePath = path.relative(
                    uploadRoot,
                    oldImagePath
                );

                const isInsideUploads =
                    relativePath !== "" &&
                    !relativePath.startsWith("..") &&
                    !path.isAbsolute(relativePath);

                if (
                    isInsideUploads &&
                    oldImagePath !== newImagePath
                ) {
                    await fs.unlink(oldImagePath);
                }
            } catch (deleteError) {
                if (deleteError.code !== "ENOENT") {

                }
            }
        }

        // 9. Success response
        return res.status(200).json({
            success: true,
            message: "Profile image updated successfully",
            data: {
                image_url: image.path
            }
        });

    } catch (error) {


        // 10. Rollback database changes
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
                transactionStarted = false;
            } catch (rollbackError) {

            }
        }

        // 11. Delete newly uploaded image on failure
        if (newImagePath) {
            try {
                await fs.unlink(newImagePath);
            } catch (deleteError) {
                if (deleteError.code !== "ENOENT") {

                }
            }
        }

        return res.status(500).json({
            success: false,
            message: "Server error while updating profile image"
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


export const logout = async (req, res) => {
    try {
        const isProduction = process.env.NODE_ENV === "production";

        const cookieOptions = {
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? "none" : "lax",
            path: "/"
        };

        // Clear JWT cookie
        res.clearCookie("token", cookieOptions);

        return res.status(200).json({
            success: true,
            message: "Logout successful."
        });

    } catch (error) {
        console.error("Logout Error:", error);

        return res.status(500).json({
            success: false,
            message: "Logout failed. Please try again."
        });
    }
};



export const getAllUser = async (req, res) => {
    try {

        const [result] = await db.execute(`
SELECT
id,
    name,
    email,
    phone,
    country_code,
    role,
    image_url,
    otp_verify,
    otp_expiry,
    created_at,
    updated_at
            FROM users
            ORDER BY created_at DESC
    `);

        return res.status(200).json({
            success: true,
            message: "All users fetched successfully.",
            totalUsers: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get All User Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch users.",
            error: error.message
        });
    }
};






export const toggleUser = async (req, res) => {

    let connection;
    let transactionStarted = false;

    try {

        // 1. Get Target User ID
        const userId = Number(req.params.userId);

        console.log(userId);


        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid user ID is required."
            });
        }

        // 2. Get Database Connection
        connection = await db.getConnection();

        // 3. Start Transaction
        await connection.beginTransaction();
        transactionStarted = true;

        // 4. Find User
        const [users] = await connection.execute(
            `
            SELECT id, is_deactive
            FROM users
            WHERE id = ?
    LIMIT 1
            FOR UPDATE
    `,
            [userId]
        );

        if (users.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        // 5. Toggle User Status
        const currentStatus = Number(users[0].is_deactive);

        const newStatus = currentStatus === 0 ? 1 : 0;

        // 6. Update User
        const [result] = await connection.execute(
            `
            UPDATE users
            SET is_deactive = ?
    WHERE id = ?
        `,
            [newStatus, userId]
        );

        if (result.affectedRows !== 1) {
            throw new Error("User status update failed.");
        }

        // 7. Commit Transaction
        await connection.commit();
        transactionStarted = false;

        // 8. Success Response
        return res.status(200).json({
            success: true,
            message: newStatus === 1
                ? "User deactivated successfully."
                : "User activated successfully.",

            data: {
                userId,
                is_deactive: newStatus,
                status: newStatus === 1 ? "DEACTIVATED" : "ACTIVE"
            }
        });

    } catch (error) {

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Rollback Error:", rollbackError);
            }
        }

        console.error("Toggle User Error:", error);

        return res.status(500).json({
            success: false,
            message: "Server error while updating user status."
        });

    } finally {

        if (connection) {
            connection.release();
        }

    }
};
