import express from "express";
import {
    getSoldProductsReport,
    getCartProductsReport,
    getSingleProductSoldReport,
    getSingleProductCartReport
} from "../controllers/Adminreports.controllers.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";

const adminReportsRoutes = express.Router();


registerApi(
    adminReportsRoutes,
    "get",
    "/reports/sold-products",
    [
        requiredAuth,
        authorization,
        getSoldProductsReport
    ],
    {
        basePath: "/api/admin_product_report",
        summary: "Get sold products report with buyers, order details and selling count",
        tags: ["Admin Reports"]
    }
);

registerApi(
    adminReportsRoutes,
    "get",
    "/reports/cart-products",
    [
        requiredAuth,
        authorization,
        getCartProductsReport
    ],
    {
        basePath: "/api/admin_product_report",
        summary: "Get add to cart products report with users and quantities",
        tags: ["Admin Reports"]
    }
);

registerApi(
    adminReportsRoutes,
    "get",
    "/reports/sold-products/:productId",
    [
        requiredAuth,
        authorization,
        getSingleProductSoldReport
    ],
    {
        basePath: "/api/admin_product_report",
        summary: "Get sold report of a single product with buyers and order details",
        tags: ["Admin Reports"],

        parameters: [
            {
                name: "productId",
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

registerApi(
    adminReportsRoutes,
    "get",
    "/reports/cart-products/:productId",
    [
        requiredAuth,
        authorization,
        getSingleProductCartReport
    ],
    {
        basePath: "/api/admin_product_report",
        summary: "Get add to cart report of a single product with users and quantities",
        tags: ["Admin Reports"],
        parameters: [
            {
                name: "productId",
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


export default adminReportsRoutes;