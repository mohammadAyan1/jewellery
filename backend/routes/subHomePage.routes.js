import express from "express";

import {
    createSubHomePage,
    getAllSubHomePages,
    getSubHomePageById,
    updateSubHomePage,
    deleteSubHomePage
} from "../controllers/subHomePage.controllers.js";


import uploadFiles from "../middlewares/upload.js";




import requiredAuth from "../middlewares/auth.js";

import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";
import { type } from "os";


const subHomePageRoutes = express.Router();


// CREATE
registerApi(
    subHomePageRoutes,
    "post",
    "/create",
    [requiredAuth, authorization, ...uploadFiles("homepage"), createSubHomePage],
    {
        basePath: "/api/sub-home-page",
        summary: "Create sub home page",
        tags: ["Sub Home Page"],

        requestBody: {
            required: true,
            content: {
                "multipart/form-data": {
                    schema: {
                        type: "object",

                        required: [
                            "sub_heading",
                            "home_page_id"
                        ],

                        properties: {
                            sub_heading: {
                                type: "string",

                                example: "Trending Products",

                                description: "sub home page name"
                            },

                            description: {
                                type: "String",
                                example: "This is the description",
                                description: "sub home page name"
                            },

                            home_page_id: {
                                type: "number",
                                example: 1,
                                description: "Enter home page id "

                            },

                            files: {
                                type: "array",

                                description: "Optional files, maximum 1 files",

                                items: {
                                    type: "string",
                                    format: "binary"
                                }
                            }
                        }
                    }
                }
            }
        }
    }
);


// GET ALL
registerApi(
    subHomePageRoutes,
    "get",
    "/",
    [requiredAuth, authorization, getAllSubHomePages],
    {
        basePath: "/api/sub-home-page",
        summary: "Get all sub home pages",
        tags: ["Sub Home Page"]
    }
);


// GET BY HOME PAGE ID
// Example: /api/sub-home-page?home_page_id=1


// GET SINGLE
registerApi(
    subHomePageRoutes,
    "get",
    "/:id",
    [requiredAuth, authorization, getSubHomePageById],
    {
        basePath: "/api/sub-home-page",
        summary: "Get sub home page by ID",
        tags: ["Sub Home Page"],
        parameters: [
            {
                name: "id",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

    }
);


// UPDATE
registerApi(
    subHomePageRoutes,
    "put",
    "/update/:id",
    [requiredAuth, authorization, ...uploadFiles("homepage", "put"), updateSubHomePage],
    {
        basePath: "/api/sub-home-page",
        summary: "Update sub home page",
        tags: ["Sub Home Page"],
        parameters: [
            {
                name: "id",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],


        requestBody: {
            required: true,
            content: {
                "multipart/form-data": {
                    schema: {
                        type: "object",

                        required: [
                            "sub_heading",
                            "home_page_id"
                        ],

                        properties: {
                            sub_heading: {
                                type: "string",

                                example: "Trending Products",

                                description: "sub home page name"
                            },

                            description: {
                                type: "String",
                                example: "This is the description",
                                description: "sub home page name"
                            },

                            home_page_id: {
                                type: "number",
                                example: 1,
                                description: "Enter home page id "

                            },

                            files: {
                                type: "array",

                                description: "Optional files, maximum 1 files",

                                items: {
                                    type: "string",
                                    format: "binary"
                                }
                            }
                        }
                    }
                }
            }
        }

    }
);


// DELETE
registerApi(
    subHomePageRoutes,
    "delete",
    "/delete/:id",
    [requiredAuth, authorization, deleteSubHomePage],
    {
        basePath: "/api/sub-home-page",
        summary: "Delete sub home page",
        tags: ["Sub Home Page"],
        parameters: [
            {
                name: "id",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

    }
);


export default subHomePageRoutes;