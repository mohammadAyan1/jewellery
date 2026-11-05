import db from "../config/db.js";

const getAdminUsage = async (req, res, type) => {
    try {
        // Pagination
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(
            Math.max(Number(req.query.limit) || 10, 1),
            100
        );

        const offset = (page - 1) * limit;

        // Filters
        const { userId, orderId, code, fromDate, toDate } = req.query;

        const isCoupon = type === "COUPON";

        // Dynamic table configuration
        const config = isCoupon
            ? {
                orderColumn: "coupons_id",
                promoTable: "coupons",
                promoAlias: "cp",
                codeColumn: "coupon_code",
                usageCode: "coupon_discount",
                itemDiscount: "coupon_discount",
                mappingTables: {
                    PRODUCT: "coupon_products",
                    VARIANT: "coupon_variants",
                    CATEGORY: "coupon_categories",
                    SUBCATEGORY: "coupon_subcategories"
                }
            }
            : {
                orderColumn: "rewards_id",
                promoTable: "rewards",
                promoAlias: "rw",
                codeColumn: "rewards_code",
                usageCode: "reward_discount",
                itemDiscount: "reward_discount",
                mappingTables: {
                    PRODUCT: "reward_products",
                    VARIANT: "reward_variants",
                    CATEGORY: "reward_categories",
                    SUBCATEGORY: "reward_subcategories"
                }
            };

        // Dynamic WHERE
        let whereCondition = `
            WHERE o.${config.orderColumn} IS NOT NULL
        `;

        const params = [];

        if (userId) {
            whereCondition += " AND o.user_id = ?";
            params.push(Number(userId));
        }

        if (orderId) {
            whereCondition += " AND o.id = ?";
            params.push(Number(orderId));
        }

        if (code) {
            whereCondition += ` AND ${config.promoAlias}.${config.codeColumn} LIKE ?`;
            params.push(`%${code}%`);
        }

        if (fromDate) {
            whereCondition += " AND o.created_at >= ?";
            params.push(fromDate);
        }

        if (toDate) {
            whereCondition += " AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY)";
            params.push(toDate);
        }

        // Total records
        const [countResult] = await db.execute(
            `
            SELECT COUNT(*) AS total
            FROM orders o
            INNER JOIN ${config.promoTable} ${config.promoAlias}
                ON ${config.promoAlias}.id = o.${config.orderColumn}
            ${whereCondition}
            `,
            params
        );

        const totalRecords = Number(countResult[0].total);

        // Fetch orders and user details
        const [usageRecords] = await db.execute(
            `
            SELECT
                o.id AS orderId,
                o.user_id AS userId,
                o.created_at AS orderDate,

                o.subtotal,
                o.total_amount AS totalAmount,

                o.payment_method AS paymentMethod,
                o.payment_status AS paymentStatus,
                o.order_status AS orderStatus,

                o.coupon_discount AS couponDiscount,
                o.reward_discount AS rewardDiscount,

                u.name AS userName,
                u.email AS userEmail,
                u.phone AS userPhone,
                u.country_code AS countryCode,

                ${config.promoAlias}.id AS promotionId,
                ${config.promoAlias}.${config.codeColumn} AS promotionCode,
                ${config.promoAlias}.discount_type AS discountType,
                ${config.promoAlias}.discount_value AS discountValue,
                ${config.promoAlias}.apply_type AS applyType,
                ${config.promoAlias}.max_discount AS maxDiscount

                ${isCoupon
                ? `, ${config.promoAlias}.expiry_date AS expiryDate`
                : `, ${config.promoAlias}.is_used AS isUsed`
            }

            FROM orders o

            INNER JOIN ${config.promoTable} ${config.promoAlias}
                ON ${config.promoAlias}.id = o.${config.orderColumn}

            INNER JOIN users u
                ON u.id = o.user_id

            ${whereCondition}

            ORDER BY o.created_at DESC

            LIMIT ? OFFSET ?
            `,
            [...params, limit, offset]
        );

        if (usageRecords.length === 0) {
            return res.status(200).json({
                success: true,
                message: `${type} usage records fetched successfully`,
                data: [],
                pagination: {
                    currentPage: page,
                    limit,
                    totalRecords: 0,
                    totalPages: 0
                }
            });
        }

        // Get order IDs and promotion IDs
        const orderIds = [
            ...new Set(usageRecords.map(item => item.orderId))
        ];

        const promotionIds = [
            ...new Set(usageRecords.map(item => item.promotionId))
        ];

        const orderPlaceholders = orderIds.map(() => "?").join(",");
        const promotionPlaceholders = promotionIds.map(() => "?").join(",");

        // Fetch all order items
        const [orderItems] = await db.execute(
            `
            SELECT
                oi.id AS orderItemId,
                oi.order_id AS orderId,

                oi.product_name AS productName,
                oi.variant_description AS variantDescription,

                oi.product_variant_id AS variantId,
                oi.product_variant_price_id AS variantPriceId,

                oi.selling_price AS sellingPrice,
                oi.mrp_price AS mrpPrice,
                oi.quantity,

                oi.total_amount AS totalAmount,

                oi.coupon_discount AS couponDiscount,
                oi.reward_discount AS rewardDiscount,

                pv.product_id AS productId,

                p.product_name AS currentProductName,

                p.category_id AS categoryId,
                cat.category_name AS categoryName,

                p.sub_category_id AS subCategoryId,
                sc.sub_category_name AS subCategoryName,

                pv.SKU AS SKU,
                pv.description AS currentVariantDescription

            FROM order_item oi

            LEFT JOIN product_variant pv
                ON pv.id = oi.product_variant_id

            LEFT JOIN product p
                ON p.id = pv.product_id

            LEFT JOIN category cat
                ON cat.id = p.category_id

            LEFT JOIN sub_category sc
                ON sc.id = p.sub_category_id

            WHERE oi.order_id IN (${orderPlaceholders})
            `,
            orderIds
        );

        // Fetch promotion target mappings
        const [productTargets] = await db.execute(
            `
            SELECT
                cp.${isCoupon ? "coupon_id" : "reward_id"} AS promotionId,
                p.id AS targetId,
                p.product_name AS targetName

            FROM ${config.mappingTables.PRODUCT} cp

            INNER JOIN product p
                ON p.id = cp.product_id

            WHERE cp.${isCoupon ? "coupon_id" : "reward_id"}
                IN (${promotionPlaceholders})
            `,
            promotionIds
        );

        const [variantTargets] = await db.execute(
            `
            SELECT
                cv.${isCoupon ? "coupon_id" : "reward_id"} AS promotionId,
                pv.id AS targetId,
                pv.SKU AS targetName,
                pv.description

            FROM ${config.mappingTables.VARIANT} cv

            INNER JOIN product_variant pv
                ON pv.id = cv.variant_id

            WHERE cv.${isCoupon ? "coupon_id" : "reward_id"}
                IN (${promotionPlaceholders})
            `,
            promotionIds
        );

        const [categoryTargets] = await db.execute(
            `
            SELECT
                cc.${isCoupon ? "coupon_id" : "reward_id"} AS promotionId,
                c.id AS targetId,
                c.category_name AS targetName

            FROM ${config.mappingTables.CATEGORY} cc

            INNER JOIN category c
                ON c.id = cc.category_id

            WHERE cc.${isCoupon ? "coupon_id" : "reward_id"}
                IN (${promotionPlaceholders})
            `,
            promotionIds
        );

        const [subcategoryTargets] = await db.execute(
            `
            SELECT
                cs.${isCoupon ? "coupon_id" : "reward_id"} AS promotionId,
                sc.id AS targetId,
                sc.sub_category_name AS targetName

            FROM ${config.mappingTables.SUBCATEGORY} cs

            INNER JOIN sub_category sc
                ON sc.id = cs.subcategory_id

            WHERE cs.${isCoupon ? "coupon_id" : "reward_id"}
                IN (${promotionPlaceholders})
            `,
            promotionIds
        );

        // Group targets by promotion ID
        const groupTargets = (targets) => {
            return targets.reduce((acc, item) => {
                if (!acc[item.promotionId]) {
                    acc[item.promotionId] = [];
                }

                acc[item.promotionId].push({
                    id: item.targetId,
                    name: item.targetName,
                    description: item.description || null
                });

                return acc;
            }, {});
        };

        const targetMap = {
            PRODUCT: groupTargets(productTargets),
            VARIANT: groupTargets(variantTargets),
            CATEGORY: groupTargets(categoryTargets),
            SUBCATEGORY: groupTargets(subcategoryTargets)
        };

        // Check whether an order item matches promotion scope
        const isApplicable = (item, record) => {
            const targets = targetMap[record.applyType]?.[record.promotionId] || [];

            const targetIds = targets.map(target => Number(target.id));

            switch (record.applyType) {
                case "ALL":
                    return true;

                case "PRODUCT":
                    return targetIds.includes(Number(item.productId));

                case "VARIANT":
                    return targetIds.includes(Number(item.variantId));

                case "CATEGORY":
                    return targetIds.includes(Number(item.categoryId));

                case "SUBCATEGORY":
                    return targetIds.includes(Number(item.subCategoryId));

                default:
                    return false;
            }
        };

        // Build final response
        const finalData = usageRecords.map(record => {
            const items = orderItems
                .filter(item => item.orderId === record.orderId)
                .map(item => ({
                    ...item,
                    isPromotionApplicable: isApplicable(item, record)
                }));

            const appliedItems = items.filter(
                item => item.isPromotionApplicable
            );

            const targets =
                record.applyType === "ALL"
                    ? []
                    : targetMap[record.applyType]?.[record.promotionId] || [];

            return {
                order: {
                    id: record.orderId,
                    date: record.orderDate,
                    subtotal: record.subtotal,
                    totalAmount: record.totalAmount,
                    paymentMethod: record.paymentMethod,
                    paymentStatus: record.paymentStatus,
                    orderStatus: record.orderStatus
                },

                user: {
                    id: record.userId,
                    name: record.userName,
                    email: record.userEmail,
                    phone: record.userPhone,
                    countryCode: record.countryCode
                },

                promotion: {
                    id: record.promotionId,
                    code: record.promotionCode,
                    discountType: record.discountType,
                    discountValue: record.discountValue,
                    applyType: record.applyType,
                    maxDiscount: record.maxDiscount,

                    ...(isCoupon
                        ? { expiryDate: record.expiryDate }
                        : { isUsed: Boolean(record.isUsed) }),

                    targets
                },

                discount: {
                    couponDiscount: record.couponDiscount,
                    rewardDiscount: record.rewardDiscount,
                    appliedDiscount: isCoupon
                        ? record.couponDiscount
                        : record.rewardDiscount
                },

                totalOrderItems: items.length,

                appliedItems,

                allOrderItems: items
            };
        });

        return res.status(200).json({
            success: true,
            message: `${type} usage records fetched successfully`,
            data: finalData,

            pagination: {
                currentPage: page,
                limit,
                totalRecords,
                totalPages: Math.ceil(totalRecords / limit)
            }
        });

    } catch (error) {
        console.error(`${type} usage error:`, error);

        return res.status(500).json({
            success: false,
            message: `Failed to fetch ${type.toLowerCase()} usage records`,
            error: error.message
        });
    }
};


// Admin Coupon Usage
export const getAdminCouponUsage = async (req, res) => {
    return getAdminUsage(req, res, "COUPON");
};


// Admin Reward Usage
export const getAdminRewardUsage = async (req, res) => {
    return getAdminUsage(req, res, "REWARD");
};