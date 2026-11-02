import express from "express";

import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import uploadFiles from "../middlewares/upload.js";
import { mapVariantImages } from "../middlewares/mapVariantImages.js";

import { registerApi } from "../utils/apiRoute.js";
import { createProduct, getProducts } from "../controllers/products.controllers.js";

const productRoutes = express.Router();

registerApi(
    productRoutes,
    "post",
    "/",
    [
        requiredAuth,
        authorization,
        ...uploadFiles("productvariant"),
        mapVariantImages,
        createProduct
    ],
    {
        basePath: "/api/products",

        summary: "Create product with multiple variants, images and country-wise prices",

        description:
            "Create a product with category, subcategory, multiple variants, variant attributes, multiple images per variant and country-wise pricing. Files are assigned to variants in upload order using each variant's image_count.",

        tags: ["Products"],

        requestBody: {
            required: true,

            content: {
                "multipart/form-data": {
                    schema: {
                        type: "object",

                        required: [
                            "product_name",
                            "category_id",
                            "sub_category_id",
                            "variants",
                            "files"
                        ],

                        properties: {
                            product_name: {
                                type: "string",
                                description: "Product name",
                                example: "Manyavar Ring"
                            },

                            category_id: {
                                type: "integer",
                                description: "Existing category ID",
                                example: 1
                            },

                            sub_category_id: {
                                type: "integer",
                                description: "Subcategory ID belonging to the selected category",
                                example: 2
                            },

                            variants: {
                                type: "string",

                                description:
                                    "JSON string containing an array of variants. image_count tells how many of the uploaded files belong to each variant (files are assigned in upload order). With only one variant, image_count is optional.",

                                example: JSON.stringify(
                                    [
                                        {
                                            description: "Gold ring, size 10",
                                            SKU: "RING-GOLD-10",
                                            stock: 10,
                                            // image_count: 1,

                                            attributes: {
                                                color: "Gold",
                                                size: "10",
                                                material: "Gold"
                                            },

                                            prices: [
                                                {
                                                    country_name: "India",
                                                    selling_price: 10000,
                                                    mrp_price: 12000,
                                                    discount: 2000
                                                },
                                                {
                                                    country_name: "USA",
                                                    selling_price: 150,
                                                    mrp_price: 180,
                                                    discount: 30
                                                }
                                            ]
                                        }
                                    ],
                                    null,
                                    1
                                )
                            },

                            files: {
                                type: "array",
                                description:
                                    "Upload product images (maximum 10). Order matters: first variant's images first, then the next variant's.",
                                items: {
                                    type: "string",
                                    format: "binary"
                                }
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "201": {
                description: "Product, variants, images and prices created successfully",

                content: {
                    "application/json": {
                        schema: {
                            type: "object",

                            properties: {
                                success: {
                                    type: "boolean",
                                    example: true
                                },

                                message: {
                                    type: "string",
                                    example: "Product and variants created successfully."
                                },

                                data: {
                                    type: "object",

                                    properties: {
                                        id: {
                                            type: "integer",
                                            example: 10
                                        },

                                        product_name: {
                                            type: "string",
                                            example: "Manyavar Ring"
                                        },

                                        category_id: {
                                            type: "integer",
                                            example: 1
                                        },

                                        sub_category_id: {
                                            type: "integer",
                                            example: 2
                                        },

                                        variants: {
                                            type: "array",

                                            items: {
                                                type: "object",

                                                properties: {
                                                    id: {
                                                        type: "integer",
                                                        example: 25
                                                    },

                                                    SKU: {
                                                        type: "string",
                                                        example: "RING-GOLD-10"
                                                    },

                                                    images: {
                                                        type: "array",

                                                        items: {
                                                            type: "string"
                                                        },

                                                        example: [
                                                            "uploads/productvariant/image/abc.jpg"
                                                        ]
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            },

            "400": {
                description: "Invalid product data, variants, prices or images"
            },

            "401": {
                description: "Authentication required or invalid token"
            },

            "403": {
                description: "Admin authorization failed"
            },

            "413": {
                description: "Uploaded file exceeds the allowed size"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);


registerApi(
    productRoutes,
    "get",
    "/",
    getProducts,
    {
        basePath: "/api/products",

        summary: "products get",

        tags: ["Products"],

        responses: {
            "200": {
                description: "products get All successful"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);



export default productRoutes;