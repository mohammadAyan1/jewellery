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


                const discount = price.discount || 0.00

                if (
                    !Number.isFinite(discount) ||
                    discount < 0
                ) {
                    throw new Error(
                        `Invalid discount for SKU ${variant.SKU}`
                    );
                }

                await connection.execute(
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