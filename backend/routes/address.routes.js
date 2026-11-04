import express from "express";

import {
    createAddress,
    updateAddress,
    deleteAddress,
    getMyAddresses,
    getAddressByUserId,
    getAllAddresses
} from "../controllers/address.controller.js";

import requiredAuth from "../middlewares/auth.js";
import { authorization } from "../middlewares/authorization.js";

import { registerApi } from "../utils/apiRoute.js";

const addressRoutes = express.Router();


// ==========================================
// CREATE ADDRESS
// ==========================================

registerApi(
    addressRoutes,
    "post",
    "/",
    [requiredAuth, createAddress],
    {
        basePath: "/api/address",
        summary: "Create User Address",
        description: "Create a new address for the logged-in user.",
        tags: ["Address"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: [
                            "country_code",
                            "phone",
                            "pin_code",
                            "city",
                            "state",
                            "country"
                        ],
                        properties: {
                            is_default: {
                                type: "boolean",
                                example: true
                            },
                            country_code: {
                                type: "string",
                                example: "+91"
                            },
                            phone: {
                                type: "string",
                                example: "9876543210"
                            },
                            pin_code: {
                                type: "string",
                                example: "462001"
                            },
                            city: {
                                type: "string",
                                example: "Bhopal"
                            },
                            state: {
                                type: "string",
                                example: "Madhya Pradesh"
                            },
                            country: {
                                type: "string",
                                example: "India"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "201": {
                description: "Address created successfully"
            },
            "400": {
                description: "Validation error"
            },
            "401": {
                description: "Unauthorized"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ==========================================
// UPDATE ADDRESS
// ==========================================

registerApi(
    addressRoutes,
    "put",
    "/:id",
    [requiredAuth, updateAddress],
    {
        basePath: "/api/address",
        summary: "Update User Address",
        description: "Update an existing address belonging to the logged-in user.",
        tags: ["Address"],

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
                    schema: {
                        type: "object",
                        properties: {
                            is_default: {
                                type: "boolean",
                                example: true
                            },
                            country_code: {
                                type: "string",
                                example: "+91"
                            },
                            phone: {
                                type: "string",
                                example: "9876543210"
                            },
                            pin_code: {
                                type: "string",
                                example: "452001"
                            },
                            city: {
                                type: "string",
                                example: "Indore"
                            },
                            state: {
                                type: "string",
                                example: "Madhya Pradesh"
                            },
                            country: {
                                type: "string",
                                example: "India"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "Address updated successfully"
            },
            "400": {
                description: "Validation error"
            },
            "404": {
                description: "Address not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ==========================================
// DELETE ADDRESS
// ==========================================

registerApi(
    addressRoutes,
    "delete",
    "/:id",
    [requiredAuth, deleteAddress],
    {
        basePath: "/api/address",
        summary: "Delete User Address",
        description: "Delete an address belonging to the logged-in user.",
        tags: ["Address"],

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

        responses: {
            "200": {
                description: "Address deleted successfully"
            },
            "401": {
                description: "Unauthorized"
            },
            "404": {
                description: "Address not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ==========================================
// GET MY ADDRESSES
// ==========================================

registerApi(
    addressRoutes,
    "get",
    "/my",
    [requiredAuth, getMyAddresses],
    {
        basePath: "/api/address",
        summary: "Get Logged-in User Addresses",
        description: "Fetch all addresses of the logged-in user.",
        tags: ["Address"],

        responses: {
            "200": {
                description: "Addresses fetched successfully"
            },
            "401": {
                description: "Unauthorized"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ==========================================
// GET ADDRESSES BY USER ID (ADMIN)
// ==========================================

registerApi(
    addressRoutes,
    "get",
    "/user/:userId",
    [requiredAuth, authorization, getAddressByUserId],
    {
        basePath: "/api/address",
        summary: "Get Addresses By User ID",
        description: "Admin can fetch all addresses of a particular user.",
        tags: ["Address"],

        parameters: [
            {
                name: "userId",
                in: "path",
                required: true,
                schema: {
                    type: "integer"
                },
                example: 1
            }
        ],

        responses: {
            "200": {
                description: "User addresses fetched successfully"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ==========================================
// GET ALL USERS ADDRESSES (ADMIN)
// ==========================================

registerApi(
    addressRoutes,
    "get",
    "/",
    [requiredAuth, authorization, getAllAddresses],
    {
        basePath: "/api/address",
        summary: "Get All Users Addresses",
        description: "Admin can fetch addresses of all users.",
        tags: ["Address"],

        responses: {
            "200": {
                description: "All addresses fetched successfully"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


export default addressRoutes;