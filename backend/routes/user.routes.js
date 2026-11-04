import express from "express";
import requiredAuth from "../middlewares/auth.js";
import { registerApi } from "../utils/apiRoute.js";

const userRoutesRoutes = express.Router();

registerApi(
    userRoutesRoutes,
    "get",
    "/me",
    [
        requiredAuth,
        async (req, res) => {
            try {
                return res.status(200).json({
                    success: true,
                    message: "User fetched successfully",
                    data: req.user
                });
            } catch (error) {
                return res.status(500).json({
                    success: false,
                    message: "Internal server error",
                    error: error.message
                });
            }
        }
    ],
    {
        basePath: "/api/user",
        summary: "Get Logged-in User",
        description: "Fetch authenticated user details using JWT token.",
        tags: ["User"],

        responses: {
            "200": {
                description: "User fetched successfully"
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

export default userRoutesRoutes;