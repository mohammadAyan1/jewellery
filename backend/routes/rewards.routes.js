import express from "express";
import { registerApi } from "../utils/apiRoute.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { createReward } from "../controllers/rewards.controllers.js";

const rewardRoutes = express.Router()

registerApi(
    rewardRoutes,
    "post",
    "/",
    [requiredAuth, authorization, createReward],
    {
        basePath: "/api/reward",
        summary: "reward created",
        tags: ["reward"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "rewards_code", "user_id", "discount_type", "discount_value", "apply_type", "max_discount",
                            "product_id", "variant_id", "category_id", "subcategory_id"
                        ],

                        properties: {

                            rewards_code: {
                                type: "string",
                                description: "Reward code",
                                example: "LKDF12PO"
                            },

                            user_id: {
                                types: "Number",
                                example: 1
                            },


                            discount_type: {
                                type: "string",
                                description: "enter the type of reward like flat,UP TO, percentage",
                                example: "PERCENTAGE"
                            },

                            discount_value: {
                                types: "Number",
                                example: 35
                            },

                            apply_type: {
                                type: "string",
                                description: "Select for product category  aur sub category",
                                example: "PRODUCT"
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
                description: "reward created successful"
            },

            "400": {
                description: "reward is missing or invalid"
            },

            "401": {
                description: "Invalid reward"
            },

            "404": {
                description: "reward not found"
            },

            "500": {
                description: "Internal server error"
            }
        }

    }

)


export default rewardRoutes