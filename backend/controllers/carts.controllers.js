import db from "../config/db.js";

export const createsCart = async (req, res) => {
    let connection;

    try {
        const { id, guestId } = req.user || {};

        const { variantId, quantity = 1 } = req.body || {};

        // 1. Validate user or guest
        if (!id && !guestId) {
            return res.status(401).json({
                success: false,
                message: "User or guest authentication required."
            });
        }

        // 2. Validate variantId
        if (
            variantId === undefined ||
            variantId === null ||
            !Number.isInteger(Number(variantId)) ||
            Number(variantId) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid variantId is required."
            });
        }

        // 3. Validate quantity
        const qty = Number(quantity);

        if (!Number.isFinite(qty) || qty <= 0) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be greater than zero."
            });
        }

        // 4. Get database connection
        connection = await db.getConnection();

        await connection.beginTransaction();

        // 5. Check whether variant price exists
        const [variantPrices] = await connection.execute(
            `SELECT id
             FROM variant_price
             WHERE id = ?
             LIMIT 1`,
            [Number(variantId)]
        );

        if (variantPrices.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Product variant price not found."
            });
        }

        // 6. Find active cart
        let cartQuery;
        let cartParams;

        if (id) {
            cartQuery = `
                SELECT id
                FROM cart
                WHERE user_id = ?
                  AND status = 'ACTIVE'
                LIMIT 1
                FOR UPDATE
            `;

            cartParams = [id];
        } else {
            cartQuery = `
                SELECT id
                FROM cart
                WHERE guest_id = ?
                  AND status = 'ACTIVE'
                LIMIT 1
                FOR UPDATE
            `;

            cartParams = [guestId];
        }

        const [carts] = await connection.execute(
            cartQuery,
            cartParams
        );

        let cartId;

        // 7. Create cart if it does not exist
        if (carts.length === 0) {
            const [cartResult] = await connection.execute(
                `INSERT INTO cart (user_id, guest_id)
                 VALUES (?, ?)`,
                [
                    id || null,
                    id ? null : guestId
                ]
            );

            cartId = cartResult.insertId;
        } else {
            cartId = carts[0].id;
        }

        // 8. Add product to cart
        // If the same variant exists, increase quantity.
        await connection.execute(
            `INSERT INTO cart_items (
                cart_id,
                product_variant_price_id,
                quantity
            )
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE
                quantity = quantity + VALUES(quantity),
                updated_at = CURRENT_TIMESTAMP`,
            [
                cartId,
                Number(variantId),
                qty
            ]
        );

        // 9. Fetch updated cart item
        const [items] = await connection.execute(
            `SELECT
                ci.id,
                ci.cart_id,
                ci.product_variant_price_id AS variantId,
                ci.quantity,
                ci.created_at,
                ci.updated_at
             FROM cart_items ci
             WHERE ci.cart_id = ?
               AND ci.product_variant_price_id = ?
             LIMIT 1`,
            [cartId, Number(variantId)]
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Product added to cart successfully.",
            data: {
                cartId,
                item: items[0]
            }
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Create Cart Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to add product to cart."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


export const getCart = async (req, res) => {
    try {
        const { id, guestId } = req.user || {};

        // =====================================
        // 1. Validate User / Guest
        // =====================================

        if (!id && !guestId) {
            return res.status(401).json({
                success: false,
                message: "User or guest authentication required."
            });
        }

        // =====================================
        // 2. Find Active Cart
        // =====================================

        let cartQuery;
        let cartParams;

        if (id) {
            cartQuery = `
SELECT
id,
    user_id,
    guest_id,
    status,
    created_at,
    updated_at
                FROM cart
                WHERE user_id = ?
    AND status = 'ACTIVE'
                ORDER BY id DESC
                LIMIT 1
    `;

            cartParams = [id];
        } else {
            cartQuery = `
SELECT
id,
    user_id,
    guest_id,
    status,
    created_at,
    updated_at
                FROM cart
                WHERE guest_id = ?
    AND status = 'ACTIVE'
                ORDER BY id DESC
                LIMIT 1
    `;

            cartParams = [guestId];
        }

        const [carts] = await db.execute(
            cartQuery,
            cartParams
        );

        // =====================================
        // 3. If Cart Does Not Exist
        // =====================================

        if (carts.length === 0) {
            return res.status(200).json({
                success: true,
                message: "Your cart is empty.",
                data: {
                    cartId: null,
                    type: id ? "USER" : "GUEST",
                    status: null,
                    items: [],
                    totalItems: 0,
                    totalQuantity: 0,
                    subtotal: 0
                }
            });
        }

        const cart = carts[0];

        // =====================================
        // 4. Fetch Cart Items + Product Details
        // =====================================

        const [items] = await db.execute(
            `
    SELECT
        ci.id AS cartItemId,
        ci.cart_id AS cartId,
        ci.quantity AS cartQuantity,
        ci.created_at AS cartItemCreatedAt,
        ci.updated_at AS cartItemUpdatedAt,

        vp.id AS variantPriceId,
        vp.country_name AS countryName,
        vp.selling_price AS sellingPrice,
        vp.mrp_price AS mrpPrice,
        vp.discount AS discount,

        pv.id AS variantId,
        pv.description AS variantDescription,
        pv.SKU AS SKU,
        pv.attributes AS attributes,
        pv.stock AS stock,

        p.id AS productId,
        p.product_name AS productName,

        c.id AS categoryId,
        c.category_name AS categoryName,

        sc.id AS subCategoryId,
        sc.sub_category_name AS subCategoryName,

        (
            SELECT COALESCE(
                JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', vi.id,
                        'image', vi.image
                    )
                ),
                JSON_ARRAY()
            )
            FROM variant_image vi
            WHERE vi.product_variant_id = pv.id
        ) AS images

    FROM cart_items ci

    INNER JOIN variant_price vp
        ON vp.id = ci.product_variant_price_id

    INNER JOIN product_variant pv
        ON pv.id = vp.product_variant_id

    INNER JOIN product p
        ON p.id = pv.product_id

    LEFT JOIN category c
        ON c.id = p.category_id

    LEFT JOIN sub_category sc
        ON sc.id = p.sub_category_id

    WHERE ci.cart_id = ?

    ORDER BY ci.created_at DESC
    `,
            [cart.id]
        );

        // =====================================
        // 5. Format Cart Items
        // =====================================

        const formattedItems = items.map((item) => {
            let images = item.images;

            if (typeof images === "string") {
                try {
                    images = JSON.parse(images);
                } catch {
                    images = [];
                }
            }

            if (!Array.isArray(images)) {
                images = [];
            }

            const quantity = Number(item.cartQuantity);
            const sellingPrice = Number(item.sellingPrice);
            const mrpPrice = Number(item.mrpPrice);

            return {
                cartItemId: item.cartItemId,
                cartId: item.cartId,
                quantity,
                createdAt: item.cartItemCreatedAt,
                updatedAt: item.cartItemUpdatedAt,

                product: {
                    id: item.productId,
                    name: item.productName,
                    createdAt: item.productCreatedAt,
                    updatedAt: item.productUpdatedAt,

                    category: item.categoryId
                        ? {
                            id: item.categoryId,
                            name: item.categoryName
                        }
                        : null,

                    subCategory: item.subCategoryId
                        ? {
                            id: item.subCategoryId,
                            name: item.subCategoryName
                        }
                        : null
                },

                variant: {
                    id: item.variantId,
                    description: item.variantDescription,
                    SKU: item.SKU,

                    attributes:
                        typeof item.attributes === "string"
                            ? JSON.parse(item.attributes)
                            : item.attributes,

                    stock: Number(item.stock),
                    images,

                    createdAt: item.variantCreatedAt,
                    updatedAt: item.variantUpdatedAt
                },

                price: {
                    id: item.variantPriceId,
                    countryName: item.countryName,
                    sellingPrice,
                    mrpPrice,
                    discount: Number(item.discount),
                    createdAt: item.priceCreatedAt,
                    updatedAt: item.priceUpdatedAt
                },

                itemTotal: Number(
                    (sellingPrice * quantity).toFixed(2)
                )
            };
        });

        // =====================================
        // 6. Calculate Totals
        // =====================================

        const totalQuantity = formattedItems.reduce(
            (total, item) => total + item.quantity,
            0
        );

        const subtotal = Number(
            formattedItems
                .reduce(
                    (total, item) => total + item.itemTotal,
                    0
                )
                .toFixed(2)
        );

        // =====================================
        // 7. Send Response
        // =====================================

        return res.status(200).json({
            success: true,
            message: "Cart fetched successfully.",

            data: {
                cartId: cart.id,
                type: id ? "USER" : "GUEST",
                status: cart.status,

                items: formattedItems,

                totalItems: formattedItems.length,
                totalQuantity,
                subtotal
            }
        });

    } catch (error) {
        console.error("Get Cart Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch cart.",
            error: error.message
        });
    }
};


// ========================================
// 1. INCREASE CART ITEM QUANTITY
// ========================================
export const increaseCartItem = async (req, res) => {
    let connection;

    try {
        const { id, guestId } = req.user || {};
        const { cartItemId } = req.params;

        if (!id && !guestId) {
            return res.status(401).json({
                success: false,
                message: "User or guest authentication required."
            });
        }

        if (!Number.isInteger(Number(cartItemId)) || Number(cartItemId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid cartItemId is required."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const ownerColumn = id ? "user_id" : "guest_id";
        const ownerId = id || guestId;

        const [items] = await connection.execute(
            `SELECT
                ci.id,
                ci.quantity,
                ci.product_variant_price_id,
                vp.product_variant_id,
                pv.stock
             FROM cart_items ci
             INNER JOIN cart c ON c.id = ci.cart_id
             INNER JOIN variant_price vp
                ON vp.id = ci.product_variant_price_id
             INNER JOIN product_variant pv
                ON pv.id = vp.product_variant_id
             WHERE ci.id = ?
               AND c.${ownerColumn} = ?
               AND c.status = 'ACTIVE'
             FOR UPDATE`,
            [Number(cartItemId), ownerId]
        );

        if (items.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Cart item not found."
            });
        }

        const item = items[0];
        const newQuantity = Number(item.quantity) + 1;

        if (newQuantity > Number(item.stock)) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Requested quantity exceeds available stock.",
                availableStock: Number(item.stock)
            });
        }

        await connection.execute(
            `UPDATE cart_items
             SET quantity = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [newQuantity, Number(cartItemId)]
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Cart item quantity increased successfully.",
            data: {
                cartItemId: Number(cartItemId),
                quantity: newQuantity
            }
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Increase Cart Item Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to increase cart item quantity."
        });

    } finally {
        if (connection) connection.release();
    }
};

// ========================================
// 2. DECREASE CART ITEM QUANTITY
// ========================================
export const decreaseCartItem = async (req, res) => {
    let connection;

    try {
        const { id, guestId } = req.user || {};
        const { cartItemId } = req.params;

        if (!id && !guestId) {
            return res.status(401).json({
                success: false,
                message: "User or guest authentication required."
            });
        }

        if (!Number.isInteger(Number(cartItemId)) || Number(cartItemId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid cartItemId is required."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const ownerColumn = id ? "user_id" : "guest_id";
        const ownerId = id || guestId;

        const [items] = await connection.execute(
            `SELECT ci.id, ci.quantity
             FROM cart_items ci
             INNER JOIN cart c ON c.id = ci.cart_id
             WHERE ci.id = ?
               AND c.${ownerColumn} = ?
               AND c.status = 'ACTIVE'
             FOR UPDATE`,
            [Number(cartItemId), ownerId]
        );

        if (items.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Cart item not found."
            });
        }

        const currentQuantity = Number(items[0].quantity);

        // Quantity 1 hone par item remove kar denge.
        if (currentQuantity <= 1) {
            await connection.execute(
                `DELETE FROM cart_items WHERE id = ?`,
                [Number(cartItemId)]
            );

            await connection.commit();

            return res.status(200).json({
                success: true,
                message: "Cart item removed because quantity reached zero.",
                data: {
                    cartItemId: Number(cartItemId),
                    quantity: 0,
                    removed: true
                }
            });
        }

        const newQuantity = currentQuantity - 1;

        await connection.execute(
            `UPDATE cart_items
             SET quantity = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [newQuantity, Number(cartItemId)]
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Cart item quantity decreased successfully.",
            data: {
                cartItemId: Number(cartItemId),
                quantity: newQuantity,
                removed: false
            }
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Decrease Cart Item Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to decrease cart item quantity."
        });

    } finally {
        if (connection) connection.release();
    }
};

// ========================================
// 3. REMOVE SINGLE PRODUCT FROM CART
// ========================================
export const removeCartItem = async (req, res) => {
    let connection;

    try {
        const { id, guestId } = req.user || {};
        const { cartItemId } = req.params;

        if (!id && !guestId) {
            return res.status(401).json({
                success: false,
                message: "User or guest authentication required."
            });
        }

        if (!Number.isInteger(Number(cartItemId)) || Number(cartItemId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid cartItemId is required."
            });
        }

        const ownerColumn = id ? "user_id" : "guest_id";
        const ownerId = id || guestId;

        const [result] = await db.execute(
            `DELETE ci
             FROM cart_items ci
             INNER JOIN cart c ON c.id = ci.cart_id
             WHERE ci.id = ?
               AND c.${ownerColumn} = ?
               AND c.status = 'ACTIVE'`,
            [Number(cartItemId), ownerId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Product removed from cart successfully.",
            data: {
                cartItemId: Number(cartItemId)
            }
        });

    } catch (error) {
        console.error("Remove Cart Item Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to remove product from cart."
        });
    }
};

// ========================================
// 4. CLEAR COMPLETE CART
// ========================================
export const clearCart = async (req, res) => {
    let connection;

    try {
        const { id, guestId } = req.user || {};

        if (!id && !guestId) {
            return res.status(401).json({
                success: false,
                message: "User or guest authentication required."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const ownerColumn = id ? "user_id" : "guest_id";
        const ownerId = id || guestId;

        const [carts] = await connection.execute(
            `SELECT id
             FROM cart
             WHERE ${ownerColumn} = ?
               AND status = 'ACTIVE'
             FOR UPDATE`,
            [ownerId]
        );

        if (carts.length === 0) {
            await connection.rollback();

            return res.status(200).json({
                success: true,
                message: "Your cart is already empty.",
                deletedItems: 0
            });
        }

        const cartId = carts[0].id;

        const [result] = await connection.execute(
            `DELETE FROM cart_items WHERE cart_id = ?`,
            [cartId]
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Cart cleared successfully.",
            data: {
                cartId,
                deletedItems: result.affectedRows
            }
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Clear Cart Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to clear cart."
        });

    } finally {
        if (connection) connection.release();
    }
};


