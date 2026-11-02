import express from "express";
import { registerApi } from "../utils/apiRoute.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { subCategoryCreated, getAllSubCategory } from "../controllers/sub_categorys.controllers.js";
const subCategoryRoutes = express.Router()


registerApi(
    subCategoryRoutes,
    "post",
    "/",
    [requiredAuth, authorization, subCategoryCreated],
    {
        basePath: "/api/sub_category",

        summary: "sub category create",

        tags: ["Sub Category"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "category_id", "sub_category_name"
                        ],

                        properties: {

                            category_id: {
                                type: "number",
                                description: "select category",
                                example: 1
                            },

                            sub_category_name: {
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
    subCategoryRoutes,
    "get",
    "/",
    getAllSubCategory,
    {
        basePath: "/api/sub_category",

        summary: "sub category get",

        tags: ["Sub Category"],

        responses: {
            "200": {
                description: "sub category get All successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);

export default subCategoryRoutes