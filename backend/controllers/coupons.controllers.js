import db from "../config/db.js";

const DISCOUNT_TYPES = ["PERCENTAGE", "FLAT", "UP TO"];
const APPLY_TYPES = ["PRODUCT", "VARIANT", "CATEGORY", "SUBCATEGORY", "ALL"];

const CHILD_TABLES = {
    PRODUCT: { table: "coupon_products", column: "product_id", bodyKey: "product_ids" },
    VARIANT: { table: "coupon_variants", column: "variant_id", bodyKey: "variant_ids" },
    CATEGORY: { table: "coupon_categories", column: "category_id", bodyKey: "category_ids" },
    SUBCATEGORY: { table: "coupon_subcategories", column: "subcategory_id", bodyKey: "subcategory_ids" },
};


const getCouponTargets = async (connection, couponId, applyType) => {

    const child = CHILD_TABLES[applyType];

    if (!child) {
        return [];
    }

    const [rows] = await connection.execute(
        `SELECT ${child.column}
         FROM ${child.table}
         WHERE coupon_id = ?`,
        [couponId]
    );

    return rows.map(row => row[child.column]);
};

// Body se id ya ids ki array leke saaf number array banata hai
function toIdArray(value) {
    const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
    const ids = list.map(Number);

    if (ids.some((id) => !Number.isInteger(id) || id <= 0)) return null;
    return [...new Set(ids)];
}

export const createCoupons = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        if (req.user?.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Only admin can create coupons.",
            });
        }

        const {
            discount_value,
            max_discount = null,
            expiry_date = null,
        } = req.body;

        // Order controller coupon ko uppercase me dhundhta hai, isliye yahan bhi uppercase
        const coupon_code = String(req.body.coupon_code || "").trim().toUpperCase();
        const discount_type = String(req.body.discount_type || "PERCENTAGE").trim().toUpperCase();
        const apply_type = String(req.body.apply_type || "PRODUCT").trim().toUpperCase();

        if (!coupon_code || discount_value === undefined) {
            return res.status(400).json({
                success: false,
                message: "coupon_code and discount_value are required.",
            });
        }

        if (!DISCOUNT_TYPES.includes(discount_type)) {
            return res.status(400).json({
                success: false,
                message: `discount_type must be one of ${DISCOUNT_TYPES.join(", ")}.`,
            });
        }

        if (!APPLY_TYPES.includes(apply_type)) {
            return res.status(400).json({
                success: false,
                message: `apply_type must be one of ${APPLY_TYPES.join(", ")}.`,
            });
        }

        const value = Number(discount_value);

        if (!Number.isFinite(value) || value <= 0) {
            return res.status(400).json({
                success: false,
                message: "discount_value must be greater than 0.",
            });
        }

        // PERCENTAGE aur UP TO me % hota hai, FLAT me amount
        if (discount_type !== "FLAT" && value > 100) {
            return res.status(400).json({
                success: false,
                message: "Percentage discount must be between 1 and 100.",
            });
        }

        let maxDiscount = null;

        if (discount_type === "UP TO") {
            maxDiscount = Number(max_discount);

            if (!Number.isFinite(maxDiscount) || maxDiscount <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "max_discount is required for UP TO discount.",
                });
            }
        }

        let expiry = null;

        if (expiry_date) {
            expiry = new Date(expiry_date);

            if (Number.isNaN(expiry.getTime()) || expiry <= new Date()) {
                return res.status(400).json({
                    success: false,
                    message: "expiry_date must be a valid future date.",
                });
            }
        }

        // PRODUCT / VARIANT / CATEGORY / SUBCATEGORY me ids zaroori hain
        const child = CHILD_TABLES[apply_type];
        let targetIds = [];

        if (child) {
            targetIds = toIdArray(req.body[child.bodyKey] ?? req.body[child.column]);

            if (!targetIds || targetIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: `${child.bodyKey} is required for apply_type ${apply_type}.`,
                });
            }
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        // Duplicate code check
        const [existing] = await connection.execute(
            `SELECT id FROM coupons WHERE coupon_code = ? LIMIT 1`,
            [coupon_code]
        );

        if (existing.length > 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: `Coupon code ${coupon_code} already exists. Please use another code.`,
            });
        }

        const [insertCoupon] = await connection.execute(
            `INSERT INTO coupons
                (coupon_code, discount_type, discount_value, apply_type, max_discount, expiry_date)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [coupon_code, discount_type, value, apply_type, maxDiscount, expiry]
        );

        const couponId = insertCoupon.insertId;

        // Child table me har id ki alag row (column ka naam coupon_id hai)
        if (child) {
            for (const targetId of targetIds) {
                await connection.execute(
                    `INSERT INTO ${child.table} (coupon_id, ${child.column}) VALUES (?, ?)`,
                    [couponId, targetId]
                );
            }
        }

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "coupon created successfully.",
            data: { id: couponId, coupon_code },
        });
    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Rollback failed:", rollbackError);
            }
        }

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "This coupon code already exists.",
            });
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                success: false,
                message: "One of the given product/variant/category ids does not exist.",
            });
        }

        console.error("Create coupon error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create coupon.",
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};



// ========================================
// GET ALL COUPONS
// ========================================
export const getAllCoupons = async (req, res) => {

    let connection;

    try {

        connection = await db.getConnection();

        const [coupons] = await connection.execute(
            `SELECT
                id,
                coupon_code,
                discount_type,
                discount_value,
                apply_type,
                max_discount,
                expiry_date
             FROM coupons
             ORDER BY id DESC`
        );

        const result = [];

        for (const coupon of coupons) {

            const targets = await getCouponTargets(
                connection,
                coupon.id,
                coupon.apply_type
            );

            result.push({
                ...coupon,

                applicable_ids: targets,

                is_expired: coupon.expiry_date
                    ? new Date(coupon.expiry_date) < new Date()
                    : false
            });
        }

        return res.status(200).json({
            success: true,
            message: "Coupons fetched successfully.",
            total: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get all coupons error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch coupons."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};



// ========================================
// GET COUPON BY ID
// ========================================
export const getCouponById = async (req, res) => {

    let connection;

    try {

        const couponId = Number(req.params.id);

        if (!Number.isInteger(couponId) || couponId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid coupon ID is required."
            });
        }

        connection = await db.getConnection();

        const [coupons] = await connection.execute(
            `SELECT
                id,
                coupon_code,
                discount_type,
                discount_value,
                apply_type,
                max_discount,
                expiry_date
             FROM coupons
             WHERE id = ?
             LIMIT 1`,
            [couponId]
        );

        if (!coupons.length) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found."
            });
        }

        const coupon = coupons[0];

        const targets = await getCouponTargets(
            connection,
            coupon.id,
            coupon.apply_type
        );

        return res.status(200).json({
            success: true,
            message: "Coupon fetched successfully.",
            data: {
                ...coupon,
                applicable_ids: targets,
                is_expired: coupon.expiry_date
                    ? new Date(coupon.expiry_date) < new Date()
                    : false
            }
        });

    } catch (error) {

        console.error("Get coupon by ID error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch coupon."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};


// ========================================
// UPDATE COUPON
// ========================================
export const updateCoupon = async (req, res) => {

    let connection;
    let transactionStarted = false;

    try {

        // ADMIN CHECK
        if (req.user?.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Only admin can update coupons."
            });
        }

        const couponId = Number(req.params.id);

        if (!Number.isInteger(couponId) || couponId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid coupon ID is required."
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Find existing coupon
        const [existingRows] = await connection.execute(
            `SELECT * FROM coupons WHERE id = ? LIMIT 1`,
            [couponId]
        );

        if (!existingRows.length) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found."
            });
        }

        const existing = existingRows[0];

        // Get existing targets
        const existingTargets = await getCouponTargets(
            connection,
            couponId,
            existing.apply_type
        );

        // Merge existing and updated values
        const coupon_code = req.body.coupon_code !== undefined
            ? String(req.body.coupon_code).trim().toUpperCase()
            : existing.coupon_code;

        const discount_type = req.body.discount_type !== undefined
            ? String(req.body.discount_type).trim().toUpperCase()
            : existing.discount_type;

        const discount_value = req.body.discount_value !== undefined
            ? Number(req.body.discount_value)
            : Number(existing.discount_value);

        const apply_type = req.body.apply_type !== undefined
            ? String(req.body.apply_type).trim().toUpperCase()
            : existing.apply_type;

        const max_discount = req.body.max_discount !== undefined
            ? req.body.max_discount
            : existing.max_discount;

        const expiry_date = req.body.expiry_date !== undefined
            ? req.body.expiry_date
            : existing.expiry_date;

        // Validate coupon code
        if (!coupon_code) {
            return res.status(400).json({
                success: false,
                message: "Coupon code is required."
            });
        }

        // Validate discount type
        if (!DISCOUNT_TYPES.includes(discount_type)) {
            return res.status(400).json({
                success: false,
                message: "Invalid discount type."
            });
        }

        // Validate apply type
        if (!APPLY_TYPES.includes(apply_type)) {
            return res.status(400).json({
                success: false,
                message: "Invalid apply type."
            });
        }

        // Validate discount value
        if (
            !Number.isFinite(discount_value) ||
            discount_value <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Discount value must be greater than zero."
            });
        }

        if (
            discount_type !== "FLAT" &&
            discount_value > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Percentage discount cannot exceed 100."
            });
        }

        // Validate max discount
        let finalMaxDiscount = null;

        if (discount_type === "UP TO") {

            finalMaxDiscount = Number(max_discount);

            if (
                !Number.isFinite(finalMaxDiscount) ||
                finalMaxDiscount <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Valid max_discount is required for UP TO."
                });
            }
        }

        // Validate expiry date
        let finalExpiry = null;

        if (expiry_date !== null && expiry_date !== "") {

            const parsedExpiry = new Date(expiry_date);

            if (
                Number.isNaN(parsedExpiry.getTime()) ||
                parsedExpiry <= new Date()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Expiry date must be a valid future date."
                });
            }

            finalExpiry = parsedExpiry;
        }

        // Handle applicable IDs
        const child = CHILD_TABLES[apply_type];

        let targetIds = [];

        if (child) {

            const targetKey = child.bodyKey;

            const singularKey = child.column;

            const targetProvided =
                Object.prototype.hasOwnProperty.call(req.body, targetKey) ||
                Object.prototype.hasOwnProperty.call(req.body, singularKey);

            if (targetProvided) {

                targetIds = toIdArray(
                    req.body[targetKey] ?? req.body[singularKey]
                );

                if (!targetIds || !targetIds.length) {
                    return res.status(400).json({
                        success: false,
                        message: `${targetKey} must contain valid IDs.`
                    });
                }

            } else if (apply_type === existing.apply_type) {

                // Keep existing IDs if not provided
                targetIds = existingTargets;

            } else {

                return res.status(400).json({
                    success: false,
                    message: `${targetKey} is required when changing apply_type.`
                });
            }
        }

        // Check duplicate coupon code
        const [duplicate] = await connection.execute(
            `SELECT id
             FROM coupons
             WHERE coupon_code = ? AND id != ?
             LIMIT 1`,
            [coupon_code, couponId]
        );

        if (duplicate.length) {
            return res.status(409).json({
                success: false,
                message: "Coupon code already exists."
            });
        }

        // Update main coupon
        await connection.execute(
            `UPDATE coupons
             SET
                coupon_code = ?,
                discount_type = ?,
                discount_value = ?,
                apply_type = ?,
                max_discount = ?,
                expiry_date = ?
             WHERE id = ?`,
            [
                coupon_code,
                discount_type,
                discount_value,
                apply_type,
                finalMaxDiscount,
                finalExpiry,
                couponId
            ]
        );

        // Delete old child records
        for (const table of Object.values(CHILD_TABLES)) {

            await connection.execute(
                `DELETE FROM ${table.table} WHERE coupon_id = ?`,
                [couponId]
            );
        }

        // Insert updated child records
        if (child) {

            for (const targetId of targetIds) {

                await connection.execute(
                    `INSERT INTO ${child.table}
                    (coupon_id, ${child.column})
                    VALUES (?, ?)`,
                    [couponId, targetId]
                );
            }
        }

        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: "Coupon updated successfully.",
            data: {
                id: couponId,
                coupon_code,
                discount_type,
                discount_value,
                apply_type,
                max_discount: finalMaxDiscount,
                expiry_date: finalExpiry,
                applicable_ids: targetIds
            }
        });

    } catch (error) {

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
                transactionStarted = false;
            } catch (rollbackError) {
                console.error("Rollback error:", rollbackError);
            }
        }

        console.error("Update coupon error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Coupon code or applicable mapping already exists."
            });
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                success: false,
                message: "One of the given product/variant/category IDs does not exist."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to update coupon."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};



// ========================================
// DELETE COUPON
// ========================================
export const deleteCoupon = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {

        // ADMIN CHECK
        if (req.user?.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Only admin can delete coupons."
            });
        }

        const couponId = Number(req.params.id);

        if (!Number.isInteger(couponId) || couponId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid coupon ID is required."
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Check coupon exists
        const [couponRows] = await connection.execute(
            `SELECT id, coupon_code
             FROM coupons
             WHERE id = ?
             LIMIT 1`,
            [couponId]
        );

        if (!couponRows.length) {
            return res.status(404).json({
                success: false,
                message: "Coupon not found."
            });
        }

        const coupon = couponRows[0];

        // Delete child records
        for (const table of Object.values(CHILD_TABLES)) {

            await connection.execute(
                `DELETE FROM ${table.table}
                 WHERE coupon_id = ?`,
                [couponId]
            );
        }

        // Delete main coupon
        await connection.execute(
            `DELETE FROM coupons WHERE id = ?`,
            [couponId]
        );

        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: "Coupon deleted successfully.",
            data: {
                id: coupon.id,
                coupon_code: coupon.coupon_code
            }
        });

    } catch (error) {

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
                transactionStarted = false;
            } catch (rollbackError) {
                console.error("Rollback error:", rollbackError);
            }
        }

        console.error("Delete coupon error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete coupon."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};