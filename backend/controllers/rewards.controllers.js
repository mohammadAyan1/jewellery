import db from "../config/db.js";

const DISCOUNT_TYPES = ["PERCENTAGE", "FLAT", "UP TO"];
const APPLY_TYPES = ["PRODUCT", "VARIANT", "CATEGORY", "SUBCATEGORY", "ALL"];

const CHILD_TABLES = {
    PRODUCT: { table: "reward_products", column: "product_id", bodyKey: "product_ids" },
    VARIANT: { table: "reward_variants", column: "variant_id", bodyKey: "variant_ids" },
    CATEGORY: { table: "reward_categories", column: "category_id", bodyKey: "category_ids" },
    SUBCATEGORY: { table: "reward_subcategories", column: "subcategory_id", bodyKey: "subcategory_ids" },
};

// Body se id ya ids ki array leke saaf number array banata hai
function toIdArray(value) {
    const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
    const ids = list.map(Number);

    if (ids.some((id) => !Number.isInteger(id) || id <= 0)) return null;
    return [...new Set(ids)];
}

export const createReward = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        if (req.user?.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Only admin can create rewards.",
            });
        }

        const {
            user_id,
            discount_value,
            max_discount = null,
        } = req.body;

        const rewards_code = String(req.body.rewards_code || "").trim();
        const discount_type = String(req.body.discount_type || "PERCENTAGE").trim().toUpperCase();
        const apply_type = String(req.body.apply_type || "PRODUCT").trim().toUpperCase();

        if (!rewards_code || !user_id || discount_value === undefined) {
            return res.status(400).json({
                success: false,
                message: "rewards_code, user_id and discount_value are required.",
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

        // User check
        const [users] = await connection.execute(
            `SELECT id FROM users WHERE id = ? AND otp_verify = 1 AND is_deactive = 0 LIMIT 1`,
            [Number(user_id)]
        );

        if (users.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "This user does not exist, is not verified, or is not active.",
            });
        }

        // Duplicate code check
        const [existing] = await connection.execute(
            `SELECT id FROM rewards WHERE rewards_code = ? LIMIT 1`,
            [rewards_code]
        );

        if (existing.length > 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: `Reward code ${rewards_code} already exists. Please use another code.`,
            });
        }

        const [insertReward] = await connection.execute(
            `INSERT INTO rewards
                (rewards_code, user_id, discount_type, discount_value, apply_type, max_discount)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [rewards_code, Number(user_id), discount_type, value, apply_type, maxDiscount]
        );

        const rewardId = insertReward.insertId;

        // Child table me har id ki alag row
        if (child) {
            for (const targetId of targetIds) {
                await connection.execute(
                    `INSERT INTO ${child.table} (reward_id, ${child.column}) VALUES (?, ?)`,
                    [rewardId, targetId]
                );
            }
        }

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "reward created successfully.",
            data: { id: rewardId, rewards_code },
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
                message: "This reward code already exists.",
            });
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                success: false,
                message: "One of the given product/variant/category ids does not exist.",
            });
        }

        console.error("Create reward error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create reward.",
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};