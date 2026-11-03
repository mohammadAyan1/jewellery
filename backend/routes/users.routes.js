import express from "express";

import uploadFiles from "../middlewares/upload.js";
import {
    forgetPassword,
    login,
    logout,
    otp_verify,
    register,
    resendOtp,
    updateUserProfile
} from "../controllers/users.controllers.js";

import { registerApi } from "../utils/apiRoute.js";
import requiredAuth from "../middlewares/auth.js";

const userRoutes = express.Router();

// ========================================
// LOGIN API
// POST /api/auth/login
// ========================================
registerApi(
    userRoutes,
    "post",
    "/login",
    login,
    {
        basePath: "/api/auth",

        summary: "Login user",

        tags: ["Users"],

        requestBody: {
            required: true,

            content: {
                "application/json": {
                    schema: {
                        type: "object",

                        required: [
                            "phone",
                            "password"
                        ],

                        properties: {
                            phone: {
                                type: "string",

                                minLength: 10,
                                maxLength: 10,

                                description: "Registered phone number",

                                example: "9876543210"
                            },

                            password: {
                                type: "string",

                                format: "password",

                                minLength: 8,

                                description: "User password",

                                example: "Ayan$$78"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "Login successful"
            },

            "400": {
                description: "Phone or password is missing or invalid"
            },

            "401": {
                description: "Invalid phone number or password"
            },

            "403": {
                description: "Account deactivated or phone not verified"
            },

            "404": {
                description: "User not found"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);

// ========================================
// REGISTER API
// POST /api/auth/register
// ========================================
registerApi(
    userRoutes,
    "post",
    "/register",
    [
        ...uploadFiles("users"),
        register
    ],
    {
        basePath: "/api/auth",

        summary: "Register a new user",

        tags: ["Users"],

        requestBody: {
            required: true,

            content: {
                "multipart/form-data": {
                    schema: {
                        type: "object",

                        required: [
                            "name",
                            "email",
                            "phone",
                            "country_code",
                            "password"
                        ],

                        properties: {
                            name: {
                                type: "string",

                                example: "Ayan",

                                description: "User's full name"
                            },

                            email: {
                                type: "string",

                                format: "email",

                                example: "ayan@example.com"
                            },

                            phone: {
                                type: "string",

                                minLength: 10,
                                maxLength: 10,

                                example: "9876543210"
                            },

                            country_code: {
                                type: "string",

                                example: "+91"
                            },

                            password: {
                                type: "string",

                                format: "password",

                                minLength: 8,

                                example: "Ayan$$78"
                            },

                            files: {
                                type: "array",

                                description: "Optional files, maximum 10 files",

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
                description: "User registered successfully"
            },

            "400": {
                description: "Invalid or missing fields"
            },

            "409": {
                description: "Email or phone number already exists"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);

// ========================================
// OTP VERIFY
// POST /api/auth/otp_verify
// ========================================
registerApi(
    userRoutes,
    "post",
    "/otp_verify",
    otp_verify,
    {
        basePath: "/api/auth",
        summary: "Verify OTP",
        tags: ["Users"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: ["phone", "otp"],
                        properties: {
                            phone: {
                                type: "string",
                                minLength: 10,
                                maxLength: 10,
                                example: "9876543210"
                            },
                            otp: {
                                type: "string",
                                pattern: "^\\d{6}$",
                                example: "123456"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "200": {
                description: "OTP verified successfully"
            },
            "400": {
                description: "Invalid or expired OTP"
            },
            "404": {
                description: "User not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ========================================
// resent OTP
// POST /api/auth/resend_otp
// ========================================
registerApi(
    userRoutes,
    "post",
    "/resend_otp",
    resendOtp,
    {
        basePath: "/api/auth",

        summary: "resend OTP",

        tags: ["Users"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: [
                            "phone"
                        ],

                        properties: {

                            phone: {
                                type: "string",
                                minLength: 10,
                                maxLength: 10,
                                example: "9876543210"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "201": {
                description: "resend OTp successfully"
            },

            "400": {
                description: "Invalid or missing fields"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ========================================
// FORGET PASSWORD
// POST /api/auth/forget_password
// ========================================
registerApi(
    userRoutes,
    "post",
    "/forget_password",
    forgetPassword,
    {
        basePath: "/api/auth",

        summary: "Forget password",

        tags: ["Users"],

        requestBody: {
            required: true,
            content: {
                "application/json": {
                    schema: {
                        type: "object",
                        required: [
                            "phone", "otp", "forgetPassword"
                        ],

                        properties: {

                            phone: {
                                type: "string",
                                minLength: 10,
                                maxLength: 10,
                                example: "9876543210"
                            },
                            otp: {
                                type: "string",
                                pattern: "^\\d{6}$",
                                example: "123456"
                            },
                            forgetPassword: {
                                type: "string",

                                format: "password",

                                minLength: 8,

                                example: "Ayan$$79"
                            }
                        }
                    }
                }
            }
        },

        responses: {
            "201": {
                description: "password change successfully"
            },

            "400": {
                description: "Invalid or missing fields"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);



// ========================================
// Update Profile
// POST /api/auth/update_profile
// ========================================
registerApi(
    userRoutes,
    "post",
    "/update_profile",
    [...uploadFiles("users"), requiredAuth, updateUserProfile],
    {
        basePath: "/api/auth",

        summary: "Update Profile",

        tags: ["Users"],

        requestBody: {
            required: true,
            content: {
                "multipart/form-data": {
                    schema: {
                        type: "object",
                        required: [
                            "files"
                        ],

                        properties: {

                            files: {
                                type: "array",

                                description: "Optional files, maximum 10 files",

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
                description: "password change successfully"
            },

            "400": {
                description: "Invalid or missing fields"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);


// ========================================
// LOGOUT USER
// POST /api/auth/logout
// ========================================
registerApi(
    userRoutes,
    "get",
    "/logout",
    [requiredAuth, logout],
    {
        basePath: "/api/auth",

        summary: "logout user",

        tags: ["Users"],


        responses: {
            "201": {
                description: "user logout successfully"
            },

            "400": {
                description: "Invalid or missing fields"
            },

            "500": {
                description: "Internal server error"
            }
        }
    }
);








export default userRoutes;
