import db from "../config/db.js";


// CREATE HOME PAGE PRODUCT
export const createHomePageProduct = async (req, res) => {
    try {

        const {
            home_page_id,
            sub_home_page_id,
            product_id,
            variant_id
        } = req.body;


        const ids = {
            home_page_id,
            sub_home_page_id,
            product_id,
            variant_id
        };


        for (const [key, value] of Object.entries(ids)) {

            if (
                value === undefined ||
                !Number.isInteger(Number(value)) ||
                Number(value) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: `${key} must be a valid positive integer`
                });
            }
        }


        // Validate Home Page, Sub Home Page, Product and Variant
        const [validation] = await db.execute(
            `
            SELECT
                hp.id AS home_page_id,
                shp.id AS sub_home_page_id,
                p.id AS product_id,
                pv.id AS variant_id

            FROM home_page AS hp

            INNER JOIN sub_home_page AS shp
                ON shp.home_page_id = hp.id

            INNER JOIN product AS p
                ON p.id = ?

            INNER JOIN product_variant AS pv
                ON pv.product_id = p.id

            WHERE
                hp.id = ?
                AND shp.id = ?
                AND pv.id = ?
            `,
            [
                product_id,
                home_page_id,
                sub_home_page_id,
                variant_id
            ]
        );


        if (validation.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page, sub home page, product or variant mapping"
            });
        }


        // Insert Product
        const [result] = await db.execute(
            `
            INSERT INTO home_page_product
            (
                home_page_id,
                sub_home_page_id,
                product_id,
                variant_id
            )

            VALUES (?, ?, ?, ?)
            `,
            [
                home_page_id,
                sub_home_page_id,
                product_id,
                variant_id
            ]
        );


        return res.status(201).json({
            success: true,
            message: "Home page product created successfully",

            data: {
                id: result.insertId,
                home_page_id,
                sub_home_page_id,
                product_id,
                variant_id
            }
        });

    } catch (error) {

        console.error("Create Home Page Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// UPDATE HOME PAGE PRODUCT
export const updateHomePageProduct = async (req, res) => {
    try {

        const { id } = req.params;

        const {
            home_page_id,
            sub_home_page_id,
            product_id,
            variant_id
        } = req.body;


        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page product ID"
            });
        }


        const ids = {
            home_page_id,
            sub_home_page_id,
            product_id,
            variant_id
        };


        for (const [key, value] of Object.entries(ids)) {

            if (
                value === undefined ||
                !Number.isInteger(Number(value)) ||
                Number(value) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: `${key} must be a valid positive integer`
                });
            }
        }


        // Check Existing Record
        const [existing] = await db.execute(
            `
            SELECT id
            FROM home_page_product
            WHERE id = ?
            `,
            [id]
        );


        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page product not found"
            });
        }


        // Validate Relationships
        const [validation] = await db.execute(
            `
            SELECT
                hp.id AS home_page_id,
                shp.id AS sub_home_page_id,
                p.id AS product_id,
                pv.id AS variant_id

            FROM home_page AS hp

            INNER JOIN sub_home_page AS shp
                ON shp.home_page_id = hp.id

            INNER JOIN product AS p
                ON p.id = ?

            INNER JOIN product_variant AS pv
                ON pv.product_id = p.id

            WHERE
                hp.id = ?
                AND shp.id = ?
                AND pv.id = ?
            `,
            [
                product_id,
                home_page_id,
                sub_home_page_id,
                variant_id
            ]
        );


        if (validation.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page, sub home page, product or variant mapping"
            });
        }


        const [result] = await db.execute(
            `
            UPDATE home_page_product

            SET
                home_page_id = ?,
                sub_home_page_id = ?,
                product_id = ?,
                variant_id = ?

            WHERE id = ?
            `,
            [
                home_page_id,
                sub_home_page_id,
                product_id,
                variant_id,
                id
            ]
        );


        return res.status(200).json({
            success: true,
            message: "Home page product updated successfully"
        });

    } catch (error) {

        console.error("Update Home Page Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// DELETE HOME PAGE PRODUCT
export const deleteHomePageProduct = async (req, res) => {
    try {

        const { id } = req.params;


        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page product ID"
            });
        }


        const [result] = await db.execute(
            `
            DELETE FROM home_page_product
            WHERE id = ?
            `,
            [id]
        );


        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page product not found"
            });
        }


        return res.status(200).json({
            success: true,
            message: "Home page product deleted successfully"
        });

    } catch (error) {

        console.error("Delete Home Page Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};



// GET ALL HOME PAGE PRODUCTS - PUBLIC
export const getAllHomePageProducts = async (req, res) => {
    try {
        const { home_page_id, sub_home_page_id } = req.query;

        const params = [];
        const conditions = [];

        if (home_page_id !== undefined) {
            if (
                !Number.isSafeInteger(Number(home_page_id)) ||
                Number(home_page_id) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid home_page_id"
                });
            }

            conditions.push("hpp.home_page_id = ?");
            params.push(home_page_id);
        }

        if (sub_home_page_id !== undefined) {
            if (
                !Number.isSafeInteger(Number(sub_home_page_id)) ||
                Number(sub_home_page_id) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid sub_home_page_id"
                });
            }

            conditions.push("hpp.sub_home_page_id = ?");
            params.push(sub_home_page_id);
        }

        let query = `
            SELECT
                hpp.id AS home_page_product_id,
                hpp.created_at,
                hpp.updated_at,

                hp.id AS home_page_id,
                hp.heading,

                shp.id AS sub_home_page_id,
                shp.sub_heading,
                shp.image_url AS sub_home_page_image,

                p.id AS product_id,
                p.product_name,

                c.id AS category_id,
                c.category_name,

                sc.id AS sub_category_id,
                sc.sub_category_name,

                pv.id AS variant_id,
                pv.description AS variant_description,
                pv.SKU,
                pv.attributes,
                pv.stock AS variant_stock,

                (
                    SELECT JSON_ARRAYAGG(vi.image)
                    FROM variant_image AS vi
                    WHERE vi.product_variant_id = pv.id
                ) AS variant_images,

                (
                    SELECT JSON_ARRAYAGG(
                        JSON_OBJECT(
                            'id', vp.id,
                            'country_name', vp.country_name,
                            'selling_price', vp.selling_price,
                            'mrp_price', vp.mrp_price,
                            'discount', vp.discount
                        )
                    )
                    FROM variant_price AS vp
                    WHERE vp.product_variant_id = pv.id
                ) AS variant_prices

            FROM home_page_product AS hpp

            INNER JOIN home_page AS hp
                ON hp.id = hpp.home_page_id

            INNER JOIN sub_home_page AS shp
                ON shp.id = hpp.sub_home_page_id
                AND shp.home_page_id = hp.id

            INNER JOIN product AS p
                ON p.id = hpp.product_id

            INNER JOIN product_variant AS pv
                ON pv.id = hpp.variant_id
                AND pv.product_id = p.id

            LEFT JOIN category AS c
                ON c.id = p.category_id

            LEFT JOIN sub_category AS sc
                ON sc.id = p.sub_category_id

            ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}

            ORDER BY hpp.created_at DESC, hpp.id DESC
        `;

        const [result] = await db.execute(query, params);

        const products = result.map((row) => ({
            id: row.home_page_product_id,

            home_page: {
                id: row.home_page_id,
                heading: row.heading
            },

            sub_home_page: {
                id: row.sub_home_page_id,
                sub_heading: row.sub_heading,
                image_url: row.sub_home_page_image
            },

            product: {
                id: row.product_id,
                product_name: row.product_name,

                category: {
                    id: row.category_id,
                    category_name: row.category_name
                },

                sub_category: {
                    id: row.sub_category_id,
                    sub_category_name: row.sub_category_name
                }
            },

            variant: {
                id: row.variant_id,
                description: row.variant_description,
                SKU: row.SKU,
                attributes: parseJson(row.attributes, {}),
                stock: row.variant_stock,
                images: parseJson(row.variant_images, []),
                prices: parseJson(row.variant_prices, [])
            },

            created_at: row.created_at,
            updated_at: row.updated_at
        }));

        return res.status(200).json({
            success: true,
            message: "Home page products fetched successfully",
            total: products.length,
            data: products
        });

    } catch (error) {
        console.error("Get All Home Page Products Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// Handle JSON values returned by mysql2
const parseJson = (value, fallback) => {
    if (value === null || value === undefined) return fallback;

    if (typeof value === "object") return value;

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};