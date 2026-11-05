import express from "express";

import {
    getAdminCouponUsage,
    getAdminRewardUsage
} from "../controllers/adminUsage.controllers.js";

import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";

const adminUsageRoutes = express.Router();


// =====================================
// ADMIN COUPON USAGE
// =====================================

registerApi(
    adminUsageRoutes,
    "get",
    "/coupon-usage",
    [
        requiredAuth,
        authorization,
        getAdminCouponUsage
    ],
    {
        basePath: "/api/admin",
        summary: "Get all coupon usage records",
        tags: ["Admin Coupon Usage"],
        parameters: [
            {
                name: "page",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 1
                }
            },
            {
                name: "limit",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 10
                }
            },
            {
                name: "userId",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 5
                }
            },
            {
                name: "orderId",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 10
                }
            },
            {
                name: "code",
                in: "query",
                required: false,
                schema: {
                    type: "string",
                    example: "DIWALI50"
                }
            },
            {
                name: "fromDate",
                in: "query",
                required: false,
                schema: {
                    type: "string",
                    example: "2026-11-01"
                }
            },
            {
                name: "toDate",
                in: "query",
                required: false,
                schema: {
                    type: "string",
                    example: "2026-11-30"
                }
            }
        ]
    }
);


// =====================================
// ADMIN REWARD USAGE
// =====================================

registerApi(
    adminUsageRoutes,
    "get",
    "/reward-usage",
    [
        requiredAuth,
        authorization,
        getAdminRewardUsage
    ],
    {
        basePath: "/api/admin",
        summary: "Get all reward usage records",
        tags: ["Admin Reward Usage"],
        parameters: [
            {
                name: "page",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 1
                }
            },
            {
                name: "limit",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 10
                }
            },
            {
                name: "userId",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 5
                }
            },
            {
                name: "orderId",
                in: "query",
                required: false,
                schema: {
                    type: "integer",
                    example: 10
                }
            },
            {
                name: "code",
                in: "query",
                required: false,
                schema: {
                    type: "string",
                    example: "REWARD100"
                }
            },
            {
                name: "fromDate",
                in: "query",
                required: false,
                schema: {
                    type: "string",
                    example: "2026-11-01"
                }
            },
            {
                name: "toDate",
                in: "query",
                required: false,
                schema: {
                    type: "string",
                    example: "2026-11-30"
                }
            }
        ]
    }
);


export default adminUsageRoutes;