import express from "express";
import { createsCart, getCart } from "../controllers/carts.controllers.js";
import { optinalAuth } from "../middlewares/optionalAuth.js";
import { registerApi } from "../utils/apiRoute.js";

const cartRoutes = express.Router()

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

export default cartRoutes