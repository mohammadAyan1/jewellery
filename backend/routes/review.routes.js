import express from "express";

import {
    createReview,
    getMyReviews,
    getAllReviewsForAdmin,
    toogleReviews
} from "../controllers/review.controllers.js";

import requiredAuth from "../middlewares/auth.js";

import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";
import uploadFiles from "../middlewares/upload.js";
import { mapVariantImages } from "../middlewares/mapVariantImages.js";


const reviewRoutes = express.Router();


// ==========================================
// CREATE REVIEW
// ==========================================

registerApi(
    reviewRoutes,
    "post",
    "/",
    [requiredAuth, ...uploadFiles("review"), createReview],
    {
        basePath: "/api/review",

        summary: "Create Product Review",

        description: "Logged-in user can review their delivered order item.",

        tags: ["Review"],

        requestBody: {

            required: true,

            content: {

                "multipart/form-data": {

                    schema: {

                        type: "object",

                        required: [
                            "order_id",
                            "order_item_id",
                            "star"
                        ],

                        properties: {

                            order_id: {
                                type: "integer",
                                example: 10
                            },

                            order_item_id: {
                                type: "integer",
                                example: 25
                            },

                            star: {
                                type: "integer",
                                minimum: 1,
                                maximum: 5,
                                example: 5
                            },

                            caption: {
                                type: "string",
                                example: "Excellent product quality"
                            },

                            files: {
                                type: "array",

                                description: "Optional files, maximum 10 files",

                                items: {
                                    type: "string",
                                    format: "binary"
                                }
                            }

                        }

                    }

                }

            }

        },

        responses: {

            "201": {
                description: "Review created successfully"
            },

            "400": {
                description: "Invalid review data or order not delivered"
            },

            "404": {
                description: "Order or order item not found"
            },

            "409": {
                description: "Review already exists"
            },

            "401": {
                description: "Unauthorized"
            }

        }

    }
);


// ==========================================
// GET MY REVIEWS
// ==========================================

registerApi(
    reviewRoutes,
    "get",
    "/my",
    [requiredAuth, getMyReviews],
    {
        basePath: "/api/review",

        summary: "Get My Reviews",

        description: "Logged-in user can fetch all their submitted reviews with order, product, variant and image details.",

        tags: ["Review"],

        responses: {

            "200": {
                description: "User reviews fetched successfully"
            },

            "401": {
                description: "Unauthorized"
            },

            "500": {
                description: "Internal server error"
            }

        }

    }
);


// ==========================================
// GET ALL REVIEWS FOR ADMIN
// ==========================================

registerApi(
    reviewRoutes,
    "get",
    "/admin/all/:status",
    [
        requiredAuth,
        authorization,
        getAllReviewsForAdmin
    ],
    {
        basePath: "/api/review",

        summary: "Get All Reviews For Admin",

        description: "Admin can fetch all product reviews.",

        tags: ["Review"],


        parameters: [
            {
                name: "status",
                in: "path",
                required: true,
                description: "Admin send karega status TRUE YA FHIR FALSE",
                schema: {
                    type: "string"
                },
                example: "FALSE"
            }
        ],

        responses: {

            "200": {
                description: "All reviews fetched successfully"
            },

            "401": {
                description: "Unauthorized"
            },

            "403": {
                description: "Forbidden"
            }

        }

    }
);




// ==========================================
// TOOGLE STATUS REVIEWS FOR ADMIN
// ==========================================

registerApi(
    reviewRoutes,
    "get",
    "/admin/toogle/:reviewId",
    [
        requiredAuth,
        authorization,
        toogleReviews
    ],
    {
        basePath: "/api/review",

        summary: "toogle Status Reviews For Admin",

        description: "Admin can toogle status product reviews.",

        tags: ["Review"],


        parameters: [
            {
                name: "reviewId",
                in: "path",
                required: true,
                description: "Admin send karega reviewId",
                schema: {
                    type: "string"
                },
                example: "1"
            }
        ],


        responses: {

            "200": {
                description: "reviews toogle successfully"
            },

            "401": {
                description: "Unauthorized"
            },

            "403": {
                description: "Forbidden"
            }

        }

    }
);




export default reviewRoutes;