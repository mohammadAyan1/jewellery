import express from "express";
import { createCategory, deleteCategory, getAllCategory, updateCategory } from "../controllers/categorys.controllers.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { registerApi } from "../utils/apiRoute.js";
const categoryRoutes = express.Router()


// CREATE CATEGORY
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

// GET ALL CATEGORY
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

// UPDTAE CATEGORY
registerApi(
    categoryRoutes,
    "patch",
    "/:categoryId",
    [requiredAuth, authorization, updateCategory],
    {
        basePath: "/api/category",

        summary: "category update",

        tags: ["Category"],


        parameters: [
            {
                name: "categoryId",
                in: "path",
                required: true,
                description: "Category ki id bhejo",
                schema: {
                    type: "number"
                },
                example: 1
            }
        ],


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
                description: "category update successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// DELETE CATEGORY
registerApi(
    categoryRoutes,
    "delete",
    "/:categoryId",
    [requiredAuth, authorization, deleteCategory],
    {
        basePath: "/api/category",

        summary: "category delete",

        tags: ["Category"],


        parameters: [
            {
                name: "categoryId",
                in: "path",
                required: true,
                description: "Category ki id bhejo",
                schema: {
                    type: "number"
                },
                example: 1
            }
        ],

        responses: {
            "200": {
                description: "category delete successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


export default categoryRoutes