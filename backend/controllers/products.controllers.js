import fs from "fs";
import path from "path";
import db from "../config/db.js";

// Delete uploaded files from disk (used when product creation fails).
function removeUploadedFiles(files = []) {
    for (const file of files) {
        try {
            const absolutePath = path.resolve(process.cwd(), file.path);

            if (fs.existsSync(absolutePath)) {
                fs.unlinkSync(absolutePath);
            }
        } catch (error) {
            console.error("Failed to remove uploaded file:", error);
        }
    }
}

export const createProduct = async (req, res) => {
    let connection;
    let transactionStarted = false;
    let committed = false;

    try {
        const {
            product_name,
            category_id,
            sub_category_id
        } = req.body;

        // Multipart form-data mein variants JSON string hogi.
        let variants;

        try {
            variants = JSON.parse(req.body.variants);
        } catch {
            return res.status(400).json({
                success: false,
                message: "Variants must be valid JSON."
            });
        }

        // Basic validation
        if (
            typeof product_name !== "string" ||
            !product_name.trim() ||
            !Number.isInteger(Number(category_id)) ||
            !Number.isInteger(Number(sub_category_id)) ||
            !Array.isArray(variants) ||
            variants.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid product details and at least one variant are required."
            });
        }

        // Validate each variant before starting transaction
        const skus = new Set();

        for (const variant of variants) {
            if (
                typeof variant.SKU !== "string" ||
                !variant.SKU.trim() ||
                !Array.isArray(variant.prices) ||
                variant.prices.length === 0 ||
                !variant.attributes ||
                typeof variant.attributes !== "object" ||
                Array.isArray(variant.attributes) ||
                !Number.isFinite(Number(variant.stock)) ||
                Number(variant.stock) < 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Each variant requires a SKU, attributes, valid stock and prices."
                });
            }

            const sku = variant.SKU.trim();

            if (skus.has(sku)) {
                return res.status(400).json({
                    success: false,
                    message: `Duplicate SKU in request: ${sku}`
                });
            }

            skus.add(sku);

            for (const price of variant.prices) {
                if (
                    typeof price.country_name !== "string" ||
                    !price.country_name.trim() ||
                    !Number.isFinite(Number(price.selling_price)) ||
                    !Number.isFinite(Number(price.mrp_price)) ||
                    Number(price.selling_price) < 0 ||
                    Number(price.mrp_price) < 0
                ) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid pricing data for SKU ${sku}.`
                    });
                }
            }
        }

        const files = req.organizedFiles || [];

        // mapVariantImages middleware attaches variantIndex to each file.
        for (const file of files) {
            if (
                !Number.isInteger(file.variantIndex) ||
                file.variantIndex < 0 ||
                file.variantIndex >= variants.length
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Each image must be mapped to a valid variant index."
                });
            }

            if (file.category !== "image") {
                return res.status(400).json({
                    success: false,
                    message: "Only image files are allowed for product variants."
                });
            }
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // 1. Validate category and subcategory relationship
        const [categoryRows] = await connection.execute(
            `SELECT id
             FROM sub_category
             WHERE id = ? AND category_id = ?
             LIMIT 1`,
            [Number(sub_category_id), Number(category_id)]
        );

        if (categoryRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "The selected subcategory does not belong to the selected category."
            });
        }

        // 2. Create product
        const [productResult] = await connection.execute(
            `INSERT INTO product (
                product_name,
                category_id,
                sub_category_id
            ) VALUES (?, ?, ?)`,
            [
                product_name.trim(),
                Number(category_id),
                Number(sub_category_id)
            ]
        );

        const productId = productResult.insertId;
        const createdVariants = [];

        // 3. Create variants and related records
        for (let index = 0; index < variants.length; index++) {
            const variant = variants[index];

            const [variantResult] = await connection.execute(
                `INSERT INTO product_variant (
                    description,
                    SKU,
                    attributes,
                    stock,
                    product_id
                ) VALUES (?, ?, ?, ?, ?)`,
                [
                    variant.description || null,
                    variant.SKU.trim(),
                    JSON.stringify(variant.attributes),
                    Number(variant.stock),
                    productId
                ]
            );

            const variantId = variantResult.insertId;

            // product_variant_id_array.push(variantId)

            // 4. Save all images mapped to this variant
            const variantImages = files.filter(
                file => file.variantIndex === index
            );

            for (const image of variantImages) {
                await connection.execute(
                    `INSERT INTO variant_image (
                        image,
                        product_variant_id
                    ) VALUES (?, ?)`,
                    [
                        image.path,
                        variantId
                    ]
                );
            }

            // 5. Save country-wise prices
            const countriesSeen = new Set();

            for (const price of variant.prices) {
                const countryName = price.country_name.trim().toLowerCase();

                if (countriesSeen.has(countryName)) {
                    throw new Error(
                        `Duplicate country price for SKU ${variant.SKU}: ${price.country_name}`
                    );
                }

                countriesSeen.add(countryName);

                const sellingPrice = Number(price.selling_price);
                const mrpPrice = Number(price.mrp_price);


                // const discount = price.discount || 0.00

                // if (
                //     !Number.isFinite(discount) ||
                //     discount < 0
                // ) {
                //     throw new Error(
                //         `Invalid discount for SKU ${variant.SKU}`
                //     );
                // }


                const discount = Number(price.discount ?? 0);

                if (
                    !Number.isFinite(discount) ||
                    discount < 0
                ) {
                    throw new Error(`Invalid discount for SKU ${variant.SKU}`);
                }


                if (sellingPrice > mrpPrice) {
                    throw new Error(
                        `Selling price cannot be greater than MRP for SKU ${variant.SKU}`
                    );
                }


                const [variant_price_Result] = await connection.execute(
                    `INSERT INTO variant_price (
                        country_name,
                        selling_price,
                        mrp_price,
                        discount,
                        product_variant_id
                    ) VALUES (?, ?, ?, ?, ?)`,
                    [
                        price.country_name.trim(),
                        sellingPrice,
                        mrpPrice,
                        discount,
                        variantId
                    ]
                );

                // product_variant_price_id_array.push(variant_Result.insertId);


                await connection.execute(
                    `INSERT INTO product_record(
                        product_id,
                        variant_id,
                        variant_price_id,
                        selling_price,
                        mrp_price,
                        discount,
                        stock
                    )VALUES(?, ?, ?, ?, ?, ?, ?)`, [productId, variantId, variant_price_Result.insertId, sellingPrice, mrpPrice, discount, variant.stock]
                )


            }

            createdVariants.push({
                id: variantId,
                SKU: variant.SKU.trim(),
                images: variantImages.map(image => image.path)
            });
        }



        await connection.commit();
        transactionStarted = false;
        committed = true;

        return res.status(201).json({
            success: true,
            message: "Product and variants created successfully.",
            data: {
                id: productId,
                product_name: product_name.trim(),
                category_id: Number(category_id),
                sub_category_id: Number(sub_category_id),
                variants: createdVariants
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

        console.error("Create product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create product."
        });

    } finally {
        if (connection) {
            connection.release();
        }

        // Product save nahi hua to uploaded files disk se hata do
        if (!committed) {
            removeUploadedFiles(req.organizedFiles || []);
        }
    }
};
// ========================================
// GET PRODUCTS (helpers)
// ========================================

// Products ke saath unke variants, images aur prices attach karta hai.
async function attachVariantDetails(req, products, country) {
    if (products.length === 0) {
        return [];
    }

    const productIds = products.map(product => product.id);

    // 1. Variants
    const [variantRows] = await db.query(
        `SELECT
            id,
            description,
            SKU,
            attributes,
            stock,
            product_id
         FROM product_variant
         WHERE product_id IN (?)
         ORDER BY id ASC`,
        [productIds]
    );

    const variantIds = variantRows.map(variant => variant.id);

    let imageRows = [];
    let priceRows = [];

    if (variantIds.length > 0) {
        // 2. Images
        [imageRows] = await db.query(
            `SELECT
                id,
                image,
                product_variant_id
             FROM variant_image
             WHERE product_variant_id IN (?)
             ORDER BY id ASC`,
            [variantIds]
        );

        // 3. Prices (optional country filter)
        let priceQuery = `
            SELECT
                id AS variant_price_id,
                country_name,
                selling_price,
                mrp_price,
                discount,
                product_variant_id
            FROM variant_price
            WHERE product_variant_id IN (?)
        `;

        const priceParams = [variantIds];

        if (country) {
            priceQuery += " AND LOWER(country_name) = ?";
            priceParams.push(country.toLowerCase());
        }

        priceQuery += " ORDER BY country_name ASC";

        [priceRows] = await db.query(priceQuery, priceParams);
    }

    const baseUrl = `${req.protocol}://${req.get("host")}`;

    // Variant id ke hisaab se images aur prices group karo
    const imagesByVariant = {};
    const pricesByVariant = {};

    for (const image of imageRows) {
        if (!imagesByVariant[image.product_variant_id]) {
            imagesByVariant[image.product_variant_id] = [];
        }

        imagesByVariant[image.product_variant_id].push({
            id: image.id,
            path: image.image,
            url: `${baseUrl}/${image.image}`
        });
    }

    for (const price of priceRows) {
        if (!pricesByVariant[price.product_variant_id]) {
            pricesByVariant[price.product_variant_id] = [];
        }

        pricesByVariant[price.product_variant_id].push({
            variant_price_id: price.variant_price_id,
            country_name: price.country_name,
            selling_price: Number(price.selling_price),
            mrp_price: Number(price.mrp_price),
            discount: Number(price.discount)
        });
    }

    // Product id ke hisaab se variants group karo
    const variantsByProduct = {};

    for (const variant of variantRows) {
        if (!variantsByProduct[variant.product_id]) {
            variantsByProduct[variant.product_id] = [];
        }

        // JSON column kabhi object aata hai, kabhi string
        let attributes = variant.attributes;

        if (typeof attributes === "string") {
            try {
                attributes = JSON.parse(attributes);
            } catch {
                attributes = {};
            }
        }

        variantsByProduct[variant.product_id].push({
            id: variant.id,
            description: variant.description,
            SKU: variant.SKU,
            attributes: attributes || {},
            stock: Number(variant.stock),
            images: imagesByVariant[variant.id] || [],
            prices: pricesByVariant[variant.id] || []
        });
    }

    return products.map(product => ({
        ...product,
        variants: variantsByProduct[product.id] || []
    }));
}

// ========================================
// GET ALL PRODUCTS
// ========================================
export const getProducts = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 10, 1),
            100
        );

        const offset = (page - 1) * limit;

        const { category_id, sub_category_id, search, country } = req.query;

        // Dynamic filters
        const conditions = [];
        const params = [];

        if (category_id !== undefined) {
            if (!Number.isInteger(Number(category_id))) {
                return res.status(400).json({
                    success: false,
                    message: "category_id must be a number."
                });
            }

            conditions.push("p.category_id = ?");
            params.push(Number(category_id));
        }

        if (sub_category_id !== undefined) {
            if (!Number.isInteger(Number(sub_category_id))) {
                return res.status(400).json({
                    success: false,
                    message: "sub_category_id must be a number."
                });
            }

            conditions.push("p.sub_category_id = ?");
            params.push(Number(sub_category_id));
        }

        if (typeof search === "string" && search.trim()) {
            conditions.push("p.product_name LIKE ?");
            params.push(`%${search.trim()}%`);
        }

        const whereClause =
            conditions.length > 0
                ? `WHERE ${conditions.join(" AND ")}`
                : "";

        // Total count (pagination ke liye)
        const [countRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM product p
             ${whereClause}`,
            params
        );

        const total = countRows[0].total;

        // Products
        const [productRows] = await db.query(
            `SELECT
                p.id,
                p.product_name,
                p.category_id,
                c.category_name,
                p.sub_category_id,
                sc.sub_category_name,
                p.created_at,
                p.updated_at
             FROM product p
             INNER JOIN category c ON c.id = p.category_id
             INNER JOIN sub_category sc ON sc.id = p.sub_category_id
             ${whereClause}
             ORDER BY p.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const products = await attachVariantDetails(
            req,
            productRows,
            typeof country === "string" && country.trim()
                ? country.trim()
                : null
        );

        return res.status(200).json({
            success: true,
            message: "Products fetched successfully.",
            data: products,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error("Get products error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch products."
        });
    }
};

// ========================================
// GET SINGLE PRODUCT
// ========================================
export const getProductById = async (req, res) => {
    try {
        const productId = Number(req.params.id);

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid product id is required."
            });
        }

        const { country } = req.query;

        const [productRows] = await db.query(
            `SELECT
                p.id,
                p.product_name,
                p.category_id,
                c.category_name,
                p.sub_category_id,
                sc.sub_category_name,
                p.created_at,
                p.updated_at
             FROM product p
             INNER JOIN category c ON c.id = p.category_id
             INNER JOIN sub_category sc ON sc.id = p.sub_category_id
             WHERE p.id = ?
             LIMIT 1`,
            [productId]
        );

        if (productRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        const [product] = await attachVariantDetails(
            req,
            productRows,
            typeof country === "string" && country.trim()
                ? country.trim()
                : null
        );

        return res.status(200).json({
            success: true,
            message: "Product fetched successfully.",
            data: product
        });

    } catch (error) {
        console.error("Get product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch product."
        });
    }
};




// ========================================
// UPDATE PRODUCT
// ========================================
export const updateProduct = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const productId = Number(req.params.productId);

        // 1. Validate product ID
        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid product ID is required."
            });
        }

        const {
            product_name,
            category_id,
            sub_category_id
        } = req.body;

        // 2. Parse variants
        let variants;

        try {
            variants = typeof req.body.variants === "string"
                ? JSON.parse(req.body.variants)
                : req.body.variants;
        } catch {
            return res.status(400).json({
                success: false,
                message: "Variants must be valid JSON."
            });
        }

        // 3. Basic validation
        if (
            typeof product_name !== "string" ||
            !product_name.trim() ||
            !Number.isInteger(Number(category_id)) ||
            !Number.isInteger(Number(sub_category_id)) ||
            !Array.isArray(variants) ||
            variants.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid product details and variants are required."
            });
        }

        // 4. Validate variants
        const skus = new Set();

        for (const variant of variants) {

            if (
                typeof variant.SKU !== "string" ||
                !variant.SKU.trim() ||
                !Array.isArray(variant.prices) ||
                variant.prices.length === 0 ||
                !variant.attributes ||
                typeof variant.attributes !== "object" ||
                Array.isArray(variant.attributes) ||
                !Number.isFinite(Number(variant.stock)) ||
                Number(variant.stock) < 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Each variant requires valid SKU, attributes, stock and prices."
                });
            }

            const sku = variant.SKU.trim();

            if (skus.has(sku)) {
                return res.status(400).json({
                    success: false,
                    message: `Duplicate SKU: ${sku}`
                });
            }

            skus.add(sku);

            const countriesSeen = new Set();

            for (const price of variant.prices) {

                if (
                    typeof price.country_name !== "string" ||
                    !price.country_name.trim() ||
                    !Number.isFinite(Number(price.selling_price)) ||
                    !Number.isFinite(Number(price.mrp_price)) ||
                    !Number.isFinite(Number(price.discount ?? 0)) ||
                    Number(price.selling_price) < 0 ||
                    Number(price.mrp_price) < 0 ||
                    Number(price.discount ?? 0) < 0
                ) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid pricing data for SKU ${sku}.`
                    });
                }

                const country = price.country_name.trim().toLowerCase();

                if (countriesSeen.has(country)) {
                    return res.status(400).json({
                        success: false,
                        message: `Duplicate country price for SKU ${sku}.`
                    });
                }

                countriesSeen.add(country);
            }
        }

        // 5. Start transaction
        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // 6. Check product exists
        const [productRows] = await connection.execute(
            `SELECT id FROM product WHERE id = ? LIMIT 1`,
            [productId]
        );

        if (productRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        // 7. Validate category and subcategory
        const [categoryRows] = await connection.execute(
            `SELECT id
             FROM sub_category
             WHERE id = ? AND category_id = ?
             LIMIT 1`,
            [
                Number(sub_category_id),
                Number(category_id)
            ]
        );

        if (categoryRows.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Selected subcategory does not belong to selected category."
            });
        }

        // 8. Update product
        await connection.execute(
            `UPDATE product
             SET
                product_name = ?,
                category_id = ?,
                sub_category_id = ?
             WHERE id = ?`,
            [
                product_name.trim(),
                Number(category_id),
                Number(sub_category_id),
                productId
            ]
        );

        const updatedVariants = [];

        // 9. Update or create variants
        for (const variant of variants) {

            let variantId = variant.id
                ? Number(variant.id)
                : null;

            // Existing variant
            if (variantId !== null) {

                if (
                    !Number.isInteger(variantId) ||
                    variantId <= 0
                ) {
                    throw new Error("Invalid variant ID.");
                }

                const [existingVariant] = await connection.execute(
                    `SELECT id
                     FROM product_variant
                     WHERE id = ? AND product_id = ?
                     LIMIT 1`,
                    [variantId, productId]
                );

                if (existingVariant.length === 0) {
                    throw new Error(
                        `Variant ${variantId} does not belong to this product.`
                    );
                }

                // Update existing variant
                await connection.execute(
                    `UPDATE product_variant
                     SET
                        description = ?,
                        SKU = ?,
                        attributes = ?,
                        stock = ?
                     WHERE id = ? AND product_id = ?`,
                    [
                        variant.description || null,
                        variant.SKU.trim(),
                        JSON.stringify(variant.attributes),
                        Number(variant.stock),
                        variantId,
                        productId
                    ]
                );

            } else {

                // Create new variant
                const [variantResult] = await connection.execute(
                    `INSERT INTO product_variant (
                        description,
                        SKU,
                        attributes,
                        stock,
                        product_id
                    ) VALUES (?, ?, ?, ?, ?)`,
                    [
                        variant.description || null,
                        variant.SKU.trim(),
                        JSON.stringify(variant.attributes),
                        Number(variant.stock),
                        productId
                    ]
                );

                variantId = variantResult.insertId;
            }

            // 10. Fetch existing prices
            const [existingPrices] = await connection.execute(
                `SELECT id, country_name
                 FROM variant_price
                 WHERE product_variant_id = ?`,
                [variantId]
            );

            // 11. Update or insert country-wise prices
            for (const price of variant.prices) {

                const countryName = price.country_name.trim();

                const existingPrice = existingPrices.find(
                    item =>
                        item.country_name.trim().toLowerCase() ===
                        countryName.toLowerCase()
                );

                const priceData = [
                    Number(price.selling_price),
                    Number(price.mrp_price),
                    Number(price.discount ?? 0)
                ];

                if (existingPrice) {

                    // Update existing country price
                    await connection.execute(
                        `UPDATE variant_price
                         SET
                            selling_price = ?,
                            mrp_price = ?,
                            discount = ?
                         WHERE id = ?`,
                        [
                            ...priceData,
                            existingPrice.id
                        ]
                    );

                } else {

                    // Insert new country price
                    await connection.execute(
                        `INSERT INTO variant_price (
                            country_name,
                            selling_price,
                            mrp_price,
                            discount,
                            product_variant_id
                        ) VALUES (?, ?, ?, ?, ?)`,
                        [
                            countryName,
                            ...priceData,
                            variantId
                        ]
                    );
                }
            }

            // 12. Fetch existing images (no image modification)
            const [images] = await connection.execute(
                `SELECT id, image
                 FROM variant_image
                 WHERE product_variant_id = ?
                 ORDER BY id ASC`,
                [variantId]
            );

            updatedVariants.push({
                id: variantId,
                SKU: variant.SKU.trim(),
                description: variant.description || null,
                attributes: variant.attributes,
                stock: Number(variant.stock),
                images: images.map(image => ({
                    id: image.id,
                    path: image.image
                })),
                prices: variant.prices
            });
        }

        // 13. Commit transaction
        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: "Product updated successfully.",
            data: {
                id: productId,
                product_name: product_name.trim(),
                category_id: Number(category_id),
                sub_category_id: Number(sub_category_id),
                variants: updatedVariants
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

        console.error("Update product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update product.",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};





// ========================================
// ADD VARIANT IMAGES
// ========================================
export const addVariantImages = async (req, res) => {


    let connection;
    let transactionStarted = false;
    let isDatabaseSuccess = false;

    const files = req.organizedFiles || [];

    try {

        const productId = Number(req.params.productId);
        const variantId = Number(req.params.variantId);

        // Validate IDs
        if (
            !Number.isInteger(productId) || productId <= 0 ||
            !Number.isInteger(variantId) || variantId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid product and variant IDs are required."
            });
        }

        // Validate files
        if (!files.length) {
            return res.status(400).json({
                success: false,
                message: "Please upload at least one image."
            });
        }

        // Validate image MIME types
        for (const file of files) {

            if (!file.mimeType?.startsWith("image/")) {
                return res.status(400).json({
                    success: false,
                    message: "Only image files are allowed."
                });
            }
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Check variant belongs to product
        const [variantRows] = await connection.execute(
            `SELECT id
         FROM product_variant
         WHERE id = ? AND product_id = ?
        LIMIT 1`,
            [variantId, productId]
        );

        if (!variantRows.length) {

            return res.status(404).json({
                success: false,
                message: "Product variant not found."
            });
        }

        const uploadedImages = [];

        // Insert images
        for (const file of files) {

            const [result] = await connection.execute(
                `INSERT INTO variant_image(
            image,
            product_variant_id
        ) VALUES(?, ?)`,
                [
                    file.path,
                    variantId
                ]
            );

            uploadedImages.push({
                id: result.insertId,
                image: file.path,
                product_variant_id: variantId
            });
        }

        await connection.commit();
        transactionStarted = false;
        isDatabaseSuccess = true;

        return res.status(201).json({
            success: true,
            message: "Variant images uploaded successfully.",
            data: uploadedImages
        });

    } catch (error) {

        console.error("Add variant images error:", error);

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
                transactionStarted = false;
            } catch (rollbackError) {
                console.error("Rollback error:", rollbackError);
            }
        }

        return res.status(500).json({
            success: false,
            message: "Failed to upload variant images."
        });

    } finally {

        if (connection) {
            connection.release();
        }

        // Delete organized files if database operation failed
        if (!isDatabaseSuccess) {

            for (const file of files) {

                try {

                    const absolutePath = path.resolve(
                        process.cwd(),
                        file.path
                    );

                    if (fs.existsSync(absolutePath)) {
                        fs.unlinkSync(absolutePath);
                    }

                } catch (cleanupError) {
                    console.error(
                        "File cleanup error:",
                        cleanupError
                    );
                }
            }
        }
    }


};



// ========================================
// DELETE VARIANT IMAGE
// ========================================
export const deleteVariantImage = async (req, res) => {

    let connection;

    try {

        const productId = Number(req.params.productId);
        const variantId = Number(req.params.variantId);
        const imageId = Number(req.params.imageId);

        // Validate IDs
        if (
            !Number.isInteger(productId) ||
            productId <= 0 ||
            !Number.isInteger(variantId) ||
            variantId <= 0 ||
            !Number.isInteger(imageId) ||
            imageId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid product, variant and image IDs are required."
            });
        }

        connection = await db.getConnection();

        // Find image
        const [imageRows] = await connection.execute(
            `SELECT
    vi.id,
        vi.image
             FROM variant_image vi
             INNER JOIN product_variant pv
                ON pv.id = vi.product_variant_id
    WHERE
    vi.id = ?
        AND pv.id = ?
            AND pv.product_id = ?
                LIMIT 1`,
            [
                imageId,
                variantId,
                productId
            ]
        );

        if (!imageRows.length) {

            return res.status(404).json({
                success: false,
                message: "Variant image not found."
            });
        }

        const image = imageRows[0];

        // Delete database record
        const [deleteResult] = await connection.execute(
            `DELETE FROM variant_image
             WHERE id = ? `,
            [imageId]
        );

        if (deleteResult.affectedRows === 0) {

            return res.status(404).json({
                success: false,
                message: "Image not found."
            });
        }

        // Delete physical image from uploads folder
        let fileDeleted = false;

        try {

            const uploadRoot = path.resolve(
                process.cwd(),
                "uploads"
            );

            const absolutePath = path.resolve(
                process.cwd(),
                image.image
            );

            // Security: uploads folder ke bahar file delete nahi hogi
            if (
                absolutePath.startsWith(uploadRoot + path.sep) &&
                fs.existsSync(absolutePath)
            ) {

                fs.unlinkSync(absolutePath);
                fileDeleted = true;
            }

        } catch (fileError) {

            console.error(
                "Image file deletion error:",
                fileError
            );
        }

        return res.status(200).json({
            success: true,
            message: fileDeleted
                ? "Image deleted successfully from database and uploads folder."
                : "Image record deleted, but physical file could not be removed.",
            data: {
                imageId,
                variantId,
                productId,
                image: image.image,
                fileDeleted
            }
        });

    } catch (error) {

        console.error("Delete variant image error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete variant image."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};



// ========================================
// DELETE PRODUCT
// ========================================
export const deleteProduct = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        // ADMIN CHECK
        if (req.user?.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Only admin can delete products."
            });
        }

        const productId = Number(req.params.productId);

        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid productId is required."
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // ========================================
        // 1. CHECK PRODUCT EXISTS
        // ========================================

        const [products] = await connection.execute(
            `SELECT id, product_name
             FROM product
             WHERE id = ?
        FOR UPDATE`,
            [productId]
        );

        if (products.length === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        // ========================================
        // 2. GET ALL VARIANT IMAGES
        // ========================================

        const [images] = await connection.execute(
            `SELECT vi.id, vi.image
             FROM variant_image vi
             INNER JOIN product_variant pv
                ON pv.id = vi.product_variant_id
             WHERE pv.product_id = ? `,
            [productId]
        );

        // ========================================
        // 3. DELETE VARIANT IMAGES RECORDS
        // ========================================

        await connection.execute(
            `DELETE vi
             FROM variant_image vi
             INNER JOIN product_variant pv
                ON pv.id = vi.product_variant_id
             WHERE pv.product_id = ? `,
            [productId]
        );

        // ========================================
        // 4. DELETE VARIANT PRICES
        // ========================================

        await connection.execute(
            `DELETE vp
             FROM variant_price vp
             INNER JOIN product_variant pv
                ON pv.id = vp.product_variant_id
             WHERE pv.product_id = ? `,
            [productId]
        );

        // ========================================
        // 5. DELETE PRODUCT VARIANTS
        // ========================================

        const [variantResult] = await connection.execute(
            `DELETE FROM product_variant
             WHERE product_id = ? `,
            [productId]
        );

        // ========================================
        // 6. DELETE PRODUCT
        // ========================================

        await connection.execute(
            `DELETE FROM product
             WHERE id = ? `,
            [productId]
        );

        // ========================================
        // 7. COMMIT TRANSACTION
        // ========================================

        await connection.commit();
        transactionStarted = false;

        // ========================================
        // 8. DELETE PHYSICAL IMAGE FILES
        // ========================================

        let deletedImages = 0;
        let failedImages = [];

        const uploadsRoot = path.resolve(process.cwd(), "uploads");

        for (const image of images) {

            try {
                const imagePath = path.resolve(
                    process.cwd(),
                    image.image
                );

                // Prevent deletion outside uploads folder
                if (
                    imagePath !== uploadsRoot &&
                    !imagePath.startsWith(uploadsRoot + path.sep)
                ) {
                    failedImages.push({
                        imageId: image.id,
                        reason: "Invalid image path."
                    });

                    continue;
                }

                await fs.unlink(imagePath);
                deletedImages++;

            } catch (error) {

                if (error.code !== "ENOENT") {
                    failedImages.push({
                        imageId: image.id,
                        reason: error.message
                    });
                }
            }
        }

        return res.status(200).json({
            success: true,
            message: "Product deleted successfully.",

            data: {
                productId,
                productName: products[0].product_name,
                deletedVariants: variantResult.affectedRows,
                deletedImages,
                failedImages
            }
        });

    } catch (error) {

        if (connection && transactionStarted) {
            await connection.rollback().catch(() => { });
        }

        console.error("Delete Product Error:", error);

        // Foreign key constraint error
        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                success: false,
                message: "This product is linked with existing records and cannot be deleted."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to delete product."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};


// ========================================
// DELETE PRODUCT VARIANT
// ========================================
export const deleteProductVariant = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {

        // ========================================
        // 1. ADMIN CHECK
        // ========================================

        if (req.user?.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Only admin can delete product variants."
            });
        }

        const productId = Number(req.params.productId);
        const variantId = Number(req.params.variantId);

        if (
            !Number.isInteger(productId) ||
            productId <= 0 ||
            !Number.isInteger(variantId) ||
            variantId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid productId and variantId are required."
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;


        // ========================================
        // 2. CHECK VARIANT BELONGS TO PRODUCT
        // ========================================

        const [variants] = await connection.execute(
            `SELECT
    id,
        product_id,
        SKU,
        description
             FROM product_variant
             WHERE id = ?
        AND product_id = ?
            FOR UPDATE`,
            [variantId, productId]
        );

        if (variants.length === 0) {

            await connection.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Product variant not found."
            });
        }


        // ========================================
        // 3. GET VARIANT IMAGES
        // ========================================

        const [images] = await connection.execute(
            `SELECT id, image
             FROM variant_image
             WHERE product_variant_id = ? `,
            [variantId]
        );


        // ========================================
        // 4. DELETE VARIANT IMAGES FROM DATABASE
        // ========================================

        await connection.execute(
            `DELETE FROM variant_image
             WHERE product_variant_id = ? `,
            [variantId]
        );


        // ========================================
        // 5. DELETE VARIANT PRICES
        // ========================================

        await connection.execute(
            `DELETE FROM variant_price
             WHERE product_variant_id = ? `,
            [variantId]
        );


        // ========================================
        // 6. DELETE PRODUCT VARIANT
        // ========================================

        await connection.execute(
            `DELETE FROM product_variant
             WHERE id = ?
        AND product_id = ? `,
            [variantId, productId]
        );


        // ========================================
        // 7. COMMIT TRANSACTION
        // ========================================

        await connection.commit();
        transactionStarted = false;


        // ========================================
        // 8. DELETE PHYSICAL IMAGE FILES
        // ========================================

        const uploadsRoot = path.resolve(process.cwd(), "uploads");

        let deletedImages = 0;
        const failedImages = [];

        for (const image of images) {

            try {

                const imagePath = path.resolve(
                    process.cwd(),
                    image.image
                );

                // Prevent deletion outside uploads folder
                if (
                    imagePath === uploadsRoot ||
                    !imagePath.startsWith(uploadsRoot + path.sep)
                ) {
                    failedImages.push({
                        imageId: image.id,
                        reason: "Invalid image path."
                    });

                    continue;
                }

                await fs.unlink(imagePath);

                deletedImages++;

            } catch (error) {

                // File already missing is not a failure
                if (error.code !== "ENOENT") {

                    failedImages.push({
                        imageId: image.id,
                        reason: error.message
                    });
                }
            }
        }


        // ========================================
        // 9. SUCCESS RESPONSE
        // ========================================

        return res.status(200).json({
            success: true,
            message: "Product variant deleted successfully.",

            data: {
                productId,
                variantId,
                SKU: variants[0].SKU,
                deletedImages,
                failedImages
            }
        });


    } catch (error) {

        if (connection && transactionStarted) {
            await connection.rollback().catch(() => { });
        }

        console.error("Delete Product Variant Error:", error);

        if (error.code === "ER_ROW_IS_REFERENCED_2") {
            return res.status(409).json({
                success: false,
                message: "This variant is linked with existing orders or records and cannot be deleted."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to delete product variant."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};



// ========================================
// GET SINGLE PRODUCT DETAILS
// WITH VARIANTS, IMAGES, PRICES, REWARDS & COUPONS
// ========================================
export const getProductDetails = async (req, res) => {
    try {
        const productId = Number(req.params.productId);
        const country = req.query.country?.trim() || null;

        // 1. Validate product ID
        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid product ID is required."
            });
        }

        // 2. Get product details
        const [productRows] = await db.query(
            `
            SELECT
                p.id,
                p.product_name,
                p.category_id,
                c.category_name,
                p.sub_category_id,
                sc.sub_category_name,
                p.created_at,
                p.updated_at
            FROM product p
            INNER JOIN category c
                ON c.id = p.category_id
            INNER JOIN sub_category sc
                ON sc.id = p.sub_category_id
            WHERE p.id = ?
            LIMIT 1
            `,
            [productId]
        );

        if (productRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        // 3. Attach variants, images and prices
        const products = await attachVariantDetails(
            req,
            productRows,
            country
        );

        const product = products[0];

        const userId = req.user?.id || null;

        // Default arrays
        product.rewards = [];
        product.coupons = [];

        // ========================================
        // 4. PRODUCT LEVEL REWARDS
        // ========================================

        if (userId) {
            const [rewards] = await db.query(
                `
                SELECT DISTINCT
                    r.id,
                    r.rewards_code,
                    r.discount_type,
                    r.discount_value,
                    r.max_discount,
                    r.apply_type
                FROM rewards r
                WHERE
                    r.user_id = ?
                    AND r.is_used = FALSE
                    AND (
                        r.apply_type = 'ALL'

                        OR (
                            r.apply_type = 'PRODUCT'
                            AND EXISTS (
                                SELECT 1
                                FROM reward_products rp
                                WHERE rp.reward_id = r.id
                                AND rp.product_id = ?
                            )
                        )

                        OR (
                            r.apply_type = 'CATEGORY'
                            AND EXISTS (
                                SELECT 1
                                FROM reward_categories rc
                                WHERE rc.reward_id = r.id
                                AND rc.category_id = ?
                            )
                        )

                        OR (
                            r.apply_type = 'SUBCATEGORY'
                            AND EXISTS (
                                SELECT 1
                                FROM reward_subcategories rs
                                WHERE rs.reward_id = r.id
                                AND rs.subcategory_id = ?
                            )
                        )
                    )
                `,
                [
                    userId,
                    product.id,
                    product.category_id,
                    product.sub_category_id
                ]
            );

            product.rewards = rewards.map(reward => ({
                ...reward,
                discount_value: Number(reward.discount_value),
                max_discount: reward.max_discount === null
                    ? null
                    : Number(reward.max_discount)
            }));
        }

        // ========================================
        // 5. PRODUCT LEVEL COUPONS
        // ========================================

        const [coupons] = await db.query(
            `
            SELECT DISTINCT
                c.id,
                c.coupon_code,
                c.discount_type,
                c.discount_value,
                c.max_discount,
                c.apply_type,
                c.expiry_date
            FROM coupons c
            WHERE
                (
                    c.expiry_date IS NULL
                    OR c.expiry_date >= NOW()
                )
                AND (
                    c.apply_type = 'ALL'

                    OR (
                        c.apply_type = 'PRODUCT'
                        AND EXISTS (
                            SELECT 1
                            FROM coupon_products cp
                            WHERE cp.coupon_id = c.id
                            AND cp.product_id = ?
                        )
                    )

                    OR (
                        c.apply_type = 'CATEGORY'
                        AND EXISTS (
                            SELECT 1
                            FROM coupon_categories cc
                            WHERE cc.coupon_id = c.id
                            AND cc.category_id = ?
                        )
                    )

                    OR (
                        c.apply_type = 'SUBCATEGORY'
                        AND EXISTS (
                            SELECT 1
                            FROM coupon_subcategories cs
                            WHERE cs.coupon_id = c.id
                            AND cs.subcategory_id = ?
                        )
                    )
                )
            `,
            [
                product.id,
                product.category_id,
                product.sub_category_id
            ]
        );

        product.coupons = coupons.map(coupon => ({
            ...coupon,
            discount_value: Number(coupon.discount_value),
            max_discount: coupon.max_discount === null
                ? null
                : Number(coupon.max_discount)
        }));

        // ========================================
        // 6. VARIANT LEVEL REWARDS & COUPONS
        // ========================================

        for (const variant of product.variants) {

            variant.rewards = [];
            variant.coupons = [];

            // ------------------------------------
            // VARIANT REWARDS
            // ------------------------------------

            if (userId) {
                const [variantRewards] = await db.query(
                    `
                    SELECT DISTINCT
                        r.id,
                        r.rewards_code,
                        r.discount_type,
                        r.discount_value,
                        r.max_discount,
                        r.apply_type
                    FROM rewards r
                    INNER JOIN reward_variants rv
                        ON rv.reward_id = r.id
                    WHERE
                        r.user_id = ?
                        AND r.is_used = FALSE
                        AND r.apply_type = 'VARIANT'
                        AND rv.variant_id = ?
                    `,
                    [userId, variant.id]
                );

                variant.rewards = variantRewards.map(reward => ({
                    ...reward,
                    discount_value: Number(reward.discount_value),
                    max_discount: reward.max_discount === null
                        ? null
                        : Number(reward.max_discount)
                }));
            }

            // ------------------------------------
            // VARIANT COUPONS
            // ------------------------------------

            const [variantCoupons] = await db.query(
                `
                SELECT DISTINCT
                    c.id,
                    c.coupon_code,
                    c.discount_type,
                    c.discount_value,
                    c.max_discount,
                    c.apply_type,
                    c.expiry_date
                FROM coupons c
                INNER JOIN coupon_variants cv
                    ON cv.coupon_id = c.id
                WHERE
                    c.apply_type = 'VARIANT'
                    AND cv.variant_id = ?
                    AND (
                        c.expiry_date IS NULL
                        OR c.expiry_date >= NOW()
                    )
                `,
                [variant.id]
            );

            variant.coupons = variantCoupons.map(coupon => ({
                ...coupon,
                discount_value: Number(coupon.discount_value),
                max_discount: coupon.max_discount === null
                    ? null
                    : Number(coupon.max_discount)
            }));
        }

        // ========================================
        // 7. SUCCESS RESPONSE
        // ========================================

        return res.status(200).json({
            success: true,
            message: "Product details fetched successfully.",
            data: product
        });

    } catch (error) {
        console.error("Get product details error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch product details.",
            error: error.message
        });
    }
};