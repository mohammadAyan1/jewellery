import express from "express";

import {
    createHomePageProduct,
    updateHomePageProduct,
    deleteHomePageProduct,
    getAllHomePageProducts
} from "../controllers/homePageProduct.controllers.js";

import requiredAuth from "../middlewares/auth.js";

import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";


const homePageProductRoutes = express.Router();


// CREATE
registerApi(
    homePageProductRoutes,
    "post",
    "/create",
    [requiredAuth, authorization, createHomePageProduct],
    {
        basePath: "/api/home-page-product",
        summary: "Add product to home page",
        tags: ["Home Page Product"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    example: {
                        home_page_id: 1,
                        sub_home_page_id: 2,
                        product_id: 10,
                        variant_id: 15
                    }
                }
            }
        }
    }
);


// UPDATE
registerApi(
    homePageProductRoutes,
    "put",
    "/update/:id",
    [requiredAuth, authorization, updateHomePageProduct],
    {
        basePath: "/api/home-page-product",
        summary: "Update home page product",
        tags: ["Home Page Product"]
    }
);


// DELETE
registerApi(
    homePageProductRoutes,
    "delete",
    "/delete/:id",
    [requiredAuth, authorization, deleteHomePageProduct],
    {
        basePath: "/api/home-page-product",
        summary: "Delete home page product",
        tags: ["Home Page Product"]
    }
);


// BLOCK GET ALL
registerApi(
    homePageProductRoutes,
    "get",
    "/",
    getAllHomePageProducts,
    {
        basePath: "/api/home-page-product",
        summary: "Get home page products (Restricted)",
        tags: ["Home Page Product"]
    }
);


// BLOCK GET SINGLE
registerApi(
    homePageProductRoutes,
    "get",
    "/:id/:sub_id",
    getAllHomePageProducts,
    {
        basePath: "/api/home-page-product",
        summary: "Get home page product by ID (Restricted)",
        tags: ["Home Page Product"],
        parameters: [
            {
                name: "id",
                in: "path",
                // required: true,
                description: "home page id",
                schema: {
                    type: "number"
                },
                example: 1
            },
            {
                name: "sub_id",
                in: "path",
                // required: true,
                description: "sub home page id",
                schema: {
                    type: "number"
                },
                example: 1
            }
        ],



    }
);


export default homePageProductRoutes;