import express from "express";
import { createCategory, getAllCategory } from "../controllers/categorys.controllers.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";
const categoryRoutes = express.Router()



registerApi(
    categoryRoutes,
    "post",
    "/",
    [requiredAuth, authorization, createCategory],
    {
        basePath: "/api/category",

        summary: "category create",

        tags: ["Category"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "category_name"
                        ],

                        properties: {
                            category_name: {
                                type: "string",
                                description: "create category",
                                example: "diamond ring"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "category created successful"
            },

            "400": {
                description: "category_name is missing or invalid"
            },

            "401": {
                description: "Invalid category"
            },

            "403": {
                description: "category deactivated "
            },

            "404": {
                description: "category not found"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);


registerApi(
    categoryRoutes,
    "get",
    "/",
    getAllCategory,
    {
        basePath: "/api/category",

        summary: "category get",

        tags: ["Category"],

        responses: {
            "200": {
                description: "category get All successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


export default categoryRoutes