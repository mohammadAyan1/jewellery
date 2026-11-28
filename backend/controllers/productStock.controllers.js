import db from "../config/db.js";

export const addProductStock = async (req, res) => {

    let connection;
    let transactionStarted = false;

    try {

        const {
            product_id,
            variant_id,
            variant_price_id,
            selling_price,
            mrp_price,
            discount,
            stock
        } = req.body;


        // =====================================
        // 1. VALIDATION
        // =====================================

        const productId = Number(product_id);
        const variantId = Number(variant_id);
        const variantPriceId = Number(variant_price_id);

        const sellingPrice = Number(selling_price);
        const mrpPrice = Number(mrp_price);
        const discountValue = Number(discount);
        const addStock = Number(stock);


        if (
            !Number.isInteger(productId) || productId <= 0 ||
            !Number.isInteger(variantId) || variantId <= 0 ||
            !Number.isInteger(variantPriceId) || variantPriceId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid product, variant and variant price IDs are required."
            });
        }


        if (
            selling_price === undefined ||
            mrp_price === undefined ||
            discount === undefined ||
            stock === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "Selling price, MRP, discount and stock are required."
            });
        }


        if (
            !Number.isFinite(sellingPrice) ||
            sellingPrice < 0 ||

            !Number.isFinite(mrpPrice) ||
            mrpPrice < 0 ||

            !Number.isFinite(discountValue) ||
            discountValue < 0 ||

            !Number.isFinite(addStock)
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid non-negative prices, discount and positive stock."
            });
        }


        if (sellingPrice > mrpPrice) {
            return res.status(400).json({
                success: false,
                message: "Selling price cannot be greater than MRP price."
            });
        }


        // =====================================
        // 2. GET CONNECTION AND START TRANSACTION
        // =====================================

        connection = await db.getConnection();

        await connection.beginTransaction();

        transactionStarted = true;


        // =====================================
        // 3. CHECK PRODUCT
        // =====================================

        const [product] = await connection.execute(
            `
            SELECT id
            FROM product
            WHERE id = ?
            LIMIT 1
            `,
            [productId]
        );


        if (product.length === 0) {

            const error = new Error("Product not found.");
            error.statusCode = 404;

            throw error;
        }


        // =====================================
        // 4. CHECK VARIANT AND LOCK ROW
        // =====================================

        const [productVariant] = await connection.execute(
            `
            SELECT
                id,
                product_id,
                stock

            FROM product_variant

            WHERE id = ?
            AND product_id = ?

            LIMIT 1

            FOR UPDATE
            `,
            [
                variantId,
                productId
            ]
        );


        if (productVariant.length === 0) {

            const error = new Error(
                "Product variant not found for this product."
            );

            error.statusCode = 404;

            throw error;
        }


        // =====================================
        // 5. CHECK VARIANT PRICE
        // =====================================

        const [productVariantPrice] = await connection.execute(
            `
            SELECT
                id,
                product_variant_id,
                country_name

            FROM variant_price

            WHERE id = ?
            AND product_variant_id = ?

            LIMIT 1

            FOR UPDATE
            `,
            [
                variantPriceId,
                variantId
            ]
        );


        if (productVariantPrice.length === 0) {

            const error = new Error(
                "Variant price not found for this product variant."
            );

            error.statusCode = 404;

            throw error;
        }


        // =====================================
        // 6. CALCULATE NEW STOCK
        // =====================================

        const currentStock = Number(productVariant[0].stock);

        const newStock = currentStock + addStock;


        if (!Number.isFinite(newStock)) {
            throw new Error("Invalid stock calculation.");
        }


        // =====================================
        // 7. UPDATE VARIANT STOCK
        // =====================================

        const [productVariantStockUpdate] = await connection.execute(
            `
            UPDATE product_variant

            SET stock = ?

            WHERE id = ?
            `,
            [
                newStock,
                variantId
            ]
        );


        if (productVariantStockUpdate.affectedRows === 0) {
            throw new Error("Product variant stock update failed.");
        }


        // =====================================
        // 8. UPDATE VARIANT PRICE
        // =====================================

        const [variantPriceUpdate] = await connection.execute(
            `
            UPDATE variant_price

            SET
                selling_price = ?,
                mrp_price = ?,
                discount = ?

            WHERE id = ?
            `,
            [
                sellingPrice,
                mrpPrice,
                discountValue,
                variantPriceId
            ]
        );


        if (variantPriceUpdate.affectedRows === 0) {
            throw new Error("Variant price update failed.");
        }


        // =====================================
        // 9. CHECK EXISTING PRODUCT RECORD
        // =====================================

        // const [existingRecord] = await connection.execute(
        //     `
        //     SELECT id

        //     FROM product_record

        //     WHERE product_id = ?
        //     AND variant_id = ?
        //     AND variant_price_id = ?

        //     LIMIT 1

        //     FOR UPDATE
        //     `,
        //     [
        //         productId,
        //         variantId,
        //         variantPriceId
        //     ]
        // );


        let productRecordId;


        // =====================================
        // 10. UPDATE OR INSERT PRODUCT RECORD
        // =====================================

        // if (existingRecord.length > 0) {

        //     productRecordId = existingRecord[0].id;

        //     const [recordUpdate] = await connection.execute(
        //         `
        //         UPDATE product_record

        //         SET
        //             selling_price = ?,
        //             mrp_price = ?,
        //             discount = ?,
        //             stock = ?

        //         WHERE id = ?
        //         `,
        //         [
        //             sellingPrice,
        //             mrpPrice,
        //             discountValue,
        //             newStock,
        //             productRecordId
        //         ]
        //     );


        //     if (recordUpdate.affectedRows === 0) {
        //         throw new Error("Product record update failed.");
        //     }

        // } else {

        const [recordInsert] = await connection.execute(
            `
                INSERT INTO product_record (
                    product_id,
                    variant_id,
                    variant_price_id,
                    selling_price,
                    mrp_price,
                    discount,
                    stock
                )

                VALUES (?, ?, ?, ?, ?, ?, ?)
                `,
            [
                productId,
                variantId,
                variantPriceId,
                sellingPrice,
                mrpPrice,
                discountValue,
                addStock
            ]
        );


        if (!recordInsert.insertId) {
            throw new Error("Product record insertion failed.");
        }

        productRecordId = recordInsert.insertId;

        // }


        // =====================================
        // 11. COMMIT TRANSACTION
        // =====================================

        await connection.commit();

        transactionStarted = false;


        // =====================================
        // 12. SUCCESS RESPONSE
        // =====================================

        return res.status(200).json({

            success: true,

            message: "Product stock and price updated successfully.",

            data: {

                product_id: productId,

                variant_id: variantId,

                variant_price_id: variantPriceId,

                product_record_id: productRecordId,

                country_name: productVariantPrice[0].country_name,

                stock: {
                    previous_stock: currentStock,
                    added_stock: addStock,
                    current_stock: newStock
                },

                price: {
                    selling_price: sellingPrice,
                    mrp_price: mrpPrice,
                    discount: discountValue
                }

            }

        });


    } catch (error) {

        if (connection && transactionStarted) {

            try {
                await connection.rollback();
                transactionStarted = false;

            } catch (rollbackError) {

                console.error(
                    "Product stock rollback error:",
                    rollbackError
                );

            }

        }


        console.error("Add product stock error:", error);


        return res.status(error.statusCode || 500).json({

            success: false,

            message: error.statusCode
                ? error.message
                : "Failed to add product stock."

        });


    } finally {

        if (connection) {
            connection.release();
        }

    }

};


export const getAllProductStock = async (req, res) => {
    try {

        const [result] = await db.execute(
            `
            SELECT
                -- Product Details
                p.id AS product_id,
                p.product_name,
                p.created_at AS product_created_at,

                -- Category Details
                c.id AS category_id,
                c.category_name,

                -- Sub Category Details
                sc.id AS sub_category_id,
                sc.sub_category_name,

                -- Product Record Details
                pr.id AS product_record_id,
                pr.selling_price AS record_selling_price,
                pr.mrp_price AS record_mrp_price,
                pr.discount AS record_discount,
                pr.stock AS record_stock,
                pr.created_at AS record_created_at,
                pr.updated_at AS record_updated_at,

                -- Variant Details
                pv.id AS variant_id,
                pv.description AS variant_description,
                pv.SKU,
                pv.attributes,
                pv.stock AS variant_stock,

                -- Variant Price Details
                vp.id AS variant_price_id,
                vp.country_name,
                vp.selling_price AS variant_selling_price,
                vp.mrp_price AS variant_mrp_price,
                vp.discount AS variant_discount

            FROM product AS p

            LEFT JOIN category AS c
                ON c.id = p.category_id

            LEFT JOIN sub_category AS sc
                ON sc.id = p.sub_category_id

            LEFT JOIN product_record AS pr
                ON pr.product_id = p.id

            LEFT JOIN product_variant AS pv
                ON pv.id = pr.variant_id

            LEFT JOIN variant_price AS vp
                ON vp.id = pr.variant_price_id
                AND vp.product_variant_id = pv.id

            ORDER BY
                p.created_at DESC,
                pr.created_at DESC
            `
        );


        // Group Product Records
        const productMap = new Map();

        for (const row of result) {

            // Check Product Exists
            if (!productMap.has(row.product_id)) {

                productMap.set(row.product_id, {

                    product_id: row.product_id,

                    product_name: row.product_name,

                    product_created_at: row.product_created_at,

                    category: {
                        category_id: row.category_id,
                        category_name: row.category_name
                    },

                    sub_category: {
                        sub_category_id: row.sub_category_id,
                        sub_category_name: row.sub_category_name
                    },

                    total_records: 0,

                    product_records: []

                });

            }


            const product = productMap.get(row.product_id);


            // Add Product Records
            if (row.product_record_id !== null) {

                product.product_records.push({

                    product_record_id: row.product_record_id,

                    selling_price: row.record_selling_price,

                    mrp_price: row.record_mrp_price,

                    discount: row.record_discount,

                    stock: row.record_stock,

                    created_at: row.record_created_at,

                    updated_at: row.record_updated_at,

                    variant: {

                        variant_id: row.variant_id,

                        description: row.variant_description,

                        SKU: row.SKU,

                        attributes: row.attributes,

                        stock: row.variant_stock

                    },

                    variant_price: {

                        variant_price_id: row.variant_price_id,

                        country_name: row.country_name,

                        selling_price: row.variant_selling_price,

                        mrp_price: row.variant_mrp_price,

                        discount: row.variant_discount

                    }

                });

                product.total_records++;

            }

        }


        // Convert Map into Array
        const products = Array.from(productMap.values());


        return res.status(200).json({

            success: true,

            message: "Product stock fetched successfully",

            total_products: products.length,

            data: products

        });


    } catch (error) {

        console.error("Get All Product Stock Error:", error);

        return res.status(500).json({

            success: false,

            message: "Internal server error",

            error: error.message

        });

    }
};
