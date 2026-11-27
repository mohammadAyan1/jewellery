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
// registerApi(
//     homePageProductRoutes,
//     "post",
//     "/create",
//     [requiredAuth, authorization, createHomePageProduct],
//     {
//         basePath: "/api/home-page-product",
//         summary: "Add product to home page",
//         tags: ["Home Page Product"],

//         requestBody: {
//             required: true,
//             content: {
//                 "application/json": {
//                     example: {
//                         home_page_id: 1,
//                         sub_home_page_id: 2,
//                         product_id: 10,
//                         variant_id: 15
//                     }
//                 }
//             }
//         }
//     }
// );



registerApi(
    homePageProductRoutes,
    "post",
    "/create",
    [requiredAuth, authorization, createHomePageProduct],
    {
        basePath: "/api/home-page-product",
        summary: "Add multiple products to home page",
        tags: ["Home Page Product"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: [
                            "home_page_id",
                            "sub_home_page_id",
                            "products"
                        ],
                        properties: {
                            home_page_id: {
                                type: "integer",
                                example: 1
                            },
                            sub_home_page_id: {
                                type: "integer",
                                example: 2
                            },
                            products: {
                                type: "array",
                                minItems: 1,
                                items: {
                                    type: "object",
                                    required: [
                                        "product_id",
                                        "variant_id"
                                    ],
                                    properties: {
                                        product_id: {
                                            type: "integer",
                                            example: 10
                                        },
                                        variant_id: {
                                            type: "integer",
                                            example: 15
                                        }
                                    }
                                }
                            }
                        }
                    },

                    example: {
                        home_page_id: 1,
                        sub_home_page_id: 2,
                        products: [
                            {
                                product_id: 10,
                                variant_id: 15
                            },
                            {
                                product_id: 20,
                                variant_id: 25
                            },
                            {
                                product_id: 30,
                                variant_id: 35
                            }
                        ]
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
        tags: ["Home Page Product"],
        parameters: [
            {
                name: "id",
                in: "query",
                required: false,
                description: "ID",
                schema: {
                    type: "number"
                },
                example: 1
            },
        ],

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


// DELETE
registerApi(
    homePageProductRoutes,
    "delete",
    "/delete/:id",
    [requiredAuth, authorization, deleteHomePageProduct],
    {
        basePath: "/api/home-page-product",
        summary: "Delete home page product",
        tags: ["Home Page Product"],
        parameters: [

            {
                name: "id",
                in: "query",
                required: false,
                description: "Home page ID",
                schema: {
                    type: "number"
                },
                example: 1
            },
        ]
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
// registerApi(
//     homePageProductRoutes,
//     "get",
//     "/:home_page_id/:sub_home_page_id",
//     getAllHomePageProducts,
//     {
//         basePath: "/api/home-page-product",
//         summary: "Get home page product by ID (Restricted)",
//         tags: ["Home Page Product"],
//         parameters: [
//             {
//                 name: "home_page_id",
//                 // in: "path",
//                 // required: true,
//                 description: "home page id",
//                 schema: {
//                     type: "number"
//                 },
//                 example: 1
//             },
//             {
//                 name: "sub_home_page_id",
//                 // in: "path",
//                 // required: true,
//                 description: "sub home page id",
//                 schema: {
//                     type: "number"
//                 },
//                 example: 1
//             }
//         ],



//     }
// );


registerApi(
    homePageProductRoutes,
    "get",
    "/byId",
    getAllHomePageProducts,
    {
        basePath: "/api/home-page-product",
        summary: "Get home page products",
        tags: ["Home Page Product"],
        parameters: [
            {
                name: "home_page_id",
                in: "query",
                required: false,
                description: "Home page ID",
                schema: {
                    type: "number"
                },
                example: 1
            },
            {
                name: "sub_home_page_id",
                in: "query",
                required: false,
                description: "Sub home page ID",
                schema: {
                    type: "number"
                },
                example: 1
            }
        ]
    }
);

export default homePageProductRoutes;