import express from "express";
import { getAdminDashboard } from "../controllers/adminDashboard.controllers.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";

const adminDashboardRoutes = express.Router();


registerApi(
    adminDashboardRoutes,
    "get",
    "/dashboard",
    [
        requiredAuth,
        authorization,
        getAdminDashboard
    ],
    {
        basePath: "/api/admin",
        summary: "Get admin dashboard statistics",
        tags: ["Admin Dashboard"]
    }
);


export default adminDashboardRoutes;