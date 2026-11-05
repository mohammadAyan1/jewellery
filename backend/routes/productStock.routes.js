// import express from "express";

// import {
//     addProductStock
// } from "../controllers/productStock.controllers.js";

// import requiredAuth from "../middlewares/auth.js";
// import { authorization } from "../middlewares/authorization.js";

// import { registerApi } from "../utils/apiRoute.js";

// const productStockRoutes = express.Router();

// registerApi(
//     productStockRoutes,
//     "post",
//     "/add-stock/:recordId",
//     [
//         requiredAuth,
//         authorization,
//         addProductStock
//     ],
//     {
//         basePath: "/api/admin/product-stock",
//         summary: "Add existing product stock and update pricing",
//         tags: ["Admin Product Stock"],

//         parameters: [
//             {
//                 name: "recordId",
//                 in: "path",
//                 required: true,
//                 schema: {
//                     type: "integer",
//                     example: 5
//                 }
//             }
//         ],

//         requestBody: {
//             required: true,
//             content: {
//                 "application/json": {
//                     schema: {
//                         type: "object",
//                         required: ["quantity"],
//                         properties: {
//                             quantity: {
//                                 type: "number",
//                                 example: 50
//                             },
//                             selling_price: {
//                                 type: "number",
//                                 example: 4500
//                             },
//                             mrp_price: {
//                                 type: "number",
//                                 example: 5000
//                             },
//                             discount: {
//                                 type: "number",
//                                 example: 500
//                             }
//                         }
//                     }
//                 }
//             }
//         }
//     }
// );

// export default productStockRoutes;