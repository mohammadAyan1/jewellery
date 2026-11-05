import db from "../config/db.js";

export const getAdminDashboard = async (req, res) => {
    try {

        // =====================================
        // 1. TODAY'S ORDERS
        // =====================================

        const [orderStats] = await db.execute(`
            SELECT
                COUNT(*) AS totalOrders,

                COALESCE(SUM(total_amount), 0) AS totalOrderAmount,

                COALESCE(SUM(
                    CASE
                        WHEN payment_status = 'PAID'
                        THEN total_amount
                        ELSE 0
                    END
                ), 0) AS paidOrderAmount,

                COUNT(
                    CASE
                        WHEN payment_status = 'PAID'
                        THEN 1
                    END
                ) AS paidOrders,

                COUNT(
                    CASE
                        WHEN payment_status = 'PENDING'
                        THEN 1
                    END
                ) AS pendingOrders

            FROM orders

            WHERE created_at >= CURDATE()
            AND created_at < CURDATE() + INTERVAL 1 DAY
        `);


        // =====================================
        // 2. TODAY'S SUCCESSFUL PAYMENTS
        // =====================================

        const [paymentStats] = await db.execute(`
            SELECT

                COUNT(*) AS totalPayments,

                COALESCE(SUM(amount), 0) AS totalPaymentAmount,

                COUNT(
                    CASE
                        WHEN payment_source = 'WEBSITE'
                        THEN 1
                    END
                ) AS websitePayments,

                COUNT(
                    CASE
                        WHEN payment_source = 'MOBILE_APP'
                        THEN 1
                    END
                ) AS mobilePayments

            FROM payments

            WHERE payment_status = 'SUCCESS'

            AND created_at >= CURDATE()
            AND created_at < CURDATE() + INTERVAL 1 DAY
        `);


        // =====================================
        // 3. TODAY'S NEW USERS
        // =====================================

        const [userStats] = await db.execute(`
            SELECT

                COUNT(*) AS totalNewUsers,

                COUNT(
                    CASE
                        WHEN role = 'USER'
                        THEN 1
                    END
                ) AS newCustomers,

                COUNT(
                    CASE
                        WHEN role = 'VENDOR'
                        THEN 1
                    END
                ) AS newVendors

            FROM users

            WHERE created_at >= CURDATE()
            AND created_at < CURDATE() + INTERVAL 1 DAY
        `);


        // =====================================
        // 4. TODAY'S CART ACTIVITY
        // =====================================

        const [cartStats] = await db.execute(`
            SELECT

                COUNT(DISTINCT ci.id) AS totalCartItemsAdded,

                COUNT(DISTINCT ci.cart_id) AS totalActiveCarts,

                COUNT(DISTINCT
                    CASE
                        WHEN c.user_id IS NOT NULL
                        THEN CONCAT('USER_', c.user_id)

                        WHEN c.guest_id IS NOT NULL
                        THEN CONCAT('GUEST_', c.guest_id)
                    END
                ) AS totalPeopleAddedToCart,

                COALESCE(SUM(ci.quantity), 0) AS totalQuantityAdded

            FROM cart_items ci

            INNER JOIN cart c
                ON c.id = ci.cart_id

            WHERE ci.created_at >= CURDATE()
            AND ci.created_at < CURDATE() + INTERVAL 1 DAY
        `);


        // =====================================
        // 5. TODAY'S REWARD USAGE
        // =====================================

        const [rewardStats] = await db.execute(`
            SELECT

                COUNT(*) AS totalRewardUsage,

                COUNT(DISTINCT user_id) AS totalUsersUsedReward,

                COUNT(DISTINCT rewards_id) AS totalDifferentRewardsUsed,

                COALESCE(SUM(reward_discount), 0) AS totalRewardDiscount

            FROM orders

            WHERE rewards_id IS NOT NULL

            AND created_at >= CURDATE()
            AND created_at < CURDATE() + INTERVAL 1 DAY
        `);


        // =====================================
        // 6. TODAY'S COUPON USAGE (BONUS)
        // =====================================

        const [couponStats] = await db.execute(`
            SELECT

                COUNT(*) AS totalCouponUsage,

                COUNT(DISTINCT user_id) AS totalUsersUsedCoupon,

                COUNT(DISTINCT coupons_id) AS totalDifferentCouponsUsed,

                COALESCE(SUM(coupon_discount), 0) AS totalCouponDiscount

            FROM orders

            WHERE coupons_id IS NOT NULL

            AND created_at >= CURDATE()
            AND created_at < CURDATE() + INTERVAL 1 DAY
        `);


        // =====================================
        // 7. FINAL RESPONSE
        // =====================================

        const order = orderStats[0];
        const payment = paymentStats[0];
        const user = userStats[0];
        const cart = cartStats[0];
        const reward = rewardStats[0];
        const coupon = couponStats[0];


        return res.status(200).json({

            success: true,

            message: "Admin dashboard data fetched successfully",

            data: {

                today: new Date().toISOString().split("T")[0],

                orders: {
                    totalOrders: Number(order.totalOrders),
                    totalOrderAmount: Number(order.totalOrderAmount),
                    paidOrders: Number(order.paidOrders),
                    paidOrderAmount: Number(order.paidOrderAmount),
                    pendingOrders: Number(order.pendingOrders)
                },

                payments: {
                    totalPayments: Number(payment.totalPayments),
                    totalPaymentAmount: Number(payment.totalPaymentAmount),
                    websitePayments: Number(payment.websitePayments),
                    mobilePayments: Number(payment.mobilePayments)
                },

                users: {
                    totalNewUsers: Number(user.totalNewUsers),
                    newCustomers: Number(user.newCustomers),
                    newVendors: Number(user.newVendors)
                },

                cart: {
                    totalPeopleAddedToCart: Number(cart.totalPeopleAddedToCart),
                    totalCartItemsAdded: Number(cart.totalCartItemsAdded),
                    totalActiveCarts: Number(cart.totalActiveCarts),
                    totalQuantityAdded: Number(cart.totalQuantityAdded)
                },

                rewards: {
                    totalRewardUsage: Number(reward.totalRewardUsage),
                    totalUsersUsedReward: Number(reward.totalUsersUsedReward),
                    totalDifferentRewardsUsed: Number(reward.totalDifferentRewardsUsed),
                    totalRewardDiscount: Number(reward.totalRewardDiscount)
                },

                coupons: {
                    totalCouponUsage: Number(coupon.totalCouponUsage),
                    totalUsersUsedCoupon: Number(coupon.totalUsersUsedCoupon),
                    totalDifferentCouponsUsed: Number(coupon.totalDifferentCouponsUsed),
                    totalCouponDiscount: Number(coupon.totalCouponDiscount)
                }

            }

        });

    } catch (error) {

        console.error("Admin Dashboard Error:", error);

        return res.status(500).json({

            success: false,

            message: "Failed to fetch dashboard data",

            error: error.message

        });

    }
};