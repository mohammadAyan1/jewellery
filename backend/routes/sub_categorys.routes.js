import express from "express";
import { registerApi } from "../utils/apiRoute.js";
import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import { subCategoryCreated, getAllSubCategory, updateSubCategory, deleteSubCategory } from "../controllers/sub_categorys.controllers.js";
const subCategoryRoutes = express.Router()

// CREATE SUB CATEGORY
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

// GET SUB CATEGORY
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

// UPDTAE SUB CATEGORY
registerApi(
    subCategoryRoutes,
    "patch",
    "/:subCategoryId",
    [requiredAuth, authorization, updateSubCategory],
    {
        basePath: "/api/sub_category",

        summary: "sub category update",

        tags: ["Sub Category"],


        parameters: [
            {
                name: "subCategoryId",
                in: "path",
                required: true,
                description: "Sub Category ki id bhejo",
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
                description: "sub  category update successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// DELETE SUB CATEGORY
registerApi(
    subCategoryRoutes,
    "delete",
    "/:subCategoryId",
    [requiredAuth, authorization, deleteSubCategory],
    {
        basePath: "/api/sub_category",

        summary: "sub category delete",

        tags: ["Sub Category"],


        parameters: [
            {
                name: "subCategoryId",
                in: "path",
                required: true,
                description: "Sub Category ki id bhejo",
                schema: {
                    type: "number"
                },
                example: 1
            }
        ],

        responses: {
            "200": {
                description: "sub category delete successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


export default subCategoryRoutes