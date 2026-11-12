
import db from "../config/db.js";

const num = (value) => Number(value) || 0;

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const placeholders = (arr) => arr.map(() => "?").join(",");

const parseProductId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// =========================================================
// CONTROLLER 1: SOLD PRODUCTS REPORT
// =========================================================
// GET /api/admin/reports/sold-products
//
// Optional query params:
//   from              = YYYY-MM-DD  (order date se)
//   to                = YYYY-MM-DD  (order date tak, ye date bhi include hogi)
//   product_id        = kisi ek product ka data
//   include_cancelled = true  (default: CANCELLED aur RETURN orders count nahi hote)
// =========================================================

export const getSoldProductsReport = async (req, res) => {
    try {

        const { from, to, product_id, include_cancelled } = req.query;

        const conditions = [];
        const params = [];

        if (include_cancelled !== "true") {
            conditions.push("o.order_status NOT IN ('CANCELLED', 'RETURN')");
        }

        if (from) {
            conditions.push("o.created_at >= ?");
            params.push(from);
        }

        if (to) {
            conditions.push("o.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
            params.push(to);
        }

        if (product_id) {
            conditions.push("pv.product_id = ?");
            params.push(Number(product_id));
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";


        // =====================================
        // 1. SAB SOLD ORDER ITEMS (+ user + order)
        // =====================================

        const [rows] = await db.execute(`
            SELECT

                oi.id AS order_item_id,
                oi.order_id,
                oi.product_name AS order_product_name,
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
                oi.created_at AS sold_at,

                pv.product_id,
                pv.SKU AS sku,
                pv.attributes,

                p.product_name AS current_product_name,

                o.user_id,
                o.created_at AS order_created_at,
                o.order_type,
                o.payment_method,
                o.payment_status,
                o.order_status,
                o.subtotal AS order_subtotal,
                o.coupon_discount AS order_coupon_discount,
                o.reward_discount AS order_reward_discount,
                o.total_amount AS order_total_amount,
                o.coupons_id,
                o.rewards_id,

                u.name AS user_name,
                u.email AS user_email,
                u.phone AS user_phone,
                u.country_code AS user_country_code

            FROM order_item oi

            INNER JOIN orders o
                ON o.id = oi.order_id

            INNER JOIN users u
                ON u.id = o.user_id

            LEFT JOIN product_variant pv
                ON pv.id = oi.product_variant_id

            LEFT JOIN product p
                ON p.id = pv.product_id

            ${whereClause}

            ORDER BY oi.created_at DESC
        `, params);


        if (rows.length === 0) {
            return res.status(200).json({
                success: true,
                message: "No sold products found",
                data: {
                    summary: {
                        totalProductsSold: 0,
                        totalUnitsSold: 0,
                        totalSalesAmount: 0,
                        totalOrders: 0,
                        totalCustomers: 0
                    },
                    products: []
                }
            });
        }


        // =====================================
        // 2. ORDER STATUS HISTORY + PAYMENTS
        // =====================================

        const orderIds = [...new Set(rows.map((r) => r.order_id))];

        const [statusRows] = await db.execute(`
            SELECT
                order_id,
                order_status,
                create_at AS changed_at
            FROM order_status
            WHERE order_id IN (${placeholders(orderIds)})
            ORDER BY create_at ASC
        `, orderIds);

        const [paymentRows] = await db.execute(`
            SELECT
                id,
                order_id,
                merchant_order_id,
                amount,
                transaction_id,
                payment_status,
                payment_source,
                created_at
            FROM payments
            WHERE order_id IN (${placeholders(orderIds)})
            ORDER BY created_at ASC
        `, orderIds);

        const statusHistoryByOrder = {};
        for (const s of statusRows) {
            if (!statusHistoryByOrder[s.order_id]) statusHistoryByOrder[s.order_id] = [];
            statusHistoryByOrder[s.order_id].push({
                status: s.order_status,
                changedAt: s.changed_at
            });
        }

        // payments.amount paise me stored hai, isliye 100 se divide
        const paymentsByOrder = {};
        for (const pay of paymentRows) {
            const key = Number(pay.order_id);
            if (!paymentsByOrder[key]) paymentsByOrder[key] = [];
            paymentsByOrder[key].push({
                paymentId: Number(pay.id),
                merchantOrderId: pay.merchant_order_id,
                transactionId: pay.transaction_id,
                amount: num(pay.amount) / 100,
                paymentStatus: pay.payment_status,
                paymentSource: pay.payment_source,
                createdAt: pay.created_at
            });
        }


        // =====================================
        // 3. PRODUCT WISE GROUPING
        // =====================================

        const productMap = new Map();

        for (const r of rows) {

            const productKey = r.product_id ?? `NAME_${r.order_product_name}`;
            const quantity = num(r.quantity);
            const lineAmount = num(r.selling_price) * quantity;

            if (!productMap.has(productKey)) {
                productMap.set(productKey, {
                    productId: r.product_id ?? null,
                    productName: r.current_product_name || r.order_product_name,
                    totalUnitsSold: 0,
                    totalSalesAmount: 0,
                    orderIds: new Set(),
                    variantMap: new Map(),
                    customerMap: new Map(),
                    sales: []
                });
            }

            const product = productMap.get(productKey);

            product.totalUnitsSold += quantity;
            product.totalSalesAmount += lineAmount;
            product.orderIds.add(r.order_id);


            // ---------- variant wise ----------

            if (!product.variantMap.has(r.product_variant_id)) {
                product.variantMap.set(r.product_variant_id, {
                    productVariantId: r.product_variant_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes,
                    unitsSold: 0,
                    salesAmount: 0
                });
            }

            const variant = product.variantMap.get(r.product_variant_id);
            variant.unitsSold += quantity;
            variant.salesAmount += lineAmount;


            // ---------- customer wise ----------

            if (!product.customerMap.has(r.user_id)) {
                product.customerMap.set(r.user_id, {
                    userId: r.user_id,
                    name: r.user_name,
                    email: r.user_email,
                    phone: r.user_phone,
                    countryCode: r.user_country_code,
                    unitsBought: 0,
                    totalSpent: 0,
                    orderIds: new Set(),
                    firstPurchasedAt: r.sold_at,
                    lastPurchasedAt: r.sold_at
                });
            }

            const customer = product.customerMap.get(r.user_id);
            customer.unitsBought += quantity;
            customer.totalSpent += lineAmount;
            customer.orderIds.add(r.order_id);

            if (new Date(r.sold_at) < new Date(customer.firstPurchasedAt)) {
                customer.firstPurchasedAt = r.sold_at;
            }
            if (new Date(r.sold_at) > new Date(customer.lastPurchasedAt)) {
                customer.lastPurchasedAt = r.sold_at;
            }


            // ---------- har sale ki full detail ----------

            product.sales.push({

                orderItemId: r.order_item_id,
                orderId: r.order_id,
                soldAt: r.sold_at,

                variant: {
                    productVariantId: r.product_variant_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes
                },

                quantity,
                countryName: r.country_name,
                sellingPrice: num(r.selling_price),
                mrpPrice: num(r.mrp_price),
                discount: num(r.discount),
                lineAmount: round2(lineAmount),
                itemTotalAmount: num(r.item_total_amount),
                itemCouponDiscount: num(r.item_coupon_discount),
                itemRewardDiscount: num(r.item_reward_discount),

                user: {
                    userId: r.user_id,
                    name: r.user_name,
                    email: r.user_email,
                    phone: r.user_phone,
                    countryCode: r.user_country_code
                },

                order: {
                    orderId: r.order_id,
                    createdAt: r.order_created_at,
                    orderType: r.order_type,
                    paymentMethod: r.payment_method,
                    paymentStatus: r.payment_status,
                    orderStatus: r.order_status,
                    subtotal: num(r.order_subtotal),
                    couponId: r.coupons_id,
                    couponDiscount: num(r.order_coupon_discount),
                    rewardId: r.rewards_id,
                    rewardDiscount: num(r.order_reward_discount),
                    totalAmount: num(r.order_total_amount),
                    statusHistory: statusHistoryByOrder[r.order_id] || [],
                    payments: paymentsByOrder[r.order_id] || []
                }
            });
        }


        // =====================================
        // 4. FINAL FORMAT
        // =====================================

        const products = [...productMap.values()]
            .map((p) => ({
                productId: p.productId,
                productName: p.productName,
                totalUnitsSold: p.totalUnitsSold,
                totalSalesAmount: round2(p.totalSalesAmount),
                totalOrders: p.orderIds.size,
                totalCustomers: p.customerMap.size,

                variants: [...p.variantMap.values()].map((v) => ({
                    ...v,
                    salesAmount: round2(v.salesAmount)
                })),

                customers: [...p.customerMap.values()].map((c) => ({
                    userId: c.userId,
                    name: c.name,
                    email: c.email,
                    phone: c.phone,
                    countryCode: c.countryCode,
                    unitsBought: c.unitsBought,
                    totalSpent: round2(c.totalSpent),
                    totalOrders: c.orderIds.size,
                    orderIds: [...c.orderIds],
                    firstPurchasedAt: c.firstPurchasedAt,
                    lastPurchasedAt: c.lastPurchasedAt
                })),

                sales: p.sales
            }))
            .sort((a, b) => b.totalUnitsSold - a.totalUnitsSold);

        const allCustomerIds = new Set(rows.map((r) => r.user_id));

        const summary = {
            totalProductsSold: products.length,
            totalUnitsSold: products.reduce((sum, p) => sum + p.totalUnitsSold, 0),
            totalSalesAmount: round2(products.reduce((sum, p) => sum + p.totalSalesAmount, 0)),
            totalOrders: orderIds.length,
            totalCustomers: allCustomerIds.size
        };

        return res.status(200).json({
            success: true,
            message: "Sold products report fetched successfully",
            data: {
                summary,
                products
            }
        });

    } catch (error) {

        console.error("Sold Products Report Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch sold products report",
            error: error.message
        });

    }
};


// =========================================================
// CONTROLLER 2: ADD TO CART PRODUCTS REPORT
// =========================================================
// GET /api/admin/reports/cart-products
//
// Optional query params:
//   status     = ACTIVE (default) | ABANDONED | CONVERTED | ALL
//   from       = YYYY-MM-DD  (cart item add date se)
//   to         = YYYY-MM-DD  (cart item add date tak)
//   product_id = kisi ek product ka data
// =========================================================

export const getCartProductsReport = async (req, res) => {
    try {

        const { from, to, product_id } = req.query;

        const allowedStatus = ["ACTIVE", "ABANDONED", "CONVERTED", "ALL"];
        const status = (req.query.status || "ACTIVE").toUpperCase();

        if (!allowedStatus.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Allowed values: ${allowedStatus.join(", ")}`
            });
        }

        const conditions = [];
        const params = [];

        if (status !== "ALL") {
            conditions.push("c.status = ?");
            params.push(status);
        }

        if (from) {
            conditions.push("ci.created_at >= ?");
            params.push(from);
        }

        if (to) {
            conditions.push("ci.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
            params.push(to);
        }

        if (product_id) {
            conditions.push("pv.product_id = ?");
            params.push(Number(product_id));
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";


        // =====================================
        // 1. CART ITEMS (+ product + variant + user/guest)
        // =====================================

        const [rows] = await db.execute(`
            SELECT

                ci.id AS cart_item_id,
                ci.cart_id,
                ci.product_variant_price_id,
                ci.quantity,
                ci.created_at AS added_at,
                ci.updated_at AS item_updated_at,

                c.user_id,
                c.guest_id,
                c.status AS cart_status,
                c.created_at AS cart_created_at,

                vp.country_name,
                vp.selling_price,
                vp.mrp_price,
                vp.discount,
                vp.product_variant_id,

                pv.product_id,
                pv.SKU AS sku,
                pv.description AS variant_description,
                pv.attributes,
                pv.stock,

                p.product_name,

                u.name AS user_name,
                u.email AS user_email,
                u.phone AS user_phone,
                u.country_code AS user_country_code

            FROM cart_items ci

            INNER JOIN cart c
                ON c.id = ci.cart_id

            INNER JOIN variant_price vp
                ON vp.id = ci.product_variant_price_id

            INNER JOIN product_variant pv
                ON pv.id = vp.product_variant_id

            INNER JOIN product p
                ON p.id = pv.product_id

            LEFT JOIN users u
                ON u.id = c.user_id

            ${whereClause}

            ORDER BY ci.created_at DESC
        `, params);


        if (rows.length === 0) {
            return res.status(200).json({
                success: true,
                message: "No cart products found",
                data: {
                    filter: { status },
                    summary: {
                        totalProductsInCart: 0,
                        totalCartItems: 0,
                        totalQuantityInCart: 0,
                        totalCarts: 0,
                        totalUsers: 0,
                        totalGuests: 0,
                        totalCartValue: 0
                    },
                    products: []
                }
            });
        }


        // =====================================
        // 2. PRODUCT WISE GROUPING
        // =====================================

        const productMap = new Map();

        for (const r of rows) {

            const quantity = num(r.quantity);
            const itemValue = num(r.selling_price) * quantity;

            const isGuest = !r.user_id;
            const personKey = isGuest ? `GUEST_${r.guest_id}` : `USER_${r.user_id}`;

            if (!productMap.has(r.product_id)) {
                productMap.set(r.product_id, {
                    productId: r.product_id,
                    productName: r.product_name,
                    totalQuantityInCart: 0,
                    totalCartValue: 0,
                    totalCartItems: 0,
                    cartIds: new Set(),
                    variantMap: new Map(),
                    peopleMap: new Map()
                });
            }

            const product = productMap.get(r.product_id);

            product.totalQuantityInCart += quantity;
            product.totalCartValue += itemValue;
            product.totalCartItems += 1;
            product.cartIds.add(r.cart_id);


            // ---------- variant wise ----------

            if (!product.variantMap.has(r.product_variant_id)) {
                product.variantMap.set(r.product_variant_id, {
                    productVariantId: r.product_variant_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes,
                    stock: num(r.stock),
                    quantityInCart: 0,
                    cartValue: 0,
                    peopleKeys: new Set()
                });
            }

            const variant = product.variantMap.get(r.product_variant_id);
            variant.quantityInCart += quantity;
            variant.cartValue += itemValue;
            variant.peopleKeys.add(personKey);


            // ---------- user / guest wise ----------

            if (!product.peopleMap.has(personKey)) {
                product.peopleMap.set(personKey, {
                    type: isGuest ? "GUEST" : "USER",
                    userId: r.user_id || null,
                    guestId: r.guest_id || null,
                    name: isGuest ? null : r.user_name,
                    email: isGuest ? null : r.user_email,
                    phone: isGuest ? null : r.user_phone,
                    countryCode: isGuest ? null : r.user_country_code,
                    totalQuantity: 0,
                    totalValue: 0,
                    firstAddedAt: r.added_at,
                    lastAddedAt: r.added_at,
                    cartItems: []
                });
            }

            const person = product.peopleMap.get(personKey);
            person.totalQuantity += quantity;
            person.totalValue += itemValue;

            if (new Date(r.added_at) < new Date(person.firstAddedAt)) {
                person.firstAddedAt = r.added_at;
            }
            if (new Date(r.added_at) > new Date(person.lastAddedAt)) {
                person.lastAddedAt = r.added_at;
            }

            person.cartItems.push({
                cartItemId: r.cart_item_id,
                cartId: r.cart_id,
                cartStatus: r.cart_status,
                variant: {
                    productVariantId: r.product_variant_id,
                    productVariantPriceId: r.product_variant_price_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes
                },
                countryName: r.country_name,
                sellingPrice: num(r.selling_price),
                mrpPrice: num(r.mrp_price),
                discount: num(r.discount),
                quantity,
                itemValue: round2(itemValue),
                addedAt: r.added_at,
                updatedAt: r.item_updated_at
            });
        }


        // =====================================
        // 3. FINAL FORMAT
        // =====================================

        const products = [...productMap.values()]
            .map((p) => {

                const people = [...p.peopleMap.values()].map((person) => ({
                    ...person,
                    totalValue: round2(person.totalValue)
                }));

                return {
                    productId: p.productId,
                    productName: p.productName,
                    totalQuantityInCart: p.totalQuantityInCart,
                    totalCartValue: round2(p.totalCartValue),
                    totalCartItems: p.totalCartItems,
                    totalCarts: p.cartIds.size,
                    totalPeople: people.length,
                    totalUsers: people.filter((x) => x.type === "USER").length,
                    totalGuests: people.filter((x) => x.type === "GUEST").length,

                    variants: [...p.variantMap.values()].map((v) => ({
                        productVariantId: v.productVariantId,
                        sku: v.sku,
                        description: v.description,
                        attributes: v.attributes,
                        stock: v.stock,
                        quantityInCart: v.quantityInCart,
                        cartValue: round2(v.cartValue),
                        totalPeople: v.peopleKeys.size
                    })),

                    people
                };
            })
            .sort((a, b) => b.totalQuantityInCart - a.totalQuantityInCart);

        const userKeys = new Set();
        const guestKeys = new Set();
        const cartIds = new Set();

        for (const r of rows) {
            cartIds.add(r.cart_id);
            if (r.user_id) userKeys.add(r.user_id);
            else guestKeys.add(r.guest_id);
        }

        const summary = {
            totalProductsInCart: products.length,
            totalCartItems: rows.length,
            totalQuantityInCart: products.reduce((sum, p) => sum + p.totalQuantityInCart, 0),
            totalCarts: cartIds.size,
            totalUsers: userKeys.size,
            totalGuests: guestKeys.size,
            totalCartValue: round2(products.reduce((sum, p) => sum + p.totalCartValue, 0))
        };

        return res.status(200).json({
            success: true,
            message: "Cart products report fetched successfully",
            data: {
                filter: { status },
                summary,
                products
            }
        });

    } catch (error) {

        console.error("Cart Products Report Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch cart products report",
            error: error.message
        });

    }
};








// =========================================================
// CONTROLLER 1: SINGLE PRODUCT - SOLD DETAILS
// =========================================================
// GET /api/admin/reports/sold-products/:productId
//
// Optional query params:
//   from              = YYYY-MM-DD
//   to                = YYYY-MM-DD (ye date bhi include hogi)
//   include_cancelled = true  (default: CANCELLED aur RETURN orders count nahi hote)
// =========================================================

export const getSingleProductSoldReport = async (req, res) => {
    try {

        const productId = parseProductId(req.params.productId);

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: "Valid productId is required"
            });
        }

        const { from, to, include_cancelled } = req.query;


        // =====================================
        // 1. PRODUCT + VARIANTS
        // =====================================

        const [productRows] = await db.execute(`
            SELECT
                id,
                product_name,
                category_id,
                sub_category_id,
                created_at
            FROM product
            WHERE id = ?
        `, [productId]);

        if (productRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const productInfo = productRows[0];

        const [variantRows] = await db.execute(`
            SELECT
                id,
                SKU AS sku,
                description,
                attributes,
                stock
            FROM product_variant
            WHERE product_id = ?
        `, [productId]);

        // sab variants pehle se 0 ke saath, taaki jo variant bika nahi wo bhi dikhe
        const variantMap = new Map();
        for (const v of variantRows) {
            variantMap.set(v.id, {
                productVariantId: v.id,
                sku: v.sku,
                description: v.description,
                attributes: v.attributes,
                currentStock: num(v.stock),
                unitsSold: 0,
                salesAmount: 0,
                totalOrders: 0,
                orderIds: new Set()
            });
        }


        // =====================================
        // 2. SOLD ORDER ITEMS (+ user + order)
        // =====================================

        const conditions = ["pv.product_id = ?"];
        const params = [productId];

        if (include_cancelled !== "true") {
            conditions.push("o.order_status NOT IN ('CANCELLED', 'RETURN')");
        }

        if (from) {
            conditions.push("o.created_at >= ?");
            params.push(from);
        }

        if (to) {
            conditions.push("o.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
            params.push(to);
        }

        const [rows] = await db.execute(`
            SELECT

                oi.id AS order_item_id,
                oi.order_id,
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
                oi.created_at AS sold_at,

                pv.SKU AS sku,
                pv.attributes,

                o.user_id,
                o.created_at AS order_created_at,
                o.order_type,
                o.payment_method,
                o.payment_status,
                o.order_status,
                o.subtotal AS order_subtotal,
                o.coupon_discount AS order_coupon_discount,
                o.reward_discount AS order_reward_discount,
                o.total_amount AS order_total_amount,
                o.coupons_id,
                o.rewards_id,

                u.name AS user_name,
                u.email AS user_email,
                u.phone AS user_phone,
                u.country_code AS user_country_code

            FROM order_item oi

            INNER JOIN orders o
                ON o.id = oi.order_id

            INNER JOIN users u
                ON u.id = o.user_id

            INNER JOIN product_variant pv
                ON pv.id = oi.product_variant_id

            WHERE ${conditions.join(" AND ")}

            ORDER BY oi.created_at DESC
        `, params);


        const baseProduct = {
            productId: productInfo.id,
            productName: productInfo.product_name,
            categoryId: productInfo.category_id,
            subCategoryId: productInfo.sub_category_id,
            createdAt: productInfo.created_at
        };

        if (rows.length === 0) {
            return res.status(200).json({
                success: true,
                message: "Product has no sales yet",
                data: {
                    product: baseProduct,
                    summary: {
                        totalUnitsSold: 0,
                        totalSalesAmount: 0,
                        totalOrders: 0,
                        totalCustomers: 0
                    },
                    variants: [...variantMap.values()].map(({ orderIds, ...v }) => v),
                    customers: [],
                    sales: []
                }
            });
        }


        // =====================================
        // 3. ORDER STATUS HISTORY + PAYMENTS
        // =====================================

        const orderIds = [...new Set(rows.map((r) => r.order_id))];

        const [statusRows] = await db.execute(`
            SELECT
                order_id,
                order_status,
                create_at AS changed_at
            FROM order_status
            WHERE order_id IN (${placeholders(orderIds)})
            ORDER BY create_at ASC
        `, orderIds);

        const [paymentRows] = await db.execute(`
            SELECT
                id,
                order_id,
                merchant_order_id,
                amount,
                transaction_id,
                payment_status,
                payment_source,
                created_at
            FROM payments
            WHERE order_id IN (${placeholders(orderIds)})
            ORDER BY created_at ASC
        `, orderIds);

        const statusHistoryByOrder = {};
        for (const s of statusRows) {
            if (!statusHistoryByOrder[s.order_id]) statusHistoryByOrder[s.order_id] = [];
            statusHistoryByOrder[s.order_id].push({
                status: s.order_status,
                changedAt: s.changed_at
            });
        }

        // payments.amount paise me stored hai, isliye 100 se divide
        const paymentsByOrder = {};
        for (const pay of paymentRows) {
            const key = Number(pay.order_id);
            if (!paymentsByOrder[key]) paymentsByOrder[key] = [];
            paymentsByOrder[key].push({
                paymentId: Number(pay.id),
                merchantOrderId: pay.merchant_order_id,
                transactionId: pay.transaction_id,
                amount: num(pay.amount) / 100,
                paymentStatus: pay.payment_status,
                paymentSource: pay.payment_source,
                createdAt: pay.created_at
            });
        }


        // =====================================
        // 4. GROUPING
        // =====================================

        let totalUnitsSold = 0;
        let totalSalesAmount = 0;

        const customerMap = new Map();
        const sales = [];

        for (const r of rows) {

            const quantity = num(r.quantity);
            const lineAmount = num(r.selling_price) * quantity;

            totalUnitsSold += quantity;
            totalSalesAmount += lineAmount;


            // ---------- variant wise ----------

            if (!variantMap.has(r.product_variant_id)) {
                variantMap.set(r.product_variant_id, {
                    productVariantId: r.product_variant_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes,
                    currentStock: 0,
                    unitsSold: 0,
                    salesAmount: 0,
                    totalOrders: 0,
                    orderIds: new Set()
                });
            }

            const variant = variantMap.get(r.product_variant_id);
            variant.unitsSold += quantity;
            variant.salesAmount += lineAmount;
            variant.orderIds.add(r.order_id);


            // ---------- customer wise ----------

            if (!customerMap.has(r.user_id)) {
                customerMap.set(r.user_id, {
                    userId: r.user_id,
                    name: r.user_name,
                    email: r.user_email,
                    phone: r.user_phone,
                    countryCode: r.user_country_code,
                    unitsBought: 0,
                    totalSpent: 0,
                    orderIds: new Set(),
                    firstPurchasedAt: r.sold_at,
                    lastPurchasedAt: r.sold_at
                });
            }

            const customer = customerMap.get(r.user_id);
            customer.unitsBought += quantity;
            customer.totalSpent += lineAmount;
            customer.orderIds.add(r.order_id);

            if (new Date(r.sold_at) < new Date(customer.firstPurchasedAt)) {
                customer.firstPurchasedAt = r.sold_at;
            }
            if (new Date(r.sold_at) > new Date(customer.lastPurchasedAt)) {
                customer.lastPurchasedAt = r.sold_at;
            }


            // ---------- har sale ki full detail ----------

            sales.push({

                orderItemId: r.order_item_id,
                orderId: r.order_id,
                soldAt: r.sold_at,

                variant: {
                    productVariantId: r.product_variant_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes
                },

                quantity,
                countryName: r.country_name,
                sellingPrice: num(r.selling_price),
                mrpPrice: num(r.mrp_price),
                discount: num(r.discount),
                lineAmount: round2(lineAmount),
                itemTotalAmount: num(r.item_total_amount),
                itemCouponDiscount: num(r.item_coupon_discount),
                itemRewardDiscount: num(r.item_reward_discount),

                user: {
                    userId: r.user_id,
                    name: r.user_name,
                    email: r.user_email,
                    phone: r.user_phone,
                    countryCode: r.user_country_code
                },

                order: {
                    orderId: r.order_id,
                    createdAt: r.order_created_at,
                    orderType: r.order_type,
                    paymentMethod: r.payment_method,
                    paymentStatus: r.payment_status,
                    orderStatus: r.order_status,
                    subtotal: num(r.order_subtotal),
                    couponId: r.coupons_id,
                    couponDiscount: num(r.order_coupon_discount),
                    rewardId: r.rewards_id,
                    rewardDiscount: num(r.order_reward_discount),
                    totalAmount: num(r.order_total_amount),
                    statusHistory: statusHistoryByOrder[r.order_id] || [],
                    payments: paymentsByOrder[r.order_id] || []
                }
            });
        }


        // =====================================
        // 5. FINAL RESPONSE
        // =====================================

        const variants = [...variantMap.values()].map((v) => ({
            productVariantId: v.productVariantId,
            sku: v.sku,
            description: v.description,
            attributes: v.attributes,
            currentStock: v.currentStock,
            unitsSold: v.unitsSold,
            salesAmount: round2(v.salesAmount),
            totalOrders: v.orderIds.size
        }));

        const customers = [...customerMap.values()]
            .map((c) => ({
                userId: c.userId,
                name: c.name,
                email: c.email,
                phone: c.phone,
                countryCode: c.countryCode,
                unitsBought: c.unitsBought,
                totalSpent: round2(c.totalSpent),
                totalOrders: c.orderIds.size,
                orderIds: [...c.orderIds],
                firstPurchasedAt: c.firstPurchasedAt,
                lastPurchasedAt: c.lastPurchasedAt
            }))
            .sort((a, b) => b.unitsBought - a.unitsBought);

        return res.status(200).json({
            success: true,
            message: "Product sold report fetched successfully",
            data: {
                product: baseProduct,
                summary: {
                    totalUnitsSold,
                    totalSalesAmount: round2(totalSalesAmount),
                    totalOrders: orderIds.length,
                    totalCustomers: customers.length
                },
                variants,
                customers,
                sales
            }
        });

    } catch (error) {

        console.error("Single Product Sold Report Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch product sold report",
            error: error.message
        });

    }
};


// =========================================================
// CONTROLLER 2: SINGLE PRODUCT - ADD TO CART DETAILS
// =========================================================
// GET /api/admin/reports/cart-products/:productId
//
// Optional query params:
//   status = ACTIVE (default) | ABANDONED | CONVERTED | ALL
//   from   = YYYY-MM-DD  (cart item add date se)
//   to     = YYYY-MM-DD  (cart item add date tak)
// =========================================================

export const getSingleProductCartReport = async (req, res) => {
    try {

        const productId = parseProductId(req.params.productId);

        if (!productId) {
            return res.status(400).json({
                success: false,
                message: "Valid productId is required"
            });
        }

        const { from, to } = req.query;

        const allowedStatus = ["ACTIVE", "ABANDONED", "CONVERTED", "ALL"];
        const status = (req.query.status || "ACTIVE").toUpperCase();

        if (!allowedStatus.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Allowed values: ${allowedStatus.join(", ")}`
            });
        }


        // =====================================
        // 1. PRODUCT + VARIANTS
        // =====================================

        const [productRows] = await db.execute(`
            SELECT
                id,
                product_name,
                category_id,
                sub_category_id,
                created_at
            FROM product
            WHERE id = ?
        `, [productId]);

        if (productRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        const productInfo = productRows[0];

        const [variantRows] = await db.execute(`
            SELECT
                id,
                SKU AS sku,
                description,
                attributes,
                stock
            FROM product_variant
            WHERE product_id = ?
        `, [productId]);

        const variantMap = new Map();
        for (const v of variantRows) {
            variantMap.set(v.id, {
                productVariantId: v.id,
                sku: v.sku,
                description: v.description,
                attributes: v.attributes,
                currentStock: num(v.stock),
                quantityInCart: 0,
                cartValue: 0,
                peopleKeys: new Set()
            });
        }


        // =====================================
        // 2. CART ITEMS (+ variant + user/guest)
        // =====================================

        const conditions = ["pv.product_id = ?"];
        const params = [productId];

        if (status !== "ALL") {
            conditions.push("c.status = ?");
            params.push(status);
        }

        if (from) {
            conditions.push("ci.created_at >= ?");
            params.push(from);
        }

        if (to) {
            conditions.push("ci.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
            params.push(to);
        }

        const [rows] = await db.execute(`
            SELECT

                ci.id AS cart_item_id,
                ci.cart_id,
                ci.product_variant_price_id,
                ci.quantity,
                ci.created_at AS added_at,
                ci.updated_at AS item_updated_at,

                c.user_id,
                c.guest_id,
                c.status AS cart_status,

                vp.country_name,
                vp.selling_price,
                vp.mrp_price,
                vp.discount,
                vp.product_variant_id,

                pv.SKU AS sku,
                pv.description AS variant_description,
                pv.attributes,

                u.name AS user_name,
                u.email AS user_email,
                u.phone AS user_phone,
                u.country_code AS user_country_code

            FROM cart_items ci

            INNER JOIN cart c
                ON c.id = ci.cart_id

            INNER JOIN variant_price vp
                ON vp.id = ci.product_variant_price_id

            INNER JOIN product_variant pv
                ON pv.id = vp.product_variant_id

            LEFT JOIN users u
                ON u.id = c.user_id

            WHERE ${conditions.join(" AND ")}

            ORDER BY ci.created_at DESC
        `, params);


        const baseProduct = {
            productId: productInfo.id,
            productName: productInfo.product_name,
            categoryId: productInfo.category_id,
            subCategoryId: productInfo.sub_category_id,
            createdAt: productInfo.created_at
        };

        if (rows.length === 0) {
            return res.status(200).json({
                success: true,
                message: "Product is not in any cart",
                data: {
                    filter: { status },
                    product: baseProduct,
                    summary: {
                        totalQuantityInCart: 0,
                        totalCartValue: 0,
                        totalCartItems: 0,
                        totalCarts: 0,
                        totalPeople: 0,
                        totalUsers: 0,
                        totalGuests: 0
                    },
                    variants: [...variantMap.values()].map(({ peopleKeys, ...v }) => v),
                    people: []
                }
            });
        }


        // =====================================
        // 3. GROUPING
        // =====================================

        let totalQuantityInCart = 0;
        let totalCartValue = 0;

        const cartIds = new Set();
        const peopleMap = new Map();

        for (const r of rows) {

            const quantity = num(r.quantity);
            const itemValue = num(r.selling_price) * quantity;

            const isGuest = !r.user_id;
            const personKey = isGuest ? `GUEST_${r.guest_id}` : `USER_${r.user_id}`;

            totalQuantityInCart += quantity;
            totalCartValue += itemValue;
            cartIds.add(r.cart_id);


            // ---------- variant wise ----------

            if (!variantMap.has(r.product_variant_id)) {
                variantMap.set(r.product_variant_id, {
                    productVariantId: r.product_variant_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes,
                    currentStock: 0,
                    quantityInCart: 0,
                    cartValue: 0,
                    peopleKeys: new Set()
                });
            }

            const variant = variantMap.get(r.product_variant_id);
            variant.quantityInCart += quantity;
            variant.cartValue += itemValue;
            variant.peopleKeys.add(personKey);


            // ---------- user / guest wise ----------

            if (!peopleMap.has(personKey)) {
                peopleMap.set(personKey, {
                    type: isGuest ? "GUEST" : "USER",
                    userId: r.user_id || null,
                    guestId: r.guest_id || null,
                    name: isGuest ? null : r.user_name,
                    email: isGuest ? null : r.user_email,
                    phone: isGuest ? null : r.user_phone,
                    countryCode: isGuest ? null : r.user_country_code,
                    totalQuantity: 0,
                    totalValue: 0,
                    firstAddedAt: r.added_at,
                    lastAddedAt: r.added_at,
                    cartItems: []
                });
            }

            const person = peopleMap.get(personKey);
            person.totalQuantity += quantity;
            person.totalValue += itemValue;

            if (new Date(r.added_at) < new Date(person.firstAddedAt)) {
                person.firstAddedAt = r.added_at;
            }
            if (new Date(r.added_at) > new Date(person.lastAddedAt)) {
                person.lastAddedAt = r.added_at;
            }

            person.cartItems.push({
                cartItemId: r.cart_item_id,
                cartId: r.cart_id,
                cartStatus: r.cart_status,
                variant: {
                    productVariantId: r.product_variant_id,
                    productVariantPriceId: r.product_variant_price_id,
                    sku: r.sku,
                    description: r.variant_description,
                    attributes: r.attributes
                },
                countryName: r.country_name,
                sellingPrice: num(r.selling_price),
                mrpPrice: num(r.mrp_price),
                discount: num(r.discount),
                quantity,
                itemValue: round2(itemValue),
                addedAt: r.added_at,
                updatedAt: r.item_updated_at
            });
        }


        // =====================================
        // 4. FINAL RESPONSE
        // =====================================

        const people = [...peopleMap.values()]
            .map((p) => ({
                ...p,
                totalValue: round2(p.totalValue)
            }))
            .sort((a, b) => b.totalQuantity - a.totalQuantity);

        const variants = [...variantMap.values()].map((v) => ({
            productVariantId: v.productVariantId,
            sku: v.sku,
            description: v.description,
            attributes: v.attributes,
            currentStock: v.currentStock,
            quantityInCart: v.quantityInCart,
            cartValue: round2(v.cartValue),
            totalPeople: v.peopleKeys.size
        }));

        return res.status(200).json({
            success: true,
            message: "Product cart report fetched successfully",
            data: {
                filter: { status },
                product: baseProduct,
                summary: {
                    totalQuantityInCart,
                    totalCartValue: round2(totalCartValue),
                    totalCartItems: rows.length,
                    totalCarts: cartIds.size,
                    totalPeople: people.length,
                    totalUsers: people.filter((p) => p.type === "USER").length,
                    totalGuests: people.filter((p) => p.type === "GUEST").length
                },
                variants,
                people
            }
        });

    } catch (error) {

        console.error("Single Product Cart Report Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch product cart report",
            error: error.message
        });

    }
};