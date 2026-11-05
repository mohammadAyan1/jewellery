import express from "express";
import requiredAuth from "../middlewares/auth.js";
import { registerApi } from "../utils/apiRoute.js";
import { authorization } from "../middlewares/authorization.js";
import { getAllUser, toggleUser } from "../controllers/users.controllers.js";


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
        tags: ["Users"],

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



registerApi(
    userRoutesRoutes,
    "get",
    "/fetchalluser",
    [
        requiredAuth,
        authorization,
        getAllUser

    ],
    {
        basePath: "/api/user",
        summary: "Get All Users",
        description: "All user For Admin.",
        tags: ["Users"],

        responses: {
            "200": {
                description: "All User fetched successfully"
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



registerApi(
    userRoutesRoutes,
    "patch",
    "/toggle-user/:userId",
    [
        requiredAuth,
        authorization,
        toggleUser

    ],
    {
        basePath: "/api/user",
        summary: "toggle Users",
        description: "Toogle user For Admin.",
        tags: ["Users"],


        parameters: [
            {
                name: "userId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],


        responses: {
            "200": {
                description: "Toggle User successfully"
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
