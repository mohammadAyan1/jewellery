import express from "express";

import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";
import uploadFiles from "../middlewares/upload.js";
import { mapVariantImages } from "../middlewares/mapVariantImages.js";

import { registerApi } from "../utils/apiRoute.js";
import { addVariantImages, createProduct, deleteProduct, deleteProductVariant, deleteVariantImage, getProductDetails, getProducts, updateProduct } from "../controllers/products.controllers.js";
import optinalAuth from "../middlewares/optionalAuth.js";

const productRoutes = express.Router();

// ========================================
// CREATE PRODUCT
// ========================================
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

// ========================================
// GET ALL PRODUCT
// ========================================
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

// ========================================
// UPDATE PRODUCT
// ========================================
registerApi(
    productRoutes,
    "patch",
    "/:productId",
    [
        requiredAuth,
        authorization,
        updateProduct
    ],
    {
        basePath: "/api/products",

        summary: "Update product with variants and country-wise prices",

        description:
            "Update product name, category, subcategory, existing variants, add new variants and update country-wise prices. Images are not modified through this API.",

        tags: ["Products"],

        // ========================================
        // PATH PARAMETERS
        // ========================================

        parameters: [
            {
                name: "productId",
                in: "path",
                required: true,

                description: "Product ID which you want to update",

                schema: {
                    type: "integer"
                },

                example: 10
            }
        ],

        // ========================================
        // REQUEST BODY
        // ========================================

        requestBody: {
            required: true,

            content: {
                "application/json": {

                    schema: {
                        type: "object",

                        properties: {

                            product_name: {
                                type: "string",
                                description: "Updated product name",
                                example: "Manyavar Gold Ring"
                            },

                            category_id: {
                                type: "integer",
                                description: "Updated category ID",
                                example: 1
                            },

                            sub_category_id: {
                                type: "integer",
                                description: "Updated subcategory ID",
                                example: 2
                            },

                            variants: {
                                type: "array",

                                description:
                                    "Existing variants should contain their id. New variants should not contain id.",

                                items: {
                                    type: "object",

                                    properties: {

                                        id: {
                                            type: "integer",
                                            description: "Existing variant ID. Do not send for new variants.",
                                            example: 25
                                        },

                                        description: {
                                            type: "string",
                                            description: "Variant description",
                                            example: "Gold ring size 10"
                                        },

                                        SKU: {
                                            type: "string",
                                            description: "Unique product variant SKU",
                                            example: "RING-GOLD-10"
                                        },

                                        stock: {
                                            type: "integer",
                                            description: "Available stock",
                                            example: 50
                                        },

                                        attributes: {
                                            type: "object",
                                            description: "Variant attributes",

                                            example: {
                                                color: "Gold",
                                                size: "10",
                                                material: "Gold"
                                            }
                                        },

                                        prices: {
                                            type: "array",

                                            description: "Country-wise variant prices",

                                            items: {
                                                type: "object",

                                                properties: {

                                                    country_name: {
                                                        type: "string",
                                                        example: "India"
                                                    },

                                                    selling_price: {
                                                        type: "number",
                                                        example: 10000
                                                    },

                                                    mrp_price: {
                                                        type: "number",
                                                        example: 12000
                                                    },

                                                    discount: {
                                                        type: "number",
                                                        example: 2000
                                                    }
                                                }
                                            },

                                            example: [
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
                                    }
                                }
                            }
                        }
                    },

                    // ========================================
                    // DEFAULT EXAMPLE BODY
                    // ========================================

                    example: {

                        product_name: "Manyavar Gold Ring",

                        category_id: 1,

                        sub_category_id: 2,

                        variants: [
                            {
                                id: 25,

                                description: "Gold ring size 10",

                                SKU: "RING-GOLD-10",

                                stock: 50,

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
                            },

                            {
                                description: "Silver ring size 8",

                                SKU: "RING-SILVER-8",

                                stock: 30,

                                attributes: {
                                    color: "Silver",
                                    size: "8",
                                    material: "Silver"
                                },

                                prices: [
                                    {
                                        country_name: "India",
                                        selling_price: 5000,
                                        mrp_price: 6000,
                                        discount: 1000
                                    }
                                ]
                            }
                        ]
                    }
                }
            }
        },

        // ========================================
        // RESPONSES
        // ========================================

        responses: {

            "200": {
                description: "Product updated successfully."
            },

            "400": {
                description: "Invalid product, category, subcategory, variant or price data."
            },

            "401": {
                description: "Authentication required or invalid token."
            },

            "403": {
                description: "Admin authorization failed."
            },

            "404": {
                description: "Product or variant not found."
            },

            "409": {
                description: "Duplicate SKU or other conflicting data."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);


// ========================================
// ADD VARIANT IMAGES
// ========================================
registerApi(
    productRoutes,
    "post",
    "/:productId/variants/:variantId/images",
    [
        requiredAuth,
        authorization,
        ...uploadFiles("productvariant"),
        addVariantImages
    ],
    {
        basePath: "/api/products",
        summary: "Add images to product variant",
        description: "Upload multiple images to an existing product variant.",
        tags: ["Products"],

        parameters: [
            {
                name: "productId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 10
            },
            {
                name: "variantId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 25
            }
        ],

        requestBody: {
            required: true,
            content: {
                "multipart/form-data": {
                    schema: {
                        type: "object",
                        required: ["files"],
                        properties: {
                            files: {
                                type: "array",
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

// ========================================
// DELETE VARIANT IMAGE
// ========================================
registerApi(
    productRoutes,
    "delete",
    "/:productId/variants/:variantId/images/:imageId",
    [
        requiredAuth,
        authorization,
        deleteVariantImage
    ],
    {
        basePath: "/api/products",
        summary: "Delete product variant image",
        description: "Delete an image from the database and uploads folder.",
        tags: ["Products"],

        parameters: [
            {
                name: "productId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 10
            },
            {
                name: "variantId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 25
            },
            {
                name: "imageId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 50
            }
        ]
    }
);

// ========================================
// DELETE PRODUCT
// DELETE /api/products/:productId
// ========================================
registerApi(
    productRoutes,
    "delete",
    "/:productId",
    [
        requiredAuth,
        authorization,
        deleteProduct
    ],
    {
        basePath: "/api/products",

        summary: "Delete product",

        description:
            "Delete a product along with its variants, variant images and country-wise prices. Only admin can perform this operation.",

        tags: ["Products"],

        parameters: [
            {
                name: "productId",
                in: "path",
                required: true,

                description: "Product ID to delete",

                schema: {
                    type: "integer"
                },

                example: 10
            }
        ],

        responses: {

            "200": {
                description: "Product deleted successfully.",

                content: {
                    "application/json": {
                        example: {
                            success: true,
                            message: "Product deleted successfully.",
                            data: {
                                productId: 10,
                                productName: "Manyavar Gold Ring",
                                deletedVariants: 2,
                                deletedImages: 4,
                                failedImages: []
                            }
                        }
                    }
                }
            },

            "400": {
                description: "Invalid product ID."
            },

            "401": {
                description: "Authentication required or invalid token."
            },

            "403": {
                description: "Only admin can delete products."
            },

            "404": {
                description: "Product not found."
            },

            "409": {
                description: "Product is linked with existing records."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);

// ========================================
// DELETE PRODUCT VARIANT
// DELETE /api/products/:productId/variants/:variantId
// ========================================
registerApi(
    productRoutes,
    "delete",
    "/:productId/variants/:variantId",
    [
        requiredAuth,
        authorization,
        deleteProductVariant
    ],
    {
        basePath: "/api/products",

        summary: "Delete product variant",

        description:
            "Delete a particular product variant along with its country-wise prices, image records and physical image files. Parent product will not be deleted.",

        tags: ["Products"],

        parameters: [
            {
                name: "productId",
                in: "path",
                required: true,

                description: "Parent product ID",

                schema: {
                    type: "integer"
                },

                example: 10
            },

            {
                name: "variantId",
                in: "path",
                required: true,

                description: "Product variant ID to delete",

                schema: {
                    type: "integer"
                },

                example: 25
            }
        ],

        responses: {

            "200": {
                description: "Product variant deleted successfully.",

                content: {
                    "application/json": {
                        example: {
                            success: true,
                            message: "Product variant deleted successfully.",
                            data: {
                                productId: 10,
                                variantId: 25,
                                SKU: "RING-GOLD-10",
                                deletedImages: 3,
                                failedImages: []
                            }
                        }
                    }
                }
            },

            "400": {
                description: "Invalid productId or variantId."
            },

            "401": {
                description: "Authentication required or invalid token."
            },

            "403": {
                description: "Only admin can delete product variants."
            },

            "404": {
                description: "Product variant not found."
            },

            "409": {
                description: "Variant is linked with existing orders or records."
            },

            "500": {
                description: "Internal server error."
            }
        }
    }
);




// get single product details with coupon and reward
registerApi(
    productRoutes,
    "get",
    "/:productId/details",
    [
        optinalAuth,
        getProductDetails
    ],
    {
        basePath: "/api/products",

        summary: "Get Single Product Details With Rewards And Coupons",

        description:
            "Fetch complete product details including variants, images, country-wise prices, applicable rewards for logged-in users and applicable coupons.",

        tags: ["Products"],

        parameters: [
            {
                name: "productId",
                in: "path",
                required: true,
                description: "Product ID",
                schema: {
                    type: "integer"
                },
                example: 10
            },
            {
                name: "country",
                in: "query",
                required: false,
                description: "Filter variant prices by country",
                schema: {
                    type: "string"
                },
                example: "India"
            }
        ],

        responses: {
            "200": {
                description: "Product details fetched successfully."
            },
            "400": {
                description: "Invalid product ID."
            },
            "404": {
                description: "Product not found."
            },
            "500": {
                description: "Internal server error."
            }
        }
    }
);



export default productRoutes;