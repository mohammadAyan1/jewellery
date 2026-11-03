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




// ========================================
// HELPER FUNCTIONS
// ========================================


const getValidRewardId = (id) => {
    const value = Number(id);

    return Number.isInteger(value) && value > 0
        ? value
        : null;
};


// ========================================
// HELPER: FETCH REWARD DETAILS
// ========================================

const fetchRewardDetails = async (connection, rewards) => {

    for (const reward of rewards) {

        reward.targets = [];

        const child = CHILD_TABLES[reward.apply_type];

        if (child) {

            const [targets] = await connection.execute(
                `SELECT ${child.column} AS target_id
                 FROM ${child.table}
                 WHERE reward_id = ?`,
                [reward.id]
            );

            reward.targets = targets.map(item => Number(item.target_id));
        }
    }

    return rewards;
};


// ========================================
// 1. GET ALL REWARDS - ADMIN ONLY
// ========================================

export const getAllRewards = async (req, res) => {

    try {



        const [rewards] = await db.execute(
            `SELECT
                r.id,
                r.rewards_code,
                r.user_id,
                r.discount_type,
                r.discount_value,
                r.apply_type,
                r.max_discount,
                r.created_at,
                r.updated_at
             FROM rewards r
             ORDER BY r.id DESC`
        );

        const data = await fetchRewardDetails(db, rewards);

        return res.status(200).json({
            success: true,
            message: "All rewards fetched successfully.",
            total: data.length,
            data
        });

    } catch (error) {

        console.error("Get All Rewards Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch rewards."
        });
    }
};


// ========================================
// 2. GET REWARDS BY USER ID
// ONLY SAME USER CAN ACCESS
// ========================================

export const getRewardsByUserId = async (req, res) => {

    try {

        const userId = getValidRewardId(req.params.userId);

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "Valid userId is required."
            });
        }

        // User sirf apne rewards dekh sakta hai
        if (Number(req.user?.id) !== userId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view these rewards."
            });
        }

        const [rewards] = await db.execute(
            `SELECT
                r.id,
                r.rewards_code,
                r.user_id,
                r.discount_type,
                r.discount_value,
                r.apply_type,
                r.max_discount,
                r.created_at,
                r.updated_at
             FROM rewards r
             WHERE r.user_id = ?
             ORDER BY r.id DESC`,
            [userId]
        );

        const data = await fetchRewardDetails(db, rewards);

        return res.status(200).json({
            success: true,
            message: "User rewards fetched successfully.",
            total: data.length,
            data
        });

    } catch (error) {

        console.error("Get User Rewards Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch user rewards."
        });
    }
};


// ========================================
// 3. UPDATE REWARD - ADMIN ONLY
// ========================================

export const updateReward = async (req, res) => {

    let connection;
    let transactionStarted = false;

    try {



        const rewardId = getValidRewardId(req.params.rewardId);

        if (!rewardId) {
            return res.status(400).json({
                success: false,
                message: "Valid rewardId is required."
            });
        }

        const {
            user_id,
            discount_value,
            max_discount
        } = req.body;

        const rewards_code =
            req.body.rewards_code !== undefined
                ? String(req.body.rewards_code).trim()
                : undefined;

        const discount_type =
            req.body.discount_type !== undefined
                ? String(req.body.discount_type).trim().toUpperCase()
                : undefined;

        const apply_type =
            req.body.apply_type !== undefined
                ? String(req.body.apply_type).trim().toUpperCase()
                : undefined;


        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;


        // Find existing reward

        const [existingRewards] = await connection.execute(
            `SELECT *
             FROM rewards
             WHERE id = ?
             FOR UPDATE`,
            [rewardId]
        );

        if (existingRewards.length === 0) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Reward not found."
            });
        }

        const oldReward = existingRewards[0];


        // ========================================
        // VALIDATE UPDATED VALUES
        // ========================================

        const finalCode =
            rewards_code !== undefined
                ? rewards_code
                : oldReward.rewards_code;

        const finalDiscountType =
            discount_type !== undefined
                ? discount_type
                : oldReward.discount_type;

        const finalApplyType =
            apply_type !== undefined
                ? apply_type
                : oldReward.apply_type;

        const finalDiscountValue =
            discount_value !== undefined
                ? Number(discount_value)
                : Number(oldReward.discount_value);

        const finalUserId =
            user_id !== undefined
                ? Number(user_id)
                : Number(oldReward.user_id);

        const finalMaxDiscount =
            max_discount !== undefined
                ? Number(max_discount)
                : oldReward.max_discount;


        if (!finalCode) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "rewards_code cannot be empty."
            });
        }


        if (!DISCOUNT_TYPES.includes(finalDiscountType)) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: `discount_type must be one of ${DISCOUNT_TYPES.join(", ")}.`
            });
        }


        if (!APPLY_TYPES.includes(finalApplyType)) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: `apply_type must be one of ${APPLY_TYPES.join(", ")}.`
            });
        }


        if (
            !Number.isFinite(finalDiscountValue) ||
            finalDiscountValue <= 0
        ) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "discount_value must be greater than 0."
            });
        }


        if (
            finalDiscountType !== "FLAT" &&
            finalDiscountValue > 100
        ) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Percentage discount must be between 1 and 100."
            });
        }


        let finalMaxDiscountValue = null;

        if (finalDiscountType === "UP TO") {

            finalMaxDiscountValue = Number(finalMaxDiscount);

            if (
                !Number.isFinite(finalMaxDiscountValue) ||
                finalMaxDiscountValue <= 0
            ) {

                await connection.rollback();
                transactionStarted = false;

                return res.status(400).json({
                    success: false,
                    message: "max_discount is required for UP TO discount."
                });
            }
        }


        // ========================================
        // CHECK USER
        // ========================================

        const [users] = await connection.execute(
            `SELECT id
             FROM users
             WHERE id = ?
               AND otp_verify = 1
               AND is_deactive = 0
             LIMIT 1`,
            [finalUserId]
        );

        if (users.length === 0) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "User does not exist, is not verified, or is not active."
            });
        }


        // ========================================
        // CHECK DUPLICATE REWARD CODE
        // ========================================

        const [duplicateCode] = await connection.execute(
            `SELECT id
             FROM rewards
             WHERE rewards_code = ?
               AND id != ?
             LIMIT 1`,
            [finalCode, rewardId]
        );

        if (duplicateCode.length > 0) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: "This reward code already exists."
            });
        }


        // ========================================
        // TARGET IDS
        // ========================================

        const oldChild = CHILD_TABLES[oldReward.apply_type];
        const newChild = CHILD_TABLES[finalApplyType];

        let targetIds = [];

        const targetBodyProvided =
            newChild &&
            (
                Object.prototype.hasOwnProperty.call(
                    req.body,
                    newChild.bodyKey
                ) ||
                Object.prototype.hasOwnProperty.call(
                    req.body,
                    newChild.column
                )
            );

        const applyTypeChanged =
            finalApplyType !== oldReward.apply_type;

        if (newChild) {

            if (targetBodyProvided) {

                targetIds = toIdArray(
                    req.body[newChild.bodyKey] ??
                    req.body[newChild.column]
                );

            } else if (!applyTypeChanged) {

                const [oldTargets] = await connection.execute(
                    `SELECT ${newChild.column} AS target_id
                     FROM ${newChild.table}
                     WHERE reward_id = ?`,
                    [rewardId]
                );

                targetIds = oldTargets.map(item => Number(item.target_id));

            } else {

                targetIds = null;
            }

            if (!targetIds || targetIds.length === 0) {

                await connection.rollback();
                transactionStarted = false;

                return res.status(400).json({
                    success: false,
                    message: `${newChild.bodyKey} is required for apply_type ${finalApplyType}.`
                });
            }

        }


        // ========================================
        // UPDATE REWARD MAIN TABLE
        // ========================================

        await connection.execute(
            `UPDATE rewards
             SET
                rewards_code = ?,
                user_id = ?,
                discount_type = ?,
                discount_value = ?,
                apply_type = ?,
                max_discount = ?
             WHERE id = ?`,
            [
                finalCode,
                finalUserId,
                finalDiscountType,
                finalDiscountValue,
                finalApplyType,
                finalMaxDiscountValue,
                rewardId
            ]
        );


        // ========================================
        // UPDATE CHILD TABLES
        // ========================================

        // Purane target records delete
        if (oldChild) {

            await connection.execute(
                `DELETE FROM ${oldChild.table}
                 WHERE reward_id = ?`,
                [rewardId]
            );
        }


        // Naye target records insert
        if (newChild) {

            for (const targetId of targetIds) {

                await connection.execute(
                    `INSERT INTO ${newChild.table}
                        (reward_id, ${newChild.column})
                     VALUES (?, ?)`,
                    [rewardId, targetId]
                );
            }
        }


        await connection.commit();
        transactionStarted = false;


        // Updated reward fetch

        const [updatedRewards] = await db.execute(
            `SELECT *
             FROM rewards
             WHERE id = ?`,
            [rewardId]
        );

        const updatedData = await fetchRewardDetails(
            db,
            updatedRewards
        );

        return res.status(200).json({
            success: true,
            message: "Reward updated successfully.",
            data: updatedData[0]
        });


    } catch (error) {

        if (connection && transactionStarted) {
            await connection.rollback().catch(() => { });
        }

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "This reward code or target already exists."
            });
        }

        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                success: false,
                message: "One of the given user/product/variant/category ids does not exist."
            });
        }

        console.error("Update Reward Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update reward."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};


// ========================================
// 4. DELETE REWARD - ADMIN ONLY
// ========================================

export const deleteReward = async (req, res) => {

    let connection;
    let transactionStarted = false;

    try {



        const rewardId = getValidRewardId(req.params.rewardId);

        if (!rewardId) {
            return res.status(400).json({
                success: false,
                message: "Valid rewardId is required."
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;


        // Check reward exists

        const [rewards] = await connection.execute(
            `SELECT id, apply_type
             FROM rewards
             WHERE id = ?
             FOR UPDATE`,
            [rewardId]
        );

        if (rewards.length === 0) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Reward not found."
            });
        }


        // Delete related child records

        for (const child of Object.values(CHILD_TABLES)) {

            await connection.execute(
                `DELETE FROM ${child.table}
                 WHERE reward_id = ?`,
                [rewardId]
            );
        }


        // Delete main reward

        await connection.execute(
            `DELETE FROM rewards
             WHERE id = ?`,
            [rewardId]
        );


        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: "Reward deleted successfully.",
            data: {
                rewardId
            }
        });


    } catch (error) {

        if (connection && transactionStarted) {
            await connection.rollback().catch(() => { });
        }

        console.error("Delete Reward Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete reward."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};