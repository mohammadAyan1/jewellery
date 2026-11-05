import db from "../config/db.js";

export const updateProductRecord = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const recordId = Number(req.params.recordId);

        const {
            selling_price,
            mrp_price,
            discount,
            stock
        } = req.body;

        // =====================================
        // 1. VALIDATE RECORD ID
        // =====================================

        if (
            !Number.isInteger(recordId) ||
            recordId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid product record ID is required."
            });
        }

        // =====================================
        // 2. VALIDATE REQUEST BODY
        // =====================================

        if (
            selling_price === undefined &&
            mrp_price === undefined &&
            discount === undefined &&
            stock === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "At least one field is required to update."
            });
        }

        const validateNumber = (value, fieldName) => {
            const number = Number(value);

            if (
                value === null ||
                value === "" ||
                !Number.isFinite(number) ||
                number < 0
            ) {
                throw new Error(`${fieldName} must be a valid non-negative number.`);
            }

            return number;
        };

        // =====================================
        // 3. START TRANSACTION
        // =====================================

        connection = await db.getConnection();

        await connection.beginTransaction();

        transactionStarted = true;

        // =====================================
        // 4. FETCH PRODUCT RECORD
        // =====================================

        const [records] = await connection.execute(
            `
            SELECT
                pr.id AS recordId,

                pr.product_id AS productId,
                pr.variant_id AS variantId,
                pr.variant_price_id AS variantPriceId,

                pr.selling_price AS sellingPrice,
                pr.mrp_price AS mrpPrice,
                pr.discount,
                pr.stock,

                vp.country_name AS countryName

            FROM product_record pr

            INNER JOIN variant_price vp
                ON vp.id = pr.variant_price_id

            INNER JOIN product_variant pv
                ON pv.id = pr.variant_id

            WHERE pr.id = ?

            LIMIT 1

            FOR UPDATE
            `,
            [recordId]
        );

        if (records.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Product record not found."
            });
        }

        const record = records[0];

        // =====================================
        // 5. GET UPDATED VALUES
        // =====================================

        const updatedSellingPrice =
            selling_price !== undefined
                ? validateNumber(selling_price, "Selling price")
                : Number(record.sellingPrice);

        const updatedMrpPrice =
            mrp_price !== undefined
                ? validateNumber(mrp_price, "MRP price")
                : Number(record.mrpPrice);

        const updatedDiscount =
            discount !== undefined
                ? validateNumber(discount, "Discount")
                : Number(record.discount);

        const updatedStock =
            stock !== undefined
                ? validateNumber(stock, "Stock")
                : Number(record.stock);

        // =====================================
        // 6. PRICE VALIDATION
        // =====================================

        if (updatedSellingPrice > updatedMrpPrice) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Selling price cannot be greater than MRP price."
            });
        }

        // =====================================
        // 7. UPDATE PRODUCT RECORD
        // =====================================

        await connection.execute(
            `
            UPDATE product_record

            SET
                selling_price = ?,
                mrp_price = ?,
                discount = ?,
                stock = ?

            WHERE id = ?
            `,
            [
                updatedSellingPrice,
                updatedMrpPrice,
                updatedDiscount,
                updatedStock,
                recordId
            ]
        );

        // =====================================
        // 8. UPDATE VARIANT PRICE
        // =====================================

        await connection.execute(
            `
            UPDATE variant_price

            SET
                selling_price = ?,
                mrp_price = ?,
                discount = ?

            WHERE id = ?
            `,
            [
                updatedSellingPrice,
                updatedMrpPrice,
                updatedDiscount,
                record.variantPriceId
            ]
        );

        // =====================================
        // 9. UPDATE VARIANT STOCK
        // =====================================

        await connection.execute(
            `
            UPDATE product_variant

            SET stock = ?

            WHERE id = ?
            `,
            [
                updatedStock,
                record.variantId
            ]
        );

        // =====================================
        // 10. SYNC STOCK IN ALL PRODUCT RECORDS
        // =====================================

        await connection.execute(
            `
            UPDATE product_record

            SET stock = ?

            WHERE variant_id = ?
            `,
            [
                updatedStock,
                record.variantId
            ]
        );

        // =====================================
        // 11. COMMIT TRANSACTION
        // =====================================

        await connection.commit();

        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: "Product price and stock updated successfully.",

            data: {
                recordId: record.recordId,

                productId: record.productId,

                variantId: record.variantId,

                variantPriceId: record.variantPriceId,

                countryName: record.countryName,

                sellingPrice: updatedSellingPrice,

                mrpPrice: updatedMrpPrice,

                discount: updatedDiscount,

                stock: updatedStock
            }
        });

    } catch (error) {

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Rollback failed:", rollbackError);
            }
        }

        console.error("Update product record error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update product price and stock.",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }

    }
};