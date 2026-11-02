import { registerPath } from "../config/swagger.js";

export const registerApi = (
    router,
    method,
    path,
    handlers,
    metadata = {}
) => {
    const normalizedMethod = method.toLowerCase();

    // Convert single handler or middleware array into an array.
    const middlewares = Array.isArray(handlers)
        ? handlers
        : [handlers];

    // Register the actual Express endpoint.
    router[normalizedMethod](
        path,
        ...middlewares
    );

    // Register the Swagger documentation.
    registerPath(
        normalizedMethod,
        path,
        metadata
    );
};