import express from "express";

import {
    updateProductRecord
} from "../controllers/productRecord.controllers.js";

import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";

const productRecordRoutes = express.Router();


registerApi(
    productRecordRoutes,
    "patch",
    "/update/:recordId",
    [
        requiredAuth,
        authorization,
        updateProductRecord
    ],
    {
        basePath: "/api/admin/product-record",
        summary: "Update product price, discount and stock",
        tags: ["Admin Product Record"],

        parameters: [
            {
                name: "recordId",
                in: "path",
                required: true,
                schema: {
                    type: "integer",
                    example: 5
                }
            }
        ],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        properties: {
                            selling_price: {
                                type: "number",
                                example: 4500
                            },

                            mrp_price: {
                                type: "number",
                                example: 5000
                            },

                            discount: {
                                type: "number",
                                example: 500
                            },

                            stock: {
                                type: "number",
                                example: 25
                            }
                        }
                    }
                }
            }
        }
    }
);


export default productRecordRoutes;