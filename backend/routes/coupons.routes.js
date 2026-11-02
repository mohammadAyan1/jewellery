import express from "express";
import { createCoupons } from "../controllers/coupons.controllers.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";
const couponRoutes = express.Router()

registerApi(
    couponRoutes,
    "post",
    "/",
    [requiredAuth, authorization, createCoupons],
    {
        basePath: "/api/coupon",
        summary: "coupon created",
        tags: ["coupon"],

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

export default couponRoutes