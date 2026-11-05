import express from "express";
import { clearCart, createsCart, decreaseCartItem, getAllCart, getAllCartByUserId, getCart, increaseCartItem, removeCartItem } from "../controllers/carts.controllers.js";
import { optinalAuth } from "../middlewares/optionalAuth.js";
import { registerApi } from "../utils/apiRoute.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";

const cartRoutes = express.Router()
// CREATE
registerApi(
    cartRoutes,
    "post",
    "/",
    [
        optinalAuth,
        createsCart
    ],
    {
        basePath: "/api/cart",

        summary: "Create cart with guest id and user id",

        description:
            "Create a cart with guest id and user id",

        tags: ["Cart"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "quantity",
                            "variantId"
                        ],

                        properties: {
                            variantId: {
                                type: "integer",
                                description: "product variant price id",
                                example: 1
                            },

                            quantity: {
                                type: "integer",
                                description: "item quantity",
                                example: 1
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "201": {
                description: "Product, variants, images and prices created successfully",

                content: {
                    "application/json": {
                        schema: {
                            type: "object",

                            properties: {
                                success: {
                                    type: "boolean",
                                    example: true
                                },

                                message: {
                                    type: "string",
                                    example: "Product and variants created successfully."
                                },

                                data: {
                                    type: "object",

                                    properties: {
                                        id: {
                                            type: "integer",
                                            example: 10
                                        },

                                        product_name: {
                                            type: "string",
                                            example: "Manyavar Ring"
                                        },

                                        category_id: {
                                            type: "integer",
                                            example: 1
                                        },

                                        sub_category_id: {
                                            type: "integer",
                                            example: 2
                                        },

                                        variants: {
                                            type: "array",

                                            items: {
                                                type: "object",

                                                properties: {
                                                    id: {
                                                        type: "integer",
                                                        example: 25
                                                    },

                                                    SKU: {
                                                        type: "string",
                                                        example: "RING-GOLD-10"
                                                    },

                                                    images: {
                                                        type: "array",

                                                        items: {
                                                            type: "string"
                                                        },

                                                        example: [
                                                            "uploads/productvariant/image/abc.jpg"
                                                        ]
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            },

            "400": {
                description: "Invalid product data, variants, prices or images"
            },

            "401": {
                description: "Authentication required or invalid token"
            },

            "403": {
                description: "Admin authorization failed"
            },

            "413": {
                description: "Uploaded file exceeds the allowed size"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);

// GET
registerApi(
    cartRoutes,
    "get",
    "/",
    [optinalAuth, getCart],
    {
        basePath: "/api/cart",

        summary: "cart get",

        tags: ["Cart"],

        responses: {
            "200": {
                description: "cart get All successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ========================================
// 1. INCREASE QUANTITY
// PATCH /api/cart/item/:cartItemId/increase
// ========================================
registerApi(
    cartRoutes,
    "patch",
    "/item/:cartItemId/increase",
    [optinalAuth, increaseCartItem],
    {
        basePath: "/api/cart",
        summary: "Increase cart item quantity",
        description: "Increase the quantity of a cart item by one.",
        tags: ["Cart"],
        parameters: [
            {
                name: "cartItemId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                }
            }
        ],
        responses: {
            "200": {
                description: "Cart item quantity increased successfully."
            },
            "400": {
                description: "Requested quantity exceeds available stock."
            },
            "404": {
                description: "Cart item not found."
            }
        }
    }
);


// ========================================
// 2. DECREASE QUANTITY
// PATCH /api/cart/item/:cartItemId/decrease
// ========================================
registerApi(
    cartRoutes,
    "patch",
    "/item/:cartItemId/decrease",
    [optinalAuth, decreaseCartItem],
    {
        basePath: "/api/cart",
        summary: "Decrease cart item quantity",
        description: "Decrease the quantity by one. If quantity reaches zero, the item is removed.",
        tags: ["Cart"],
        parameters: [
            {
                name: "cartItemId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                }
            }
        ],
        responses: {
            "200": {
                description: "Cart item quantity decreased or item removed."
            },
            "404": {
                description: "Cart item not found."
            }
        }
    }
);


// ========================================
// 3. REMOVE SINGLE CART ITEM
// DELETE /api/cart/item/:cartItemId
// ========================================
registerApi(
    cartRoutes,
    "delete",
    "/item/:cartItemId",
    [optinalAuth, removeCartItem],
    {
        basePath: "/api/cart",
        summary: "Remove product from cart",
        description: "Remove a particular product from the active cart.",
        tags: ["Cart"],
        parameters: [
            {
                name: "cartItemId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                }
            }
        ],
        responses: {
            "200": {
                description: "Product removed successfully."
            },
            "404": {
                description: "Cart item not found."
            }
        }
    }
);


// ========================================
// 4. CLEAR COMPLETE CART
// DELETE /api/cart/clear
// ========================================
registerApi(
    cartRoutes,
    "delete",
    "/clear",
    [optinalAuth, clearCart],
    {
        basePath: "/api/cart",
        summary: "Clear complete cart",
        description: "Delete all items from the user's or guest's active cart.",
        tags: ["Cart"],
        responses: {
            "200": {
                description: "Cart cleared successfully."
            },
            "401": {
                description: "User or guest authentication required."
            }
        }
    }
);

// ========================================
// 5. GET ALL USER CART
// GET /api/cart/getall
// ========================================
registerApi(
    cartRoutes,
    "get",
    "/getall",
    [requiredAuth, authorization, getAllCart],
    {
        basePath: "/api/cart",
        summary: "get All cart",
        description: "Get All the cart data for admin with user data.",
        tags: ["Cart"],
        responses: {
            "200": {
                description: "Get All cart data successfully."
            },
            "401": {
                description: "User or guest authentication required."
            }
        }
    }
);


// ========================================
// 6. GET USER CART BY ID
// GET /api/cart/get-cart-by-user
// ========================================
registerApi(
    cartRoutes,
    "get",
    "/get-cart-by-user/:userId",
    [requiredAuth, authorization, getAllCartByUserId],
    {
        basePath: "/api/cart",
        summary: "get All cart",
        description: "Get All the cart data for admin with user data by user id.",
        tags: ["Cart"],
        parameters: [
            {
                name: "userId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                }
            }
        ],
        responses: {
            "200": {
                description: "Get All cart data by user successfully."
            },
            "401": {
                description: "User or guest authentication required."
            }
        }
    }
);



export default cartRoutes