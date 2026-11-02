
import express from "express";

import {
    createWebsitePayment,
    createMobilePayment,
    verifyPayment
} from "../controllers/payment.controller.js";

import requiredAuth from "../middlewares/auth.js";
import { registerApi } from "../utils/apiRoute.js";

const paymentRoutes = express.Router();


// ===================== WEBSITE PAYMENT =====================

registerApi(
    paymentRoutes,
    "post",
    "/website/create",
    [requiredAuth, createWebsitePayment],
    {
        basePath: "/api/payment",
        summary: "create website payment (PhonePe checkout url)",
        tags: ["payment"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: ["orderId"],

                        properties: {

                            orderId: {
                                type: "integer",
                                description: "Order id jo /api/order se mila tha (payment_method ONLINE hona chahiye)",
                                example: 1
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "payment initiated, checkoutUrl aur merchantOrderId milega"
            },

            "400": {
                description: "order ONLINE nahi hai / already paid / cancelled"
            },

            "401": {
                description: "user login nahi hai"
            },

            "404": {
                description: "order not found"
            },

            "500": {
                description: "Payment initiation failed"
            }
        }
    }
);




// ===================== MOBILE PAYMENT =====================

registerApi(
    paymentRoutes,
    "post",
    "/mobile/create",
    [requiredAuth, createMobilePayment],
    {
        basePath: "/api/payment",
        summary: "create mobile app payment (PhonePe SDK token)",
        tags: ["payment"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: ["orderId"],

                        properties: {

                            orderId: {
                                type: "integer",
                                description: "Order id jo /api/order se mila tha (payment_method ONLINE hona chahiye)",
                                example: 1
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "mobile payment initiated, merchantOrderId aur SDK token milega"
            },

            "400": {
                description: "order ONLINE nahi hai / already paid / cancelled"
            },

            "401": {
                description: "user login nahi hai"
            },

            "404": {
                description: "order not found"
            },

            "500": {
                description: "Unable to initiate mobile payment"
            }
        }
    }
);




// ===================== VERIFY PAYMENT =====================

registerApi(
    paymentRoutes,
    "get",
    "/verify/:merchantOrderId",
    [requiredAuth, verifyPayment],
    {
        basePath: "/api/payment",
        summary: "verify payment status (website + mobile dono ke liye)",
        tags: ["payment"],

        parameters: [
            {
                name: "merchantOrderId",
                in: "path",
                required: true,
                description: "create API se mila merchantOrderId",
                schema: {
                    type: "string"
                },
                example: "b3f1c2a4-1d2e-4f5a-9c3b-1234567890ab"
            }
        ],

        responses: {
            "200": {
                description: "payment status mil gaya (SUCCESS / FAILED / PENDING)"
            },

            "400": {
                description: "payment amount mismatch"
            },

            "401": {
                description: "user login nahi hai"
            },

            "404": {
                description: "payment record not found"
            },

            "500": {
                description: "Payment verification failed"
            }
        }
    }
);




export default paymentRoutes;