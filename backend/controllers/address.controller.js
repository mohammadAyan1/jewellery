import db from "../config/db.js";


// ==========================================
// 1. CREATE ADDRESS
// ==========================================

export const createAddress = async (req, res) => {
    let connection;

    try {
        const userId = req.user.id;

        const {
            is_default = false,
            country_code,
            phone,
            pin_code,
            city,
            state,
            country
        } = req.body;

        // Validation
        if (!country_code || !phone || !pin_code || !city || !state || !country) {
            return res.status(400).json({
                success: false,
                message: "All address fields are required"
            });
        }

        if (!/^\d{6}$/.test(String(pin_code))) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 6 digit pin code"
            });
        }

        if (!/^\d{10,15}$/.test(String(phone))) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid phone number"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // Check existing addresses
        const [existingAddresses] = await connection.execute(
            `SELECT id FROM address WHERE user_id = ?`,
            [userId]
        );

        // First address automatically becomes default
        const makeDefault =
            Boolean(is_default) || existingAddresses.length === 0;

        // If new address is default, remove previous default
        if (makeDefault) {
            await connection.execute(
                `UPDATE address
                 SET is_default = FALSE
                 WHERE user_id = ?`,
                [userId]
            );
        }

        // Insert address
        const [result] = await connection.execute(
            `INSERT INTO address
            (
                user_id,
                is_default,
                country_code,
                phone,
                pin_code,
                city,
                state,
                country
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                makeDefault,
                country_code,
                phone,
                pin_code,
                city,
                state,
                country
            ]
        );

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Address created successfully",
            data: {
                id: result.insertId,
                user_id: userId,
                is_default: makeDefault
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Create Address Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create address",
            error: error.message
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// ==========================================
// 2. UPDATE ADDRESS
// ==========================================

export const updateAddress = async (req, res) => {
    let connection;

    try {
        const userId = req.user.id;
        const { id } = req.params;

        const {
            is_default,
            country_code,
            phone,
            pin_code,
            city,
            state,
            country
        } = req.body;

        connection = await db.getConnection();

        await connection.beginTransaction();

        // Check address belongs to logged-in user
        const [address] = await connection.execute(
            `SELECT * FROM address
             WHERE id = ? AND user_id = ?
             FOR UPDATE`,
            [id, userId]
        );

        if (address.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Address not found"
            });
        }

        const currentAddress = address[0];

        // Use existing values if fields are not provided
        const updatedData = {
            country_code: country_code ?? currentAddress.country_code,
            phone: phone ?? currentAddress.phone,
            pin_code: pin_code ?? currentAddress.pin_code,
            city: city ?? currentAddress.city,
            state: state ?? currentAddress.state,
            country: country ?? currentAddress.country
        };

        // Validation
        if (!/^\d{6}$/.test(String(updatedData.pin_code))) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Please enter a valid 6 digit pin code"
            });
        }

        if (!/^\d{10,15}$/.test(String(updatedData.phone))) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Please enter a valid phone number"
            });
        }

        const makeDefault =
            is_default === undefined
                ? Boolean(currentAddress.is_default)
                : is_default === true;

        // If this address becomes default, remove other defaults
        if (makeDefault) {
            await connection.execute(
                `UPDATE address
                 SET is_default = FALSE
                 WHERE user_id = ? AND id != ?`,
                [userId, id]
            );
        }

        // Update address
        await connection.execute(
            `UPDATE address SET
                is_default = ?,
                country_code = ?,
                phone = ?,
                pin_code = ?,
                city = ?,
                state = ?,
                country = ?
            WHERE id = ? AND user_id = ?`,
            [
                makeDefault,
                updatedData.country_code,
                updatedData.phone,
                updatedData.pin_code,
                updatedData.city,
                updatedData.state,
                updatedData.country,
                id,
                userId
            ]
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Address updated successfully",
            data: {
                id,
                ...updatedData,
                is_default: makeDefault
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Update Address Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update address",
            error: error.message
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// ==========================================
// 3. DELETE ADDRESS
// ==========================================

export const deleteAddress = async (req, res) => {
    let connection;

    try {
        const userId = req.user.id;
        const { id } = req.params;

        connection = await db.getConnection();

        await connection.beginTransaction();

        const [address] = await connection.execute(
            `SELECT * FROM address
             WHERE id = ? AND user_id = ?
             FOR UPDATE`,
            [id, userId]
        );

        if (address.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Address not found"
            });
        }

        const wasDefault = Boolean(address[0].is_default);

        // Delete address
        await connection.execute(
            `DELETE FROM address
             WHERE id = ? AND user_id = ?`,
            [id, userId]
        );

        // If deleted address was default,
        // make another address default
        if (wasDefault) {

            const [remainingAddresses] = await connection.execute(
                `SELECT id FROM address
                 WHERE user_id = ?
                 ORDER BY id DESC
                 LIMIT 1
                 FOR UPDATE`,
                [userId]
            );

            if (remainingAddresses.length > 0) {
                await connection.execute(
                    `UPDATE address
                     SET is_default = TRUE
                     WHERE id = ? AND user_id = ?`,
                    [remainingAddresses[0].id, userId]
                );
            }
        }

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Address deleted successfully"
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Delete Address Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete address",
            error: error.message
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// ==========================================
// 4. GET ADDRESSES BY LOGGED-IN USER
// ==========================================

export const getMyAddresses = async (req, res) => {

    try {
        const userId = req.user.id;

        const [result] = await db.execute(
            `SELECT *
             FROM address
             WHERE user_id = ?
             ORDER BY is_default DESC, id DESC`,
            [userId]
        );

        return res.status(200).json({
            success: true,
            message: "Addresses fetched successfully",
            totalAddresses: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get My Addresses Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch addresses",
            error: error.message
        });
    }
};


// ==========================================
// 5. GET ADDRESSES BY USER ID (ADMIN)
// ==========================================

export const getAddressByUserId = async (req, res) => {

    try {
        const { userId } = req.params;

        const [result] = await db.execute(
            `SELECT *
             FROM address
             WHERE user_id = ?
             ORDER BY is_default DESC, id DESC`,
            [userId]
        );

        return res.status(200).json({
            success: true,
            message: "User addresses fetched successfully",
            totalAddresses: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get Address By User Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch user addresses",
            error: error.message
        });
    }
};


// ==========================================
// 6. GET ALL USERS ADDRESSES (ADMIN)
// ==========================================

export const getAllAddresses = async (req, res) => {

    try {

        const [result] = await db.execute(
            `SELECT
                a.*,
                u.name,
                u.email,
                u.phone,
                u.country_code
             FROM address AS a
             INNER JOIN users AS u
                ON u.id = a.user_id
             ORDER BY a.create_at DESC`
        );

        return res.status(200).json({
            success: true,
            message: "All addresses fetched successfully",
            totalAddresses: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get All Addresses Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch all addresses",
            error: error.message
        });
    }
};