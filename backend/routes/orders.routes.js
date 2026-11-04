import express from "express";
import requiredAuth from "../middlewares/auth.js";
import { createOrder, createOrderSingle, getAllOrderByUser, getAllOrderForAdmin } from "../controllers/orders.controllers.js";
import { registerApi } from "../utils/apiRoute.js";
import { authorization } from "../middlewares/authorization.js";

const orderRoutes = express.Router()


// ===================== CART SE ORDER =====================

registerApi(
    orderRoutes,
    "post",
    "/",
    [requiredAuth, createOrder],
    {
        basePath: "/api/order",
        summary: "order created",
        tags: ["order"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "coupon", "reward", "payment_method"],

                        properties: {

                            coupon: {
                                type: "string",
                                description: "LKDF12PO",
                                example: "LKDF12PO"
                            },

                            reward: {
                                type: "string",
                                description: "LKDF12PO",
                                example: "LKDF12PO"
                            },

                            payment_method: {
                                type: "string",
                                description: "SEND COD OR ONLINE",
                                example: "ONLINE"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "order created successful"
            },

            "400": {
                description: "order is missing or invalid"
            },

            "401": {
                description: "Invalid order"
            },

            "404": {
                description: "order not found"
            },

            "500": {
                description: "Internal server error"
            }
        }

    }

)


// ===================== BUY NOW (DIRECT ORDER) =====================

registerApi(
    orderRoutes,
    "post",
    "/buy-now",
    [requiredAuth, createOrderSingle],
    {
        basePath: "/api/order",
        summary: "buy now - direct single product order (cart ko touch nahi karta)",
        tags: ["order"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "variant_price_id", "payment_method"],

                        properties: {

                            variant_price_id: {
                                type: "integer",
                                description: "variant_price table ki id (country-wise price wali row)",
                                example: 1
                            },

                            quantity: {
                                type: "integer",
                                description: "kitni quantity chahiye (default 1)",
                                example: 1
                            },

                            coupon: {
                                type: "string",
                                description: "optional coupon code",
                                example: ""
                            },

                            reward: {
                                type: "string",
                                description: "optional reward code",
                                example: ""
                            },

                            payment_method: {
                                type: "string",
                                description: "SEND COD OR ONLINE",
                                example: "ONLINE"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "201": {
                description: "order created successful"
            },

            "400": {
                description: "invalid input / not enough stock / coupon not applicable"
            },

            "401": {
                description: "user login nahi hai"
            },

            "404": {
                description: "product / coupon / reward not found"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
)

// ========================GET ALL ORDER =======================

registerApi(
    orderRoutes,
    "get",
    "/getbyuser",
    [requiredAuth, getAllOrderByUser],
    {
        basePath: "/api/order",
        summary: "Fetch All user By user",
        tags: ["order"],
    }

)



// ========================GET ALL FOR ADMIN =======================
registerApi(
    orderRoutes,
    "get",
    "/getall",
    [requiredAuth, authorization, getAllOrderForAdmin],
    {
        basePath: "/api/order",
        summary: "Fetch All user FOR admin",
        tags: ["order"],
    }

)

export default orderRoutes