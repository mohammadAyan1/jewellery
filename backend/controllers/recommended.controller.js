import db from "../config/db.js";


export const createRecommendedProduct = async (req, res) => {
    let connection;

    try {
        const {
            parent_product_id,
            recommended_product_ids
        } = req.body;

        const parentId = Number(parent_product_id);

        // Validate parent product
        if (!Number.isInteger(parentId) || parentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid parent_product_id is required"
            });
        }

        // Validate recommended products array
        if (
            !Array.isArray(recommended_product_ids) ||
            recommended_product_ids.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Recommended product IDs are required"
            });
        }

        // Maximum 3 products
        if (recommended_product_ids.length > 3) {
            return res.status(400).json({
                success: false,
                message: "Maximum 3 recommended products are allowed"
            });
        }

        const recommendedIds = recommended_product_ids.map(Number);

        // Validate IDs
        if (
            recommendedIds.some(
                id => !Number.isInteger(id) || id <= 0
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid recommended product ID"
            });
        }

        // Duplicate validation
        if (new Set(recommendedIds).size !== recommendedIds.length) {
            return res.status(400).json({
                success: false,
                message: "Duplicate recommended products are not allowed"
            });
        }

        // Parent cannot recommend itself
        if (recommendedIds.includes(parentId)) {
            return res.status(400).json({
                success: false,
                message: "Parent product cannot be its own recommended product"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // Validate all products
        const allIds = [parentId, ...recommendedIds];

        const placeholders = allIds.map(() => "?").join(",");

        const [products] = await connection.execute(
            `SELECT id FROM product WHERE id IN (${placeholders})`,
            allIds
        );

        if (products.length !== allIds.length) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "One or more products do not exist"
            });
        }

        // Insert recommended products
        const values = [];
        const insertPlaceholders = recommendedIds
            .map(() => "(?, ?)")
            .join(",");

        recommendedIds.forEach(id => {
            values.push(parentId, id);
        });

        const [result] = await connection.execute(
            `
            INSERT INTO recommended_product
            (
                parent_product_id,
                recommended_product_id
            )
            VALUES ${insertPlaceholders}
            `,
            values
        );

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Recommended products created successfully",
            data: {
                parent_product_id: parentId,
                recommended_product_ids: recommendedIds,
                inserted_count: result.affectedRows
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Create Recommended Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};



export const getRecommendedProducts = async (req, res) => {
    try {

        const parent_product_id = Number(req.params.parent_product_id);

        if (
            !Number.isInteger(parent_product_id) ||
            parent_product_id <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid parent product ID"
            });
        }

        const [products] = await db.execute(
            `
            SELECT
                rp.id AS recommendation_id,
                rp.parent_product_id,
                p.*

            FROM recommended_product rp

            INNER JOIN product p
                ON p.id = rp.recommended_product_id

            WHERE rp.parent_product_id = ?

            ORDER BY rp.id ASC
            `,
            [parent_product_id]
        );

        return res.status(200).json({
            success: true,
            message: "Recommended products fetched successfully",
            data: products,
            count: products.length
        });

    } catch (error) {

        console.error("Get Recommended Products Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};



export const updateRecommendedProduct = async (req, res) => {
    let connection;

    try {

        const parent_product_id = Number(req.params.parent_product_id);

        const { recommended_product_ids } = req.body;

        if (
            !Number.isInteger(parent_product_id) ||
            parent_product_id <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid parent product ID"
            });
        }

        if (
            !Array.isArray(recommended_product_ids) ||
            recommended_product_ids.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Recommended product IDs are required"
            });
        }

        if (recommended_product_ids.length > 3) {
            return res.status(400).json({
                success: false,
                message: "Maximum 3 recommended products are allowed"
            });
        }

        const recommendedIds = recommended_product_ids.map(Number);

        if (
            recommendedIds.some(
                id => !Number.isInteger(id) || id <= 0
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid recommended product ID"
            });
        }

        if (new Set(recommendedIds).size !== recommendedIds.length) {
            return res.status(400).json({
                success: false,
                message: "Duplicate products are not allowed"
            });
        }

        if (recommendedIds.includes(parent_product_id)) {
            return res.status(400).json({
                success: false,
                message: "Parent product cannot recommend itself"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // Validate products
        const allIds = [parent_product_id, ...recommendedIds];

        const placeholders = allIds.map(() => "?").join(",");

        const [products] = await connection.execute(
            `SELECT id FROM product WHERE id IN (${placeholders})`,
            allIds
        );

        if (products.length !== allIds.length) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "One or more products do not exist"
            });
        }

        // Remove old recommendations
        await connection.execute(
            `
            DELETE FROM recommended_product
            WHERE parent_product_id = ?
            `,
            [parent_product_id]
        );

        // Insert new recommendations
        const insertPlaceholders = recommendedIds
            .map(() => "(?, ?)")
            .join(",");

        const values = [];

        recommendedIds.forEach(id => {
            values.push(parent_product_id, id);
        });

        await connection.execute(
            `
            INSERT INTO recommended_product
            (
                parent_product_id,
                recommended_product_id
            )
            VALUES ${insertPlaceholders}
            `,
            values
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Recommended products updated successfully",
            data: {
                parent_product_id,
                recommended_product_ids: recommendedIds
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Update Recommended Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};




export const deleteRecommendedProduct = async (req, res) => {
    try {

        const parent_product_id = Number(req.params.parent_product_id);

        const recommended_product_id = Number(
            req.params.recommended_product_id
        );

        if (
            !Number.isInteger(parent_product_id) ||
            parent_product_id <= 0 ||
            !Number.isInteger(recommended_product_id) ||
            recommended_product_id <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid product IDs"
            });
        }

        const [result] = await db.execute(
            `
            DELETE FROM recommended_product

            WHERE parent_product_id = ?
            AND recommended_product_id = ?
            `,
            [
                parent_product_id,
                recommended_product_id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Recommended product not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Recommended product deleted successfully"
        });

    } catch (error) {

        console.error("Delete Recommended Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};