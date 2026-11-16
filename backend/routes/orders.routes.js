import express from "express";
import requiredAuth from "../middlewares/auth.js";
import { Accept_Reject_ReturnOrderItemRequest, Accept_Reject_ReturnOrderRequest, createOrder, createOrderSingle, getAllOrderByUser, getAllOrderForAdmin, returnOrderItemRequest, returnOrderRequest, updateOrderStatus } from "../controllers/orders.controllers.js";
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
        summary: "User Fetch All user By user",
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

// UPDATE ORDER STATUS (ADMIN)

registerApi(
    orderRoutes,
    "put",
    "/:orderId/status",
    [
        requiredAuth,
        authorization,
        updateOrderStatus
    ],
    {
        basePath: "/api/order",

        summary: "Admin Update Order Status",

        description: "Admin can update order status and maintain order status history.",

        tags: ["order"],

        parameters: [
            {
                name: "orderId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: ["order_status"],
                        properties: {
                            order_status: {
                                type: "string",
                                enum: [
                                    "PENDING",
                                    "CONFIRMED",
                                    "PROCESSING",
                                    "SHIPPED",
                                    "DELIVERED",
                                    "CANCELLED",
                                    "RETURN"
                                ],
                                example: "SHIPPED"
                            }
                        }
                    },

                    example: {
                        order_status: "SHIPPED"
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "Order status updated successfully"
            },
            "400": {
                description: "Invalid order status"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "404": {
                description: "Order not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);

// RETURN ORDER REQUEST
registerApi(
    orderRoutes,
    "put",
    "/:orderId/return_request",
    [
        requiredAuth,
        returnOrderRequest
    ],
    {

        basePath: "/api/order",

        summary: "User return Order",

        description: "User can send the request for the returning order.",

        tags: ["order"],

        parameters: [
            {
                name: "orderId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: ["order_status", "remark"],
                        properties: {
                            order_status: {
                                type: "string",
                                enum: [
                                    "RETURN_REQUEST"
                                ],
                                example: "RETURN_REQUEST"
                            },
                            remark: {
                                type: "string",
                                example: "Wrong product shipped"
                            }
                        }
                    },


                }
            }
        },

        responses: {
            "200": {
                description: "Order return Request send successfully"
            },
            "400": {
                description: "Invalid order status"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "404": {
                description: "Order not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
)

// RETURN ORDER ACCEPTED REJECTED
registerApi(
    orderRoutes,
    "put",
    "/:orderId/return_reject_accept",
    [
        requiredAuth,
        authorization,
        Accept_Reject_ReturnOrderRequest
    ],
    {

        basePath: "/api/order",

        summary: "Admin Return Accept Reject Order",

        description: "admin can Accept or Reject the returning order.",

        tags: ["order"],

        parameters: [
            {
                name: "orderId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: ["order_status"],
                        properties: {
                            order_status: {
                                type: "string",
                                enum: [
                                    "RETURN_ACCEPT",
                                    "RETURN_REJECT"
                                ],
                                example: "RETURN_ACCEPT"
                            },
                            remark: {
                                type: "string",
                                example: ""
                            }
                        }
                    },


                }
            }
        },

        responses: {
            "200": {
                description: "Order accept or reject successfully"
            },
            "400": {
                description: "Invalid order status"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "404": {
                description: "Order not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
)


// RETURN ORDER ITEM REQUEST
registerApi(
    orderRoutes,
    "put",
    "/:orderId/:orderItemId/return_request",
    [
        requiredAuth,
        returnOrderItemRequest
    ],
    {

        basePath: "/api/order",

        summary: "User return Order item",

        description: "User can send the request for the returning order item.",

        tags: ["order"],

        parameters: [
            {
                name: "orderId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            },
            {
                name: "orderItemId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: ["order_status", "remark"],
                        properties: {
                            order_status: {
                                type: "string",
                                enum: [
                                    "RETURN_REQUEST"
                                ],
                                example: "RETURN_REQUEST"
                            },
                            remark: {
                                type: "string",
                                example: "Wrong product shipped"
                            }
                        }
                    },


                }
            }
        },

        responses: {
            "200": {
                description: "Order item return Request send successfully"
            },
            "400": {
                description: "Invalid order status"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "404": {
                description: "Order not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
)

// RETURN ORDER ITEM ACCEPTED REJECTED
registerApi(
    orderRoutes,
    "put",
    "/:orderId/:orderItemId/return_reject_accept",
    [
        requiredAuth,
        authorization,
        Accept_Reject_ReturnOrderItemRequest
    ],
    {

        basePath: "/api/order",

        summary: "Admin Return Accept Reject Order item",

        description: "admin can Accept or Reject the returning order item.",

        tags: ["order"],

        parameters: [
            {
                name: "orderId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            },

            {
                name: "orderItemId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: ["order_status"],
                        properties: {
                            order_status: {
                                type: "string",
                                enum: [
                                    "RETURN_ACCEPT",
                                    "RETURN_REJECT"
                                ],
                                example: "RETURN_ACCEPT"
                            },
                            remark: {
                                type: "string",
                                example: ""
                            }
                        }
                    },


                }
            }
        },

        responses: {
            "200": {
                description: "Order item accept or reject successfully"
            },
            "400": {
                description: "Invalid order item status"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "404": {
                description: "Order not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
)




export default orderRoutes