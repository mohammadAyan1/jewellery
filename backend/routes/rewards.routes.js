import express from "express";
import { registerApi } from "../utils/apiRoute.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import {
    createReward,
    getAllRewards,
    getRewardsByUserId,
    updateReward,
    deleteReward
} from "../controllers/rewards.controllers.js";


const rewardRoutes = express.Router()

// ========================================
// 1. CREATE REWARD - ADMIN ONLY
// POST /api/reward
// ========================================
registerApi(
    rewardRoutes,
    "post",
    "/",
    [requiredAuth, authorization, createReward],
    {
        basePath: "/api/reward",
        summary: "reward created",
        tags: ["Reward"],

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


// ========================================
// 2. GET ALL REWARDS - ADMIN ONLY
// GET /api/reward
// ========================================
registerApi(
    rewardRoutes,
    "get",
    "/",
    [requiredAuth, authorization, getAllRewards],
    {
        basePath: "/api/reward",

        summary: "Get all rewards",

        description: "Only admin can fetch all rewards.",

        tags: ["Reward"],

        responses: {

            "200": {
                description: "All rewards fetched successfully."
            },

            "401": {
                description: "Authentication required."
            },

            "403": {
                description: "Only admin can access this route."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);


// ========================================
// 3. GET REWARDS BY USER ID
// GET /api/reward/user/:userId
// ========================================
registerApi(
    rewardRoutes,
    "get",
    "/user/:userId",
    [requiredAuth, getRewardsByUserId],
    {
        basePath: "/api/reward",

        summary: "Get rewards by user ID",

        description: "A user can only fetch rewards assigned to their own user ID.",

        tags: ["Reward"],

        parameters: [
            {
                name: "userId",
                in: "path",
                required: true,
                description: "User ID",
                schema: {
                    type: "integer"
                },
                example: 5
            }
        ],

        responses: {

            "200": {
                description: "User rewards fetched successfully."
            },

            "400": {
                description: "Invalid user ID."
            },

            "401": {
                description: "Authentication required."
            },

            "403": {
                description: "You cannot access another user's rewards."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);


// ========================================
// 4. UPDATE REWARD - ADMIN ONLY
// PATCH /api/reward/:rewardId
// ========================================
registerApi(
    rewardRoutes,
    "patch",
    "/:rewardId",
    [requiredAuth, authorization, updateReward],
    {
        basePath: "/api/reward",

        summary: "Update reward",

        description: "Only admin can update reward details. All fields are optional. Send only the fields you want to update.",

        tags: ["Reward"],

        parameters: [
            {
                name: "rewardId",
                in: "path",
                required: true,
                description: "Reward ID",
                schema: {
                    type: "integer"
                },
                example: 10
            }
        ],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        properties: {

                            rewards_code: {
                                type: "string",
                                description: "Updated unique reward code",
                                example: "FESTIVAL200"
                            },

                            user_id: {
                                type: "integer",
                                description: "Updated user ID",
                                example: 5
                            },

                            discount_type: {
                                type: "string",
                                enum: [
                                    "PERCENTAGE",
                                    "FLAT",
                                    "UP TO"
                                ],
                                description: "Updated discount type",
                                example: "UP TO"
                            },

                            discount_value: {
                                type: "number",
                                description: "Updated discount value",
                                example: 30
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
                                description: "Updated reward apply type",
                                example: "PRODUCT"
                            },

                            max_discount: {
                                type: "number",
                                nullable: true,
                                description: "Maximum discount amount. Required for UP TO.",
                                example: 1000
                            },

                            product_ids: {
                                type: "array",
                                description: "Product IDs",
                                items: {
                                    type: "integer"
                                },
                                example: [1, 2, 3]
                            },

                            variant_ids: {
                                type: "array",
                                description: "Variant IDs",
                                items: {
                                    type: "integer"
                                },
                                example: [10, 11, 12]
                            },

                            category_ids: {
                                type: "array",
                                description: "Category IDs",
                                items: {
                                    type: "integer"
                                },
                                example: [1, 2]
                            },

                            subcategory_ids: {
                                type: "array",
                                description: "Subcategory IDs",
                                items: {
                                    type: "integer"
                                },
                                example: [5, 6]
                            }
                        }
                    },

                    example: {
                        rewards_code: "FESTIVAL200",
                        user_id: 5,
                        discount_type: "UP TO",
                        discount_value: 30,
                        apply_type: "PRODUCT",
                        max_discount: 1000,
                        product_ids: [1, 2, 3]
                    }
                }
            }
        },

        responses: {

            "200": {
                description: "Reward updated successfully."
            },

            "400": {
                description: "Invalid reward data."
            },

            "401": {
                description: "Authentication required."
            },

            "403": {
                description: "Only admin can update rewards."
            },

            "404": {
                description: "Reward not found."
            },

            "409": {
                description: "Reward code already exists."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);


// ========================================
// 5. DELETE REWARD - ADMIN ONLY
// DELETE /api/reward/:rewardId
// ========================================
registerApi(
    rewardRoutes,
    "delete",
    "/:rewardId",
    [requiredAuth, authorization, deleteReward],
    {
        basePath: "/api/reward",

        summary: "Delete reward",

        description: "Only admin can delete a reward and its related target records.",

        tags: ["Reward"],

        parameters: [
            {
                name: "rewardId",
                in: "path",
                required: true,
                description: "Reward ID",
                schema: {
                    type: "integer"
                },
                example: 10
            }
        ],

        responses: {

            "200": {
                description: "Reward deleted successfully."
            },

            "401": {
                description: "Authentication required."
            },

            "403": {
                description: "Only admin can delete rewards."
            },

            "404": {
                description: "Reward not found."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);





export default rewardRoutes