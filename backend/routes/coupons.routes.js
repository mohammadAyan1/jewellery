import express from "express";
import { createCoupons, deleteCoupon, getAllCoupons, getCouponById, updateCoupon } from "../controllers/coupons.controllers.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";
const couponRoutes = express.Router()


// ========================================
// CREATE COUPON
// ADMIN ONLY
// ========================================
registerApi(
    couponRoutes,
    "post",
    "/",
    [requiredAuth, authorization, createCoupons],
    {
        basePath: "/api/coupon",
        summary: "coupon created",
        tags: ["Coupon"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "coupon_code", "discount_type", "discount_value", "apply_type", "expiry_date", "max_discount", "product_id", "variant_id", "category_id", "subcategory_id"
                        ],

                        properties: {

                            coupon_code: {
                                type: "string",
                                example: "LKDF12PO"
                            },


                            discount_type: {
                                type: "string",
                                example: "PERCENTAGE"
                            },


                            discount_value: {
                                types: "Number",
                                example: 35
                            },


                            apply_type: {
                                type: "string",
                                example: "PRODUCT"
                            },




                            expiry_date: {
                                types: "string",
                                example: "2026/12/10"
                            },



                            max_discount: {
                                types: "Number",
                                example: 50
                            },
                            product_id: {
                                types: "Number",
                                example: 1
                            },
                            variant_id: {
                                types: "Number",
                                example: 1
                            },
                            category_id: {
                                types: "Number",
                                example: 1
                            },
                            subcategory_id: {
                                types: "Number",
                                example: 1
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "coupon created successful"
            },

            "400": {
                description: "coupon is missing or invalid"
            },

            "401": {
                description: "Invalid coupon"
            },

            "404": {
                description: "coupon not found"
            },

            "500": {
                description: "Internal server error"
            }
        }

    }

)


// ========================================
// GET ALL COUPONS
// ========================================
registerApi(
    couponRoutes,
    "get",
    "/",
    [
        requiredAuth,
        getAllCoupons
    ],
    {
        basePath: "/api/coupon",
        summary: "Get all coupons",
        tags: ["Coupon"]
    }
);


// ========================================
// GET COUPON BY ID
// ========================================
registerApi(
    couponRoutes,
    "get",
    "/:id",
    [
        requiredAuth,
        getCouponById
    ],
    {
        basePath: "/api/coupon",
        summary: "Get coupon by ID",
        tags: ["Coupon"],

        parameters: [
            {
                name: "id",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ]
    }
);


// ========================================
// UPDATE COUPON
// ADMIN ONLY
// ========================================
registerApi(
    couponRoutes,
    "put",
    "/:id",
    [
        requiredAuth,
        authorization,
        updateCoupon
    ],
    {
        basePath: "/api/coupon",
        summary: "Update coupon",
        tags: ["Coupon"],

        parameters: [
            {
                name: "id",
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

                        properties: {
                            coupon_code: {
                                type: "string",
                                example: "NEWCODE123"
                            },

                            discount_type: {
                                type: "string",
                                enum: ["PERCENTAGE", "FLAT", "UP TO"],
                                example: "PERCENTAGE"
                            },

                            discount_value: {
                                type: "number",
                                example: 20
                            },

                            apply_type: {
                                type: "string",
                                enum: [
                                    "PRODUCT",
                                    "VARIANT",
                                    "CATEGORY",
                                    "SUBCATEGORY",
                                    "ALL"
                                ],
                                example: "PRODUCT"
                            },

                            max_discount: {
                                type: "number",
                                nullable: true,
                                example: 100
                            },

                            expiry_date: {
                                type: "string",
                                format: "date",
                                nullable: true,
                                example: "2026-12-20"
                            },

                            product_ids: {
                                type: "array",
                                items: {
                                    type: "integer"
                                },
                                example: [1, 2, 3]
                            },

                            variant_ids: {
                                type: "array",
                                items: {
                                    type: "integer"
                                }
                            },

                            category_ids: {
                                type: "array",
                                items: {
                                    type: "integer"
                                }
                            },

                            subcategory_ids: {
                                type: "array",
                                items: {
                                    type: "integer"
                                }
                            }
                        }
                    }
                }
            }
        }
    }
);


// ========================================
// DELETE COUPON
// ADMIN ONLY
// ========================================
registerApi(
    couponRoutes,
    "delete",
    "/:id",
    [
        requiredAuth,
        authorization,
        deleteCoupon
    ],
    {
        basePath: "/api/coupon",
        summary: "Delete coupon",
        tags: ["Coupon"],

        parameters: [
            {
                name: "id",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ]
    }
);



export default couponRoutes