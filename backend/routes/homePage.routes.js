import express from "express";

import {
    createHomePage,
    getAllHomePages,
    getHomePageById,
    updateHomePage,
    deleteHomePage
} from "../controllers/homePage.controllers.js";

import requiredAuth from "../middlewares/auth.js";

import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";


const homePageRoutes = express.Router();


// CREATE
registerApi(
    homePageRoutes,
    "post",
    "/create",
    [requiredAuth, authorization, createHomePage],
    {
        basePath: "/api/home-page",
        summary: "Create home page",
        tags: ["Home Page"],
        requestBody: {
            required: true,
            content: {
                "application/json": {
                    example: {
                        heading: "Featured Collections"
                    }
                }
            }
        }
    }
);


// GET ALL
registerApi(
    homePageRoutes,
    "get",
    "/",
    [requiredAuth, authorization, getAllHomePages],
    {
        basePath: "/api/home-page",
        summary: "Get all home pages",
        tags: ["Home Page"]
    }
);


// GET SINGLE
registerApi(
    homePageRoutes,
    "get",
    "/:id",
    [requiredAuth, authorization, getHomePageById],
    {
        basePath: "/api/home-page",
        summary: "Get home page by ID",
        tags: ["Home Page"],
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
        ]
    }
);


// UPDATE
registerApi(
    homePageRoutes,
    "put",
    "/update/:id",
    [requiredAuth, authorization, updateHomePage],
    {
        basePath: "/api/home-page",
        summary: "Update home page",
        tags: ["Home Page"],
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
                "application/json": {
                    example: {
                        heading: "Featured Collections"
                    }
                }
            }
        }


    }
);


// DELETE
registerApi(
    homePageRoutes,
    "delete",
    "/delete/:id",
    [requiredAuth, authorization, deleteHomePage],
    {
        basePath: "/api/home-page",
        summary: "Delete home page",
        tags: ["Home Page"],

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


export default homePageRoutes;