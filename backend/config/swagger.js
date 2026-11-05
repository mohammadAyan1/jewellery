import swaggerJsdoc from "swagger-jsdoc";

const registeredPaths = {};

const options = {
    definition: {
        openapi: "3.0.0",

        info: {
            title: "JewellerEcom API",
            version: "1.0.0",
            description: "API documentation for JewellerEcom backend"
        },

        servers: [
            {
                url: process.env.NODE_ENV == "development" ? "http://localhost:3000" : "https://backend.sfroadways.com",
                description: "Local development server"
            }
        ],

        components: {
            securitySchemes: {
                bearerAuth: {
                    type: "http",
                    scheme: "bearer",
                    bearerFormat: "JWT"
                },

                cookieAuth: {
                    type: "apiKey",
                    in: "cookie",
                    name: "token"
                }
            }
        }
    },

    apis: ["./routes/*.js"]
};

// Generate the base Swagger specification.
const baseSwaggerSpec = swaggerJsdoc(options);

// Register routes and their Swagger documentation.
export const registerPath = (
    method,
    path,
    metadata = {}
) => {
    const normalizedMethod = method.toLowerCase();

    // Include the actual Express mount path.
    const fullPath = `${metadata.basePath || ""}${path}`
        .replace(/\/+/g, "/")
        .replace(/:([^/]+)/g, "{$1}");

    if (!registeredPaths[fullPath]) {
        registeredPaths[fullPath] = {};
    }

    const operation = {
        summary:
            metadata.summary ||
            `${method.toUpperCase()} ${fullPath}`,

        tags: metadata.tags || ["General"],

        responses: metadata.responses || {
            "200": {
                description: "Request successful"
            },
            "400": {
                description: "Bad request"
            },
            "401": {
                description: "Unauthorized"
            },
            "403": {
                description: "Forbidden"
            },
            "404": {
                description: "Resource not found"
            },
            "500": {
                description: "Internal server error"
            }
        }
    };

    // Add request body if provided.
    if (metadata.requestBody) {
        operation.requestBody = metadata.requestBody;
    }

    // Add query/path parameters if provided.
    if (metadata.parameters) {
        operation.parameters = metadata.parameters;
    }

    // Add security requirements if provided.
    if (metadata.security) {
        operation.security = metadata.security;
    }

    registeredPaths[fullPath][normalizedMethod] = operation;
};

// Return the latest Swagger specification.
export const getSwaggerSpec = () => {
    return {
        ...baseSwaggerSpec,

        paths: {
            ...(baseSwaggerSpec.paths || {}),
            ...registeredPaths
        }
    };
};

export default baseSwaggerSpec;

