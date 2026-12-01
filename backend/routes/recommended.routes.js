import express from "express"
import { createRecommendedProduct, getRecommendedProducts, updateRecommendedProduct, deleteRecommendedProduct } from "../controllers/recommended.controller.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";

const recommendedProductRoutes = express.Router()

// CREATE - Admin Only
registerApi(
    recommendedProductRoutes,
    "post",
    "/create",
    [
        requiredAuth,
        authorization,
        createRecommendedProduct
    ],
    {
        basePath: "/api/recommended-product",
        summary: "Create recommended products",
        tags: ["Recommended Product"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    example: {
                        parent_product_id: 10,
                        recommended_product_ids: [20, 30, 40]
                    }
                }
            }
        }
    }
);


// GET - Public API
registerApi(
    recommendedProductRoutes,
    "get",
    "/:parent_product_id",
    [
        getRecommendedProducts
    ],
    {
        basePath: "/api/recommended-product",
        summary: "Get recommended products by parent product ID",
        tags: ["Recommended Product"],
        parameters: [
            {
                name: "parent_product_id",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],
    }
);


// UPDATE - Admin Only
registerApi(
    recommendedProductRoutes,
    "put",
    "/update/:parent_product_id",
    [
        requiredAuth,
        authorization,
        updateRecommendedProduct
    ],
    {
        basePath: "/api/recommended-product",
        summary: "Update recommended products",
        tags: ["Recommended Product"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    example: {
                        recommended_product_ids: [50, 60, 70]
                    }
                }
            }
        }
    }
);


// DELETE - Admin Only
registerApi(
    recommendedProductRoutes,
    "delete",
    "/delete/:parent_product_id/:recommended_product_id",
    [
        requiredAuth,
        authorization,
        deleteRecommendedProduct
    ],
    {
        basePath: "/api/recommended-product",
        summary: "Delete a recommended product",
        tags: ["Recommended Product"]
    }
);




export default recommendedProductRoutes