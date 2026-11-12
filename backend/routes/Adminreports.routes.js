import express from "express";
import {
    getSoldProductsReport,
    getCartProductsReport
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
        basePath: "/api/admin-product_report",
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
        basePath: "/api/admin-product_report",
        summary: "Get add to cart products report with users and quantities",
        tags: ["Admin Reports"]
    }
);


export default adminReportsRoutes;