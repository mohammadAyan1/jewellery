import db from "../config/db.js";
import phonePeClient from "../config/phonepe.js";
import {
    StandardCheckoutPayRequest,
    CreateSdkOrderRequest
} from "@phonepe-pg/pg-sdk-node";

import { randomUUID } from "crypto";


// WEBSITE PAYMENT
export const createWebsitePayment = async (req, res) => {

    try {

        const { orderId } = req.body;

        const [orders] = await db.query(
            `SELECT
                id,
                total_amount,
                payment_status,
                payment_method,
                order_status
             FROM orders
             WHERE id = ? AND user_id = ?`,
            [orderId, req.user.id]
        );

        if (!orders.length) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const order = orders[0];

        if (order.payment_method !== "ONLINE") {
            return res.status(400).json({
                success: false,
                message: "Online payment is not allowed for this order."
            });
        }

        if (order.payment_status === "PAID") {
            return res.status(400).json({
                success: false,
                message: "Order already paid."
            });
        }

        if (order.order_status === "CANCELLED") {
            return res.status(400).json({
                success: false,
                message: "This order has been cancelled."
            });
        }

        const amount = Math.round(
            Number(order.total_amount) * 100
        );

        const merchantOrderId = randomUUID();

        await db.query(
            `INSERT INTO payments
            (order_id, merchant_order_id, amount, payment_source)
            VALUES (?, ?, ?, 'WEBSITE')`,
            [orderId, merchantOrderId, amount]
        );

        const redirectUrl =
            `${process.env.BACKEND_URL}/api/payment/redirect/${merchantOrderId}`;

        const request = StandardCheckoutPayRequest.builder()
            .merchantOrderId(merchantOrderId)
            .amount(amount)
            .redirectUrl(redirectUrl)
            .build();

        const response = await phonePeClient.pay(request);

        return res.json({
            success: true,
            data: {
                merchantOrderId,
                checkoutUrl: response.redirectUrl
            }
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Payment initiation failed"
        });
    }
};

// APP PAYMENT
// export const createMobilePayment = async (req, res) => {
//     try {

//         const { orderId } = req.body;

//         const [orders] = await db.query(
//             `SELECT
//                 id,
//                 total_amount,
//                 payment_status,
//                 payment_method,
//                 order_status
//              FROM orders
//              WHERE id = ? AND user_id = ?`,
//             [orderId, req.user.id]
//         );

//         if (!orders.length) {
//             return res.status(404).json({
//                 success: false,
//                 message: "Order not found"
//             });
//         }

//         const order = orders[0];

//         if (order.payment_method !== "ONLINE") {
//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid payment method"
//             });
//         }

//         if (
//             order.payment_status === "PAID" ||
//             order.order_status === "CANCELLED"
//         ) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Payment is not allowed for this order"
//             });
//         }

//         const amount = Math.round(
//             Number(order.total_amount) * 100
//         );

//         const merchantOrderId = randomUUID();

//         await db.query(
//             `INSERT INTO payments
//             (
//                 order_id,
//                 merchant_order_id,
//                 amount,
//                 payment_source,
//                 payment_status
//             )
//             VALUES (?, ?, ?, 'MOBILE_APP', 'PENDING')`,
//             [orderId, merchantOrderId, amount]
//         );

//         const redirectUrl =
//             `${process.env.BACKEND_URL}/api/payment/mobile-redirect/${merchantOrderId}`;

//         const request =
//             CreateSdkOrderRequest.StandardCheckoutBuilder()
//                 .merchantOrderId(merchantOrderId)
//                 .amount(amount)
//                 .redirectUrl(redirectUrl)
//                 .build();

//         const response =
//             await phonePeClient.createSdkOrder(request);

//         return res.status(200).json({
//             success: true,
//             message: "Mobile payment initiated",
//             data: {
//                 merchantOrderId,
//                 token: response.token
//             }
//         });

//     } catch (error) {

//         console.error("Mobile Payment Error:", error);

//         return res.status(500).json({
//             success: false,
//             message: "Unable to initiate mobile payment"
//         });
//     }
// };


// APP PAYMENT (checkout URL ke saath, WebView / in-app browser ke liye)
export const createMobilePayment = async (req, res) => {
    try {

        const { orderId } = req.body;

        const [orders] = await db.query(
            `SELECT
                id,
                total_amount,
                payment_status,
                payment_method,
                order_status
             FROM orders
             WHERE id = ? AND user_id = ?`,
            [orderId, req.user.id]
        );

        if (!orders.length) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        const order = orders[0];

        if (order.payment_method !== "ONLINE") {
            return res.status(400).json({
                success: false,
                message: "Invalid payment method"
            });
        }

        if (
            order.payment_status === "PAID" ||
            order.order_status === "CANCELLED"
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment is not allowed for this order"
            });
        }

        const amount = Math.round(
            Number(order.total_amount) * 100
        );

        const merchantOrderId = randomUUID();

        await db.query(
            `INSERT INTO payments
            (
                order_id,
                merchant_order_id,
                amount,
                payment_source,
                payment_status
            )
            VALUES (?, ?, ?, 'MOBILE_APP', 'PENDING')`,
            [orderId, merchantOrderId, amount]
        );

        const redirectUrl =
            `${process.env.BACKEND_URL}/api/payment/mobile-redirect/${merchantOrderId}`;

        // pay() use kar rahe hain taaki checkoutUrl mile
        const request = StandardCheckoutPayRequest.builder()
            .merchantOrderId(merchantOrderId)
            .amount(amount)
            .redirectUrl(redirectUrl)
            .build();

        const response = await phonePeClient.pay(request);

        return res.status(200).json({
            success: true,
            message: "Mobile payment initiated",
            data: {
                merchantOrderId,
                checkoutUrl: response.redirectUrl
            }
        });

    } catch (error) {

        console.error("Mobile Payment Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to initiate mobile payment"
        });
    }
};


// VERIFY PAYMENT
export const verifyPayment = async (req, res) => {
    let connection;

    try {
        const { merchantOrderId } = req.params;

        const userId = req.user.id;

        // 1. Fetch payment and order details

        const [payments] = await db.query(
            `SELECT
                p.id AS payment_id,
                p.order_id,
                p.merchant_order_id,
                p.amount,
                p.payment_status,
                p.payment_source,
                o.user_id,
                o.rewards_id,
                o.order_type,
                o.total_amount,
                o.payment_status AS order_payment_status,
                o.order_status
             FROM payments p
             INNER JOIN orders o ON o.id = p.order_id
             WHERE p.merchant_order_id = ?
             AND o.user_id = ?`,
            [merchantOrderId, userId]
        );

        if (!payments.length) {
            return res.status(404).json({
                success: false,
                message: "Payment record not found."
            });
        }

        const payment = payments[0];

        // 2. Already paid check

        if (payment.payment_status === "SUCCESS") {
            return res.status(200).json({
                success: true,
                message: "Payment already verified.",
                paymentStatus: "SUCCESS"
            });
        }

        // 3. Verify payment directly from PhonePe

        const phonePeResponse =
            await phonePeClient.getOrderStatus(merchantOrderId);

        const state = phonePeResponse.state;

        // 4. Verify amount

        if (
            Number(phonePeResponse.amount) !==
            Number(payment.amount)
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment amount mismatch."
            });
        }

        // 5. Update database

        connection = await db.getConnection();

        await connection.beginTransaction();

        let cartCleared = false;

        if (state === "COMPLETED") {

            await connection.execute(
                `UPDATE payments
                 SET payment_status = 'SUCCESS',
                     transaction_id = ?
                 WHERE id = ?
                 AND payment_status != 'SUCCESS'`,
                [
                    phonePeResponse.orderId,
                    payment.payment_id
                ]
            );

            await connection.execute(
                `UPDATE orders
                 SET payment_status = 'PAID',
                     order_status = 'CONFIRMED'
                 WHERE id = ?
                 AND payment_status != 'PAID'`,
                [payment.order_id]
            );


            await connection.execute(
                `UPDATE order_item
                SET order_item_status='CONFIRMED'
                WHERE order_id = ?`, [payment.order_id]
            )


            await connection.execute(
                `INSERT INTO order_status (
        order_id,
        order_status
    ) VALUES (?, ?)`,
                [payment.order_id, 'CONFIRMED']
            );

            // Payment SUCCESS hone ke baad hi reward used mark karo
            if (payment.rewards_id) {
                await connection.execute(
                    `UPDATE rewards SET is_used = 1 WHERE id = ?`,
                    [payment.rewards_id]
                );
            }

            // Cart sirf CART wale order me clear hoga. BUY_NOW me cart touch nahi hota.
            if (payment.order_type === "CART") {
                const [carts] = await connection.execute(
                    `SELECT id FROM cart
                     WHERE user_id = ? AND status = 'ACTIVE'
                     LIMIT 1
                     FOR UPDATE`,
                    [userId]
                );

                if (carts.length > 0) {
                    await connection.execute(
                        `DELETE FROM cart_items WHERE cart_id = ?`,
                        [carts[0].id]
                    );
                    await connection.execute(
                        `UPDATE cart SET status = 'CONVERTED' WHERE id = ?`,
                        [carts[0].id]
                    );
                    cartCleared = true;
                }
            }

        } else if (state === "FAILED") {

            await connection.execute(
                `UPDATE payments
                 SET payment_status = 'FAILED'
                 WHERE id = ?
                 AND payment_status = 'PENDING'`,
                [payment.payment_id]
            );

            await connection.execute(
                `UPDATE orders
                 SET payment_status = 'FAILED'
                 WHERE id = ?
                 AND payment_status != 'PAID'`,
                [payment.order_id]
            );

            // Cart ko touch nahi karenge, saare items cart me hi rahenge.
            // Order cancel nahi hota, customer retry kar sakta hai.

        }

        await connection.commit();

        const paymentStatus =
            state === "COMPLETED"
                ? "SUCCESS"
                : state === "FAILED"
                    ? "FAILED"
                    : "PENDING";

        const message =
            paymentStatus === "SUCCESS"
                ? "Payment successful. Order confirmed."
                : paymentStatus === "FAILED"
                    ? "Payment failed. Your order is unpaid, and your cart items are safe."
                    : "Payment is still pending.";

        return res.status(200).json({
            success: paymentStatus === "SUCCESS",
            message,
            data: {
                merchantOrderId,
                orderId: payment.order_id,
                orderType: payment.order_type,
                paymentStatus,
                orderStatus:
                    paymentStatus === "SUCCESS"
                        ? "CONFIRMED"
                        : payment.order_status,
                cartCleared
            }
        });

    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }

        console.error("Verify Payment Error:", error);

        return res.status(500).json({
            success: false,
            message: "Payment verification failed."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
};

