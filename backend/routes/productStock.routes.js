import express from "express";

import {
    addProductStock,
    getAllProductStock
} from "../controllers/productStock.controllers.js";

import requiredAuth from "../middlewares/auth.js";

import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";


const productStockRoutes = express.Router();


registerApi(
    productStockRoutes,
    "post",
    "/add-stock",
    [
        requiredAuth,
        authorization,
        addProductStock
    ],
    {
        basePath: "/api/admin/product-stock",

        summary: "Add product stock and update product price",

        tags: ["Admin Product Stock"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "product_id",
                            "variant_id",
                            "variant_price_id",
                            "selling_price",
                            "mrp_price",
                            "discount",
                            "stock"
                        ],

                        properties: {

                            product_id: {
                                type: "integer",
                                example: 1
                            },

                            variant_id: {
                                type: "integer",
                                example: 5
                            },

                            variant_price_id: {
                                type: "integer",
                                example: 10
                            },

                            selling_price: {
                                type: "number",
                                example: 4500
                            },

                            mrp_price: {
                                type: "number",
                                example: 5000
                            },

                            discount: {
                                type: "number",
                                example: 500
                            },

                            stock: {
                                type: "number",
                                example: 50
                            }

                        }

                    }
                }
            }
        }
    }
);




// /////////////////////


registerApi(
    productStockRoutes,
    "get",
    "/",
    [
        requiredAuth,
        authorization,
        getAllProductStock
    ],
    {
        basePath: "/api/admin/product-stock",

        summary: "Get all products with stock and pricing history",

        description: `
            Fetch all products grouped by product ID.

            Each product includes:
            - Product details
            - Category details
            - Sub category details
            - Total product records
            - Product variant details
            - Variant pricing details
            - Stock and pricing history
        `,

        tags: ["Admin Product Stock"],

        responses: {
            200: {
                description: "Products and stock history fetched successfully"
            },

            401: {
                description: "Unauthorized"
            },

            403: {
                description: "Forbidden"
            },

            500: {
                description: "Internal server error"
            }
        }
    }
);




export default productStockRoutes;