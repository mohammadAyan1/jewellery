import db from "../config/db.js";


class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}


const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const PAYMENT_METHODS = ["COD", "ONLINE"];

// apply_type -> child table suffix, column name, aur cart item ki key
const SCOPES = {
    PRODUCT: { suffix: "products", column: "product_id", itemKey: "product_id" },
    VARIANT: { suffix: "variants", column: "variant_id", itemKey: "variant_id" },
    CATEGORY: { suffix: "categories", column: "category_id", itemKey: "category_id" },
    SUBCATEGORY: { suffix: "subcategories", column: "subcategory_id", itemKey: "sub_category_id" },
};

// prefix = "coupon" ya "reward"
// Coupon/reward kin items par valid hai, uska check function return karta hai
async function buildEligibility(connection, prefix, rule) {
    if (rule.apply_type === "ALL") return () => true;

    const scope = SCOPES[rule.apply_type];
    if (!scope) throw new HttpError(400, `Invalid apply type on ${prefix}.`);

    const [rows] = await connection.execute(
        `SELECT ${scope.column} AS target_id
         FROM ${prefix}_${scope.suffix}
         WHERE ${prefix}_id = ?`,
        [rule.id]
    );

    const ids = new Set(rows.map((r) => Number(r.target_id)));
    return (item) => ids.has(Number(item[scope.itemKey]));
}

// Coupon/reward ka discount amount nikalta hai (base = eligible items ka total)
function calcDiscount(rule, base) {
    const value = Number(rule.discount_value);
    let discount = 0;

    if (rule.discount_type === "FLAT") {
        discount = value;
    } else {
        // PERCENTAGE ya UP TO
        discount = (base * value) / 100;

        if (rule.discount_type === "UP TO" && rule.max_discount != null) {
            discount = Math.min(discount, Number(rule.max_discount));
        }
    }

    return round2(Math.min(discount, base));
}

// Discount ko eligible items me unke amount ke hisaab se split karta hai
function applyDiscount(items, isEligible, rule, field, label) {
    const eligible = items.filter(isEligible);

    if (eligible.length === 0) {
        throw new HttpError(400, `This ${label} is not applicable on any product in your cart.`);
    }

    const base = round2(eligible.reduce((sum, i) => sum + i.net, 0));
    const total = calcDiscount(rule, base);

    let allocated = 0;

    eligible.forEach((item, index) => {
        const share =
            index === eligible.length - 1
                ? round2(total - allocated) // remainder last item ko, rounding error se bachne ke liye
                : round2((item.net / base) * total);

        allocated = round2(allocated + share);
        item[field] = share;
        item.net = round2(item.net - share);
    });

    return total;
}

// User ke purane unpaid ONLINE orders cancel karta hai aur unka stock wapas karta hai
// (taki retry par duplicate orders / double stock minus na ho)
async function cancelStaleOnlineOrders(connection, userId) {
    const [staleOrders] = await connection.execute(
        `SELECT id FROM orders
         WHERE user_id = ?
           AND payment_method = 'ONLINE'
           AND payment_status IN ('PENDING', 'FAILED')
           AND order_status = 'PENDING'
         FOR UPDATE`,
        [userId]
    );

    for (const stale of staleOrders) {
        const [staleItems] = await connection.execute(
            `SELECT product_variant_id, quantity FROM order_item WHERE order_id = ?`,
            [stale.id]
        );

        for (const si of staleItems) {
            await connection.execute(
                `UPDATE product_variant SET stock = stock + ? WHERE id = ?`,
                [si.quantity, si.product_variant_id]
            );
        }

        await connection.execute(
            `UPDATE orders
             SET order_status = 'CANCELLED', payment_status = 'FAILED'
             WHERE id = ?`,
            [stale.id]
        );

        await connection.execute(
            `UPDATE payments SET payment_status = 'FAILED'
             WHERE order_id = ? AND payment_status = 'PENDING'`,
            [stale.id]
        );
    }
}

// ===================== CART SE ORDER =====================
export const createOrder = async (req, res) => {
    let connection;

    try {
        const userId = req.user?.id;
        const coupon = req.body?.coupon ? String(req.body.coupon).trim().toUpperCase() : null;
        const reward = req.body?.reward ? String(req.body.reward).trim() : null;
        const paymentMethod = String(req.body?.payment_method || "").trim().toUpperCase();

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "user must be login",
            });
        }

        if (!PAYMENT_METHODS.includes(paymentMethod)) {
            return res.status(400).json({
                success: false,
                message: "payment_method must be COD or ONLINE.",
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. User ka ACTIVE cart (lock, taki double-click par 2 order na bane)
        const [carts] = await connection.execute(
            `SELECT id FROM cart
             WHERE user_id = ? AND status = 'ACTIVE'
             LIMIT 1
             FOR UPDATE`,
            [userId]
        );

        if (carts.length === 0) {
            throw new HttpError(404, "Cart not found.");
        }

        const cartId = carts[0].id;

        // Purane unpaid ONLINE orders cancel + stock wapas
        await cancelStaleOnlineOrders(connection, userId);

        // 2. Cart ke saare items (price, variant, product sab DB se)
        const [rows] = await connection.execute(
            `SELECT
                ci.id AS cart_item_id,
                ci.quantity,
                vp.id AS variant_price_id,
                vp.selling_price,
                vp.mrp_price,
                vp.discount,
                vp.country_name,
                pv.id AS variant_id,
                pv.description,
                p.id AS product_id,
                p.product_name,
                p.category_id,
                p.sub_category_id
             FROM cart_items ci
             INNER JOIN variant_price vp ON vp.id = ci.product_variant_price_id
             INNER JOIN product_variant pv ON pv.id = vp.product_variant_id
             INNER JOIN product p ON p.id = pv.product_id
             WHERE ci.cart_id = ?`,
            [cartId]
        );

        if (rows.length === 0) {
            throw new HttpError(400, "Your cart is empty.");
        }

        // 3. Product discount (%) lagao: selling_price - (selling_price * discount / 100)
        const items = rows.map((r) => {
            const quantity = Number(r.quantity);
            const sellingPrice = Number(r.selling_price);
            const productDiscount = Number(r.discount) || 0; // percentage

            const unitPrice = round2(sellingPrice - (sellingPrice * productDiscount) / 100);
            const gross = round2(unitPrice * quantity);

            return {
                ...r,
                quantity,
                unit_price: unitPrice,
                gross,
                net: gross, // coupon + reward ke baad ye kam hota jayega
                coupon_discount: 0,
                reward_discount: 0,
            };
        });

        const subtotal = round2(items.reduce((sum, i) => sum + i.gross, 0));

        // 4. Coupon apply
        let couponRow = null;
        let couponTotal = 0;

        if (coupon) {
            const [coupons] = await connection.execute(
                `SELECT id, discount_type, discount_value, apply_type, max_discount
                 FROM coupons
                 WHERE coupon_code = ?
                   AND (expiry_date IS NULL OR expiry_date > NOW())
                 LIMIT 1`,
                [coupon]
            );

            if (coupons.length === 0) {
                throw new HttpError(404, "Coupon code is wrong or expired.");
            }

            couponRow = coupons[0];

            const isEligible = await buildEligibility(connection, "coupon", couponRow);
            couponTotal = applyDiscount(items, isEligible, couponRow, "coupon_discount", "coupon");
        }

        // 5. Reward apply (sirf isi user ka, aur jo abhi use nahi hua)
        let rewardRow = null;
        let rewardTotal = 0;

        if (reward) {
            const [rewards] = await connection.execute(
                `SELECT id, discount_type, discount_value, apply_type, max_discount
                 FROM rewards
                 WHERE rewards_code = ? AND user_id = ? AND is_used = 0
                 LIMIT 1
                 FOR UPDATE`,
                [reward, userId]
            );

            if (rewards.length === 0) {
                throw new HttpError(404, "Reward code is wrong or already used.");
            }

            rewardRow = rewards[0];

            const isEligible = await buildEligibility(connection, "reward", rewardRow);
            rewardTotal = applyDiscount(items, isEligible, rewardRow, "reward_discount", "reward");
        }

        const totalAmount = round2(items.reduce((sum, i) => sum + i.net, 0));

        // 6. Initial statuses
        const paymentStatus = paymentMethod === "ONLINE" ? "PENDING" : "UNPAID";
        const orderStatus = paymentMethod === "ONLINE" ? "PENDING" : "CONFIRMED";

        // 7. Order insert
        const [orderResult] = await connection.execute(
            `INSERT INTO orders
                (
                    user_id,
                    coupons_id,
                    rewards_id,
                    payment_method,
                    order_type,
                    payment_status,
                    order_status,
                    subtotal,
                    coupon_discount,
                    reward_discount,
                    total_amount
                )
             VALUES (?, ?, ?, ?, 'CART', ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                couponRow ? couponRow.id : null,
                rewardRow ? rewardRow.id : null,
                paymentMethod,
                paymentStatus,
                orderStatus,
                subtotal,
                couponTotal,
                rewardTotal,
                totalAmount,
            ]
        );

        const orderId = orderResult.insertId;


        await connection.execute(
            `INSERT INTO order_status(
            order_id,
            order_status
            ) VALUES(?,?)`, [orderId, orderStatus]
        );

        // 8. Order items insert + stock minus (ONLINE me ye stock reserve hai)
        for (const item of items) {
            const [stockUpdate] = await connection.execute(
                `UPDATE product_variant
                 SET stock = stock - ?
                 WHERE id = ? AND stock >= ?`,
                [item.quantity, item.variant_id, item.quantity]
            );

            if (stockUpdate.affectedRows === 0) {
                throw new HttpError(400, `Not enough stock for ${item.product_name}.`);
            }

            await connection.execute(
                `INSERT INTO order_item (
                    product_name,
                    variant_description,
                    product_variant_id,
                    product_variant_price_id,
                    selling_price,
                    mrp_price,
                    discount,
                    country_name,
                    quantity,
                    coupon_discount,
                    reward_discount,
                    total_amount,
                    order_id
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    item.product_name,
                    item.description ?? "",
                    item.variant_id,
                    item.variant_price_id,
                    item.selling_price,
                    item.mrp_price,
                    item.discount,
                    item.country_name,
                    item.quantity,
                    item.coupon_discount,
                    item.reward_discount,
                    item.net,
                    orderId,
                ]
            );
        }

        // 9. Sirf COD me abhi reward used + cart clear.
        //    ONLINE me ye kaam payment SUCCESS hone ke baad verifyPayment me hoga.
        if (paymentMethod === "COD") {
            if (rewardRow) {
                await connection.execute(
                    `UPDATE rewards SET is_used = 1 WHERE id = ?`,
                    [rewardRow.id]
                );
            }

            await connection.execute(`DELETE FROM cart_items WHERE cart_id = ?`, [cartId]);
            await connection.execute(`UPDATE cart SET status = 'CONVERTED' WHERE id = ?`, [cartId]);
        }

        await connection.commit();

        return res.status(201).json({
            success: true,
            message:
                paymentMethod === "ONLINE"
                    ? "Order created. Please complete the payment."
                    : "Order created successfully.",
            data: {
                order_id: orderId,
                payment_method: paymentMethod,
                payment_status: paymentStatus,
                order_status: orderStatus,
                subtotal,
                coupon_discount: couponTotal,
                reward_discount: rewardTotal,
                total_amount: totalAmount,
                cart_cleared: paymentMethod === "COD",
            },
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => { });
        }

        if (error instanceof HttpError) {
            return res.status(error.status).json({
                success: false,
                message: error.message,
            });
        }

        console.error("Create order error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create order.",
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// ===================== BUY NOW (DIRECT SINGLE ITEM ORDER) =====================
// Cart ko bilkul touch nahi karta. Sirf ek variant_price + quantity se order banta hai.
export const createOrderSingle = async (req, res) => {
    let connection;

    try {
        const userId = req.user?.id;
        const coupon = req.body?.coupon ? String(req.body.coupon).trim().toUpperCase() : null;
        const reward = req.body?.reward ? String(req.body.reward).trim() : null;
        const paymentMethod = String(req.body?.payment_method || "").trim().toUpperCase();
        const variantPriceId = Number(req.body?.variant_price_id);
        const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "user must be login",
            });
        }

        if (!PAYMENT_METHODS.includes(paymentMethod)) {
            return res.status(400).json({
                success: false,
                message: "payment_method must be COD or ONLINE.",
            });
        }

        if (!Number.isInteger(variantPriceId) || variantPriceId <= 0) {
            return res.status(400).json({
                success: false,
                message: "variant_price_id is required.",
            });
        }

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).json({
                success: false,
                message: "quantity must be a whole number greater than 0.",
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Purane unpaid ONLINE orders cancel + stock wapas
        await cancelStaleOnlineOrders(connection, userId);

        // 1. Sirf ye ek item (price, variant, product sab DB se)
        const [rows] = await connection.execute(
            `SELECT
                vp.id AS variant_price_id,
                vp.selling_price,
                vp.mrp_price,
                vp.discount,
                vp.country_name,
                pv.id AS variant_id,
                pv.description,
                p.id AS product_id,
                p.product_name,
                p.category_id,
                p.sub_category_id
             FROM variant_price vp
             INNER JOIN product_variant pv ON pv.id = vp.product_variant_id
             INNER JOIN product p ON p.id = pv.product_id
             WHERE vp.id = ?
             LIMIT 1`,
            [variantPriceId]
        );

        if (rows.length === 0) {
            throw new HttpError(404, "Product not found.");
        }

        // 2. Product discount (%) lagao
        const items = rows.map((r) => {
            const sellingPrice = Number(r.selling_price);
            const productDiscount = Number(r.discount) || 0; // percentage

            const unitPrice = round2(sellingPrice - (sellingPrice * productDiscount) / 100);
            const gross = round2(unitPrice * quantity);

            return {
                ...r,
                quantity,
                unit_price: unitPrice,
                gross,
                net: gross, // coupon + reward ke baad ye kam hota jayega
                coupon_discount: 0,
                reward_discount: 0,
            };
        });

        const subtotal = round2(items.reduce((sum, i) => sum + i.gross, 0));

        // 3. Coupon apply
        let couponRow = null;
        let couponTotal = 0;

        if (coupon) {
            const [coupons] = await connection.execute(
                `SELECT id, discount_type, discount_value, apply_type, max_discount
                 FROM coupons
                 WHERE coupon_code = ?
                   AND (expiry_date IS NULL OR expiry_date > NOW())
                 LIMIT 1`,
                [coupon]
            );

            if (coupons.length === 0) {
                throw new HttpError(404, "Coupon code is wrong or expired.");
            }

            couponRow = coupons[0];

            const isEligible = await buildEligibility(connection, "coupon", couponRow);
            couponTotal = applyDiscount(items, isEligible, couponRow, "coupon_discount", "coupon");
        }

        // 4. Reward apply (sirf isi user ka, aur jo abhi use nahi hua)
        let rewardRow = null;
        let rewardTotal = 0;

        if (reward) {
            const [rewards] = await connection.execute(
                `SELECT id, discount_type, discount_value, apply_type, max_discount
                 FROM rewards
                 WHERE rewards_code = ? AND user_id = ? AND is_used = 0
                 LIMIT 1
                 FOR UPDATE`,
                [reward, userId]
            );

            if (rewards.length === 0) {
                throw new HttpError(404, "Reward code is wrong or already used.");
            }

            rewardRow = rewards[0];

            const isEligible = await buildEligibility(connection, "reward", rewardRow);
            rewardTotal = applyDiscount(items, isEligible, rewardRow, "reward_discount", "reward");
        }

        const totalAmount = round2(items.reduce((sum, i) => sum + i.net, 0));

        // 5. Initial statuses
        const paymentStatus = paymentMethod === "ONLINE" ? "PENDING" : "UNPAID";
        const orderStatus = paymentMethod === "ONLINE" ? "PENDING" : "CONFIRMED";

        // 6. Order insert (order_type = BUY_NOW)
        const [orderResult] = await connection.execute(
            `INSERT INTO orders
                (
                    user_id,
                    coupons_id,
                    rewards_id,
                    payment_method,
                    order_type,
                    payment_status,
                    order_status,
                    subtotal,
                    coupon_discount,
                    reward_discount,
                    total_amount
                )
             VALUES (?, ?, ?, ?, 'BUY_NOW', ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                couponRow ? couponRow.id : null,
                rewardRow ? rewardRow.id : null,
                paymentMethod,
                paymentStatus,
                orderStatus,
                subtotal,
                couponTotal,
                rewardTotal,
                totalAmount,
            ]
        );

        const orderId = orderResult.insertId;

        // 7. Order items insert + stock minus (ONLINE me ye stock reserve hai)
        for (const item of items) {
            const [stockUpdate] = await connection.execute(
                `UPDATE product_variant
                 SET stock = stock - ?
                 WHERE id = ? AND stock >= ?`,
                [item.quantity, item.variant_id, item.quantity]
            );

            if (stockUpdate.affectedRows === 0) {
                throw new HttpError(400, `Not enough stock for ${item.product_name}.`);
            }

            await connection.execute(
                `INSERT INTO order_item (
                    product_name,
                    variant_description,
                    product_variant_id,
                    product_variant_price_id,
                    selling_price,
                    mrp_price,
                    discount,
                    country_name,
                    quantity,
                    coupon_discount,
                    reward_discount,
                    total_amount,
                    order_id
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    item.product_name,
                    item.description ?? "",
                    item.variant_id,
                    item.variant_price_id,
                    item.selling_price,
                    item.mrp_price,
                    item.discount,
                    item.country_name,
                    item.quantity,
                    item.coupon_discount,
                    item.reward_discount,
                    item.net,
                    orderId,
                ]
            );
        }

        // 8. Sirf COD me abhi reward used mark karo.
        //    ONLINE me ye payment SUCCESS hone ke baad verifyPayment me hoga.
        //    Buy Now me cart ko touch nahi karte.
        if (paymentMethod === "COD" && rewardRow) {
            await connection.execute(
                `UPDATE rewards SET is_used = 1 WHERE id = ?`,
                [rewardRow.id]
            );
        }

        await connection.commit();

        return res.status(201).json({
            success: true,
            message:
                paymentMethod === "ONLINE"
                    ? "Order created. Please complete the payment."
                    : "Order created successfully.",
            data: {
                order_id: orderId,
                order_type: "BUY_NOW",
                payment_method: paymentMethod,
                payment_status: paymentStatus,
                order_status: orderStatus,
                subtotal,
                coupon_discount: couponTotal,
                reward_discount: rewardTotal,
                total_amount: totalAmount,
                cart_cleared: false,
            },
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => { });
        }

        if (error instanceof HttpError) {
            return res.status(error.status).json({
                success: false,
                message: error.message,
            });
        }

        console.error("Create buy now order error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create order.",
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


export const getAllOrderByUser = async (req, res) => {
    try {
        const { id } = req.user;

        const [result] = await db.execute(
            `SELECT
                o.*,
                oi.id AS order_item_id,
                oi.product_name,
                oi.variant_description,
                oi.product_variant_id,
                oi.product_variant_price_id,
                oi.selling_price,
                oi.mrp_price,
                oi.discount,
                oi.country_name,
                oi.quantity,
                oi.total_amount AS item_total_amount,
                oi.coupon_discount AS item_coupon_discount,
                oi.reward_discount AS item_reward_discount

            FROM orders AS o

            LEFT JOIN order_item AS oi
                ON oi.order_id = o.id

            WHERE o.user_id = ?

            ORDER BY o.created_at DESC`,
            [id]
        );

        // Group order items by order ID
        const ordersMap = new Map();

        for (const row of result) {

            if (!ordersMap.has(row.id)) {
                ordersMap.set(row.id, {
                    id: row.id,
                    user_id: row.user_id,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                    rewards_id: row.rewards_id,
                    coupons_id: row.coupons_id,
                    subtotal: row.subtotal,
                    coupon_discount: row.coupon_discount,
                    reward_discount: row.reward_discount,
                    total_amount: row.total_amount,
                    payment_method: row.payment_method,
                    order_type: row.order_type,
                    payment_status: row.payment_status,
                    order_status: row.order_status,
                    orderItems: []
                });
            }

            // Add order items
            if (row.order_item_id !== null) {
                ordersMap.get(row.id).orderItems.push({
                    id: row.order_item_id,
                    product_name: row.product_name,
                    variant_description: row.variant_description,
                    product_variant_id: row.product_variant_id,
                    product_variant_price_id: row.product_variant_price_id,
                    selling_price: row.selling_price,
                    mrp_price: row.mrp_price,
                    discount: row.discount,
                    country_name: row.country_name,
                    quantity: row.quantity,
                    total_amount: row.item_total_amount,
                    coupon_discount: row.item_coupon_discount,
                    reward_discount: row.item_reward_discount
                });
            }
        }

        const orders = Array.from(ordersMap.values());

        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            totalOrders: orders.length,
            data: orders
        });

    } catch (error) {
        console.error("Get All Order Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// get all order for admin with user details 
export const getAllOrderForAdmin = async (req, res) => {
    try {
        // const { id } = req.user;

        const [result] = await db.execute(
            `SELECT
                o.*,
                oi.id AS order_item_id,
                oi.product_name,
                oi.variant_description,
                oi.product_variant_id,
                oi.product_variant_price_id,
                oi.selling_price,
                oi.mrp_price,
                oi.discount,
                oi.country_name,
                oi.quantity,
                oi.total_amount AS item_total_amount,
                oi.coupon_discount AS item_coupon_discount,
                oi.reward_discount AS item_reward_discount,
                u.name,
                u.email,
                u.phone,
                u.country_code,
                u.image_url

            FROM orders AS o

            LEFT JOIN order_item AS oi
                ON oi.order_id = o.id
            LEFT JOIN users AS u
                ON o.user_id=u.id
            ORDER BY o.created_at DESC`,
        );

        // Group order items by order ID
        const ordersMap = new Map();

        for (const row of result) {

            if (!ordersMap.has(row.id)) {
                ordersMap.set(row.id, {
                    id: row.id,
                    user_id: row.user_id,
                    created_at: row.created_at,
                    updated_at: row.updated_at,
                    rewards_id: row.rewards_id,
                    coupons_id: row.coupons_id,
                    subtotal: row.subtotal,
                    coupon_discount: row.coupon_discount,
                    reward_discount: row.reward_discount,
                    total_amount: row.total_amount,
                    payment_method: row.payment_method,
                    order_type: row.order_type,
                    payment_status: row.payment_status,
                    order_status: row.order_status,
                    user_name: row.name,
                    email: row.email,
                    phone: row.phone,
                    country_code: row.country_code,
                    image_url: row.image_url,
                    orderItems: []
                });
            }

            // Add order items
            if (row.order_item_id !== null) {
                ordersMap.get(row.id).orderItems.push({
                    id: row.order_item_id,
                    product_name: row.product_name,
                    variant_description: row.variant_description,
                    product_variant_id: row.product_variant_id,
                    product_variant_price_id: row.product_variant_price_id,
                    selling_price: row.selling_price,
                    mrp_price: row.mrp_price,
                    discount: row.discount,
                    country_name: row.country_name,
                    quantity: row.quantity,
                    total_amount: row.item_total_amount,
                    coupon_discount: row.item_coupon_discount,
                    reward_discount: row.item_reward_discount
                });
            }
        }

        const orders = Array.from(ordersMap.values());

        return res.status(200).json({
            success: true,
            message: "Orders fetched successfully",
            totalOrders: orders.length,
            data: orders
        });

    } catch (error) {
        console.error("Get All Order Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// update the order status 
export const updateOrderStatus = async (req, res) => {
    let connection;

    try {
        const { orderId } = req.params;
        const { order_status } = req.body;


        // Allowed statuses
        const allowedStatuses = [
            "PENDING",
            "CONFIRMED",
            "PROCESSING",
            "SHIPPED",
            "DELIVERED",
            "CANCELLED",
            "RETURN",
            "RETURN_REQUEST",
            "RETURN_ACCEPT",
            "RETURN_REJECT",
        ];

        // Validate order ID
        if (!Number.isInteger(Number(orderId)) || Number(orderId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        // Validate status
        const newStatus = String(order_status || "").trim().toUpperCase();

        if (!allowedStatuses.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status",
                allowedStatuses
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // 1. Check order exists and lock the row
        const [orders] = await connection.execute(
            `SELECT id, order_status
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );

        if (orders.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const currentStatus = orders[0].order_status;

        // 2. Check same status
        if (currentStatus === newStatus) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: `Order is already ${newStatus}`
            });
        }

        // 3. Update current status in orders table
        await connection.execute(
            `UPDATE orders
             SET order_status = ?
             WHERE id = ?`,
            [newStatus, orderId]
        );


        await connection.execute(
            `UPDATE order_item
            SET order_item_status = ?
            WHERE order_id = ?`, [newStatus, orderId]
        )

        // 4. Insert status history
        const [history] = await connection.execute(
            `INSERT INTO order_status (
                order_id,
                order_status
            ) VALUES (?, ?)`,
            [orderId, newStatus]
        );

        // 5. Commit transaction
        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully",

            data: {
                order_id: Number(orderId),
                previous_status: currentStatus,
                current_status: newStatus,
                history_id: history.insertId
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Update Order Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update order status",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};




// Return Order Request
export const returnOrderRequest = async (req, res) => {
    let connection;

    try {
        const { orderId } = req.params;
        const { order_status, remark } = req.body;


        // Allowed statuses
        const allowedStatuses = [
            "RETURN_REQUEST"
        ];



        if (!remark) {
            return res.status(400).json({
                success: false,
                message: "Remark is compulsory"
            });
        }

        // Validate order ID
        if (!Number.isInteger(Number(orderId)) || Number(orderId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        // Validate status
        const newStatus = String(order_status || "").trim().toUpperCase();

        if (!allowedStatuses.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status",
                allowedStatuses
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // 1. Check order exists and lock the row
        const [orders] = await connection.execute(
            `SELECT id, order_status
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );

        if (orders.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const currentStatus = orders[0].order_status;

        // 2. Check same status
        if (currentStatus === newStatus) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: `Order is already ${newStatus}`
            });
        }

        // 3. Update current status in orders table
        await connection.execute(
            `UPDATE orders
             SET order_status = ?
             WHERE id = ?`,
            [newStatus, orderId]
        );

        // 4. Insert status history
        const [history] = await connection.execute(
            `INSERT INTO order_status (
                order_id,
                order_status,
                remark
            ) VALUES (?, ?, ?)`,
            [orderId, newStatus, remark || null]
        );

        // 5. Commit transaction
        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully",

            data: {
                order_id: Number(orderId),
                previous_status: currentStatus,
                current_status: newStatus,
                history_id: history.insertId
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Update Order Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update order status",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};


// Return Order Item Request
export const returnOrderItemRequest = async (req, res) => {
    let connection;

    try {
        const { orderId, orderItemId } = req.params;
        const { order_status, remark } = req.body;


        // Allowed statuses
        const allowedStatuses = [
            "RETURN_REQUEST"
        ];



        if (!remark) {
            return res.status(400).json({
                success: false,
                message: "Remark is compulsory"
            });
        }

        // Validate order ID
        if (!Number.isInteger(Number(orderId)) || Number(orderId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        if (!Number.isInteger(Number(orderItemId)) || Number(orderItemId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order item ID"
            });
        }

        // Validate status
        const newStatus = String(order_status || "").trim().toUpperCase();

        if (!allowedStatuses.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order item status",
                allowedStatuses
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // 1. Check order exists and lock the row
        const [orders] = await connection.execute(
            `SELECT id, order_status
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );



        if (orders.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }


        // if (orders[0].id !== orderItemId) {
        //     return res.status(400).json({
        //         success: false,
        //         message: `Order item id did not match`
        //     });
        // }


        const currentStatus = orders[0].order_status;

        // 2. Check same status
        if (currentStatus === newStatus) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: `Whole Order is already ${newStatus}`
            });
        }

        // 3. Update current status in orders table
        await connection.execute(
            `UPDATE order_item
             SET order_item_status = ?
             WHERE id = ?`,
            [newStatus, orderItemId]
        );

        // 4. Insert status history
        const [history] = await connection.execute(
            `INSERT INTO order_status (
                order_id,
                order_item_id,
                order_status,
                remark
            ) VALUES (?, ?, ?, ?)`,
            [orderId, orderItemId, newStatus, remark || null]
        );

        // 5. Commit transaction
        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Order item status updated successfully",

            data: {
                order_id: Number(orderId),
                previous_status: currentStatus,
                current_status: newStatus,
                history_id: history.insertId
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Update Order item Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update order item status",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};

// Admin can accept or reject the user return rewuest of the order
export const Accept_Reject_ReturnOrderRequest = async (req, res) => {
    let connection;

    try {
        const { orderId } = req.params;
        const { order_status, remark } = req.body;


        // Allowed statuses
        const allowedStatuses = [
            "RETURN_ACCEPT",
            "RETURN_REJECT"
        ];


        const allowedAdminToToggleOrderReturnRequest = [
            "RETURN_ACCEPT",
            "RETURN_REJECT",
            "RETURN_REQUEST"
        ];




        // Validate order ID
        if (!Number.isInteger(Number(orderId)) || Number(orderId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }

        // Validate status
        const newStatus = String(order_status || "").trim().toUpperCase();

        if (!allowedStatuses.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status",
                allowedStatuses
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // 1. Check order exists and lock the row
        const [orders] = await connection.execute(
            `SELECT id, order_status
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );

        if (orders.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const currentStatus = orders[0].order_status;

        // 2. Check same status


        if (!allowedAdminToToggleOrderReturnRequest.includes(orders[0].order_status)) {
            return res.status(400).json({
                success: false,
                message: "This order is not eligible for return processing."
            });
        }
        // 3. Update current status in orders table
        await connection.execute(
            `UPDATE orders
             SET order_status = ?
             WHERE id = ?`,
            [newStatus, orderId]
        );

        // 4. Insert status history
        const [history] = await connection.execute(
            `INSERT INTO order_status (
                order_id,
                order_status,
                remark
            ) VALUES (?, ?, ?)`,
            [orderId, newStatus, remark || null]
        );

        // 5. Commit transaction
        await connection.commit();

        return res.status(200).json({
            success: true,
            message: `Order Return Request ${newStatus == "RETURN_ACCEPT" ? "Accepted successfully" : "Rejected"} `,

            data: {
                order_id: Number(orderId),
                previous_status: currentStatus,
                current_status: newStatus,
                history_id: history.insertId
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Update Order Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to accept or reject order return request",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};



// Admin can accept or reject the user return rewuest of the order
export const Accept_Reject_ReturnOrderItemRequest = async (req, res) => {
    let connection;

    try {
        const { orderId, orderItemId } = req.params;
        const { order_status, remark } = req.body;


        // Allowed statuses
        const allowedStatuses = [
            "RETURN_ACCEPT",
            "RETURN_REJECT"
        ];


        const allowedAdminToToggleOrderReturnRequest = [
            "RETURN_ACCEPT",
            "RETURN_REJECT",
            "RETURN_REQUEST"
        ];




        // Validate order ID
        if (!Number.isInteger(Number(orderId)) || Number(orderId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order ID"
            });
        }


        // Validate order item ID
        if (!Number.isInteger(Number(orderItemId)) || Number(orderItemId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid order item ID"
            });
        }

        // Validate status
        const newStatus = String(order_status || "").trim().toUpperCase();

        if (!allowedStatuses.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order item status",
                allowedStatuses
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // 1. Check order exists and lock the row
        const [orders] = await connection.execute(
            `SELECT id, order_status
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );

        if (orders.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const currentStatus = orders[0].order_status;

        // 2. Check same status


        // if (!allowedAdminToToggleOrderReturnRequest.includes(orders[0].order_status)) {
        //     return res.status(400).json({
        //         success: false,
        //         message: "This order item is not eligible for return processing."
        //     });
        // }
        // 3. Update current status in orders table
        await connection.execute(
            `UPDATE order_item
             SET order_item_status = ?
             WHERE id = ?`,
            [newStatus, orderItemId]
        );



        // 4. Insert status history
        const [history] = await connection.execute(
            `INSERT INTO order_status (
                order_id,
                order_item_id,
                order_status,
                remark
            ) VALUES (?, ?, ?, ?)`,
            [orderId, orderItemId, newStatus, remark || null]
        );

        // 5. Commit transaction
        await connection.commit();

        return res.status(200).json({
            success: true,
            message: `Order item Return Request ${newStatus == "RETURN_ACCEPT" ? "Accepted successfully" : "Rejected"} `,

            data: {
                order_id: Number(orderId),
                previous_status: currentStatus,
                current_status: newStatus,
                history_id: history.insertId
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Update Order item Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to accept or reject order item return request",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};