import db from "../config/db.js";


// CREATE HOME PAGE PRODUCT
// export const createHomePageProduct = async (req, res) => {
//     try {

//         const {
//             home_page_id,
//             sub_home_page_id,
//             product_id,
//             variant_id
//         } = req.body;


//         const ids = {
//             home_page_id,
//             sub_home_page_id,
//             product_id,
//             variant_id
//         };


//         for (const [key, value] of Object.entries(ids)) {

//             if (
//                 value === undefined ||
//                 !Number.isInteger(Number(value)) ||
//                 Number(value) <= 0
//             ) {
//                 return res.status(400).json({
//                     success: false,
//                     message: `${key} must be a valid positive integer`
//                 });
//             }
//         }


//         // Validate Home Page, Sub Home Page, Product and Variant
//         const [validation] = await db.execute(
//             `
//             SELECT
//                 hp.id AS home_page_id,
//                 shp.id AS sub_home_page_id,
//                 p.id AS product_id,
//                 pv.id AS variant_id

//             FROM home_page AS hp

//             INNER JOIN sub_home_page AS shp
//                 ON shp.home_page_id = hp.id

//             INNER JOIN product AS p
//                 ON p.id = ?

//             INNER JOIN product_variant AS pv
//                 ON pv.product_id = p.id

//             WHERE
//                 hp.id = ?
//                 AND shp.id = ?
//                 AND pv.id = ?
//             `,
//             [
//                 product_id,
//                 home_page_id,
//                 sub_home_page_id,
//                 variant_id
//             ]
//         );


//         if (validation.length === 0) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid home page, sub home page, product or variant mapping"
//             });
//         }


//         // Insert Product
//         const [result] = await db.execute(
//             `
//             INSERT INTO home_page_product
//             (
//                 home_page_id,
//                 sub_home_page_id,
//                 product_id,
//                 variant_id
//             )

//             VALUES (?, ?, ?, ?)
//             `,
//             [
//                 home_page_id,
//                 sub_home_page_id,
//                 product_id,
//                 variant_id
//             ]
//         );


//         return res.status(201).json({
//             success: true,
//             message: "Home page product created successfully",

//             data: {
//                 id: result.insertId,
//                 home_page_id,
//                 sub_home_page_id,
//                 product_id,
//                 variant_id
//             }
//         });

//     } catch (error) {

//         console.error("Create Home Page Product Error:", error);

//         return res.status(500).json({
//             success: false,
//             message: "Internal server error",
//             error: error.message
//         });
//     }
// };


export const createHomePageProduct = async (req, res) => {
    let connection;

    try {

        const {
            home_page_id,
            sub_home_page_id,
            products
        } = req.body;


        // 1. Validate Required Fields
        if (
            home_page_id === undefined ||
            sub_home_page_id === undefined ||
            !Array.isArray(products) ||
            products.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid request payload"
            });
        }


        // 2. Validate Home Page IDs
        const homePageId = Number(home_page_id);
        const subHomePageId = Number(sub_home_page_id);

        if (
            !Number.isInteger(homePageId) ||
            homePageId <= 0 ||
            !Number.isInteger(subHomePageId) ||
            subHomePageId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid home_page_id or sub_home_page_id"
            });
        }


        // 3. Validate Products Array
        const validatedProducts = [];

        for (let i = 0; i < products.length; i++) {

            const item = products[i];

            if (!item || typeof item !== "object" || Array.isArray(item)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid product object at index ${i} `
                });
            }

            const productId = Number(item.product_id);
            const variantId = Number(item.variant_id);

            if (
                !Number.isInteger(productId) ||
                productId <= 0 ||
                !Number.isInteger(variantId) ||
                variantId <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid product_id or variant_id at index ${i} `
                });
            }

            validatedProducts.push({
                product_id: productId,
                variant_id: variantId
            });
        }


        // 4. Start Transaction
        connection = await db.getConnection();

        await connection.beginTransaction();


        // 5. Validate Home Page and Sub Home Page
        const [homePage] = await connection.execute(
            `
            SELECT hp.id
            FROM home_page hp

            INNER JOIN sub_home_page shp
                ON shp.home_page_id = hp.id

            WHERE hp.id = ?
    AND shp.id = ?
        `,
            [homePageId, subHomePageId]
        );


        if (homePage.length === 0) {

            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Invalid home page or sub home page mapping"
            });
        }


        // 6. Validate Product and Variant Mapping
        for (let i = 0; i < validatedProducts.length; i++) {

            const {
                product_id,
                variant_id
            } = validatedProducts[i];


            const [validation] = await connection.execute(
                `
                SELECT
p.id AS product_id,
    pv.id AS variant_id

                FROM product p

                INNER JOIN product_variant pv
                    ON pv.product_id = p.id

                WHERE p.id = ?
    AND pv.id = ?
        `,
                [product_id, variant_id]
            );


            if (validation.length === 0) {

                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: `Invalid product or variant mapping at index ${i} `,
                    data: {
                        product_id,
                        variant_id
                    }
                });
            }
        }


        // 7. Prepare Bulk Insert
        const values = [];

        const placeholders = validatedProducts
            .map(() => "(?, ?, ?, ?)")
            .join(", ");


        validatedProducts.forEach(({ product_id, variant_id }) => {

            values.push(
                homePageId,
                subHomePageId,
                product_id,
                variant_id
            );

        });


        // 8. Insert Products
        const [result] = await connection.execute(
            `
            INSERT INTO home_page_product
    (
        home_page_id,
        sub_home_page_id,
        product_id,
        variant_id
    )
            VALUES ${placeholders}
`,
            values
        );


        // 9. Commit Transaction
        await connection.commit();


        // 10. Success Response
        return res.status(201).json({
            success: true,
            message: "Home page products created successfully",

            data: {
                inserted_count: result.affectedRows,

                home_page_id: homePageId,
                sub_home_page_id: subHomePageId,

                products: validatedProducts
            }
        });


    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Create Home Page Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });

    } finally {

        if (connection) {
            connection.release();
        }

    }
};


// export const createHomePageProduct = async (req, res) => {
//     let connection;

//     try {

//         const {
//             home_page_id,
//             sub_home_page_id,
//             product_ids,
//             variant_ids
//         } = req.body;


//         // Validate required fields
//         if (
//             !home_page_id ||
//             !sub_home_page_id ||
//             !Array.isArray(product_ids) ||
//             !Array.isArray(variant_ids)
//         ) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid request payload"
//             });
//         }


//         // Validate Home Page IDs
//         const homePageId = Number(home_page_id);
//         const subHomePageId = Number(sub_home_page_id);

//         if (
//             !Number.isInteger(homePageId) ||
//             homePageId <= 0 ||
//             !Number.isInteger(subHomePageId) ||
//             subHomePageId <= 0
//         ) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid home_page_id or sub_home_page_id"
//             });
//         }


//         // Check arrays length
//         if (
//             product_ids.length === 0 ||
//             product_ids.length !== variant_ids.length
//         ) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Product IDs and Variant IDs must have the same non-zero length"
//             });
//         }


//         // Validate IDs and maintain index mapping
//         const products = [];

//         for (let i = 0; i < product_ids.length; i++) {

//             const productId = Number(product_ids[i]);
//             const variantId = Number(variant_ids[i]);

//             if (
//                 !Number.isInteger(productId) ||
//                 productId <= 0 ||
//                 !Number.isInteger(variantId) ||
//                 variantId <= 0
//             ) {
//                 return res.status(400).json({
//                     success: false,
//                     message: `Invalid product_id or variant_id at index ${ i } `
//                 });
//             }

//             products.push({
//                 product_id: productId,
//                 variant_id: variantId
//             });
//         }


//         // Start Transaction
//         connection = await db.getConnection();

//         await connection.beginTransaction();


//         // Validate Home Page and Sub Home Page
//         const [homePage] = await connection.execute(
//             `
//             SELECT hp.id
//             FROM home_page hp

//             INNER JOIN sub_home_page shp
//                 ON shp.home_page_id = hp.id

//             WHERE hp.id = ?
//             AND shp.id = ?
//             `,
//             [homePageId, subHomePageId]
//         );


//         if (homePage.length === 0) {

//             await connection.rollback();

//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid home page or sub home page mapping"
//             });
//         }


//         // Validate Product and Variant Mapping
//         for (let i = 0; i < products.length; i++) {

//             const { product_id, variant_id } = products[i];

//             const [validation] = await connection.execute(
//                 `
//                 SELECT
//                     p.id AS product_id,
//                     pv.id AS variant_id

//                 FROM product p

//                 INNER JOIN product_variant pv
//                     ON pv.product_id = p.id

//                 WHERE p.id = ?
//                 AND pv.id = ?
//                 `,
//                 [product_id, variant_id]
//             );


//             if (validation.length === 0) {

//                 await connection.rollback();

//                 return res.status(400).json({
//                     success: false,
//                     message: `Invalid product or variant mapping at index ${i}`,
//                     data: {
//                         product_id,
//                         variant_id
//                     }
//                 });
//             }
//         }


//         // Prepare Bulk Insert Values
//         const values = [];

//         const placeholders = products.map(() => "(?, ?, ?, ?)").join(", ");

//         products.forEach(({ product_id, variant_id }) => {

//             values.push(
//                 homePageId,
//                 subHomePageId,
//                 product_id,
//                 variant_id
//             );

//         });


//         // Bulk Insert
//         const [result] = await connection.execute(
//             `
//             INSERT INTO home_page_product
//             (
//                 home_page_id,
//                 sub_home_page_id,
//                 product_id,
//                 variant_id
//             )
//             VALUES ${placeholders}
//             `,
//             values
//         );


//         // Commit Transaction
//         await connection.commit();


//         return res.status(201).json({
//             success: true,
//             message: "Home page products created successfully",

//             data: {
//                 inserted_count: result.affectedRows,
//                 products: products.map((item, index) => ({
//                     product_id: item.product_id,
//                     variant_id: item.variant_id
//                 }))
//             }
//         });


//     } catch (error) {

//         if (connection) {
//             await connection.rollback();
//         }

//         console.error("Create Home Page Product Error:", error);

//         return res.status(500).json({
//             success: false,
//             message: "Internal server error",
//             error: error.message
//         });

//     } finally {

//         if (connection) {
//             connection.release();
//         }

//     }
// };

// UPDATE HOME PAGE PRODUCT



export const updateHomePageProduct = async (req, res) => {
    try {

        const { id } = req.query;

        const {
            home_page_id,
            sub_home_page_id,
            product_id,
            variant_id
        } = req.body;


        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page product ID"
            });
        }


        const ids = {
            home_page_id,
            sub_home_page_id,
            product_id,
            variant_id
        };


        for (const [key, value] of Object.entries(ids)) {

            if (
                value === undefined ||
                !Number.isInteger(Number(value)) ||
                Number(value) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: `${key} must be a valid positive integer`
                });
            }
        }


        // Check Existing Record
        const [existing] = await db.execute(
            `
            SELECT id
            FROM home_page_product
            WHERE id = ?
            `,
            [id]
        );


        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page product not found"
            });
        }


        // Validate Relationships
        const [validation] = await db.execute(
            `
            SELECT
                hp.id AS home_page_id,
                shp.id AS sub_home_page_id,
                p.id AS product_id,
                pv.id AS variant_id

            FROM home_page AS hp

            INNER JOIN sub_home_page AS shp
                ON shp.home_page_id = hp.id

            INNER JOIN product AS p
                ON p.id = ?

            INNER JOIN product_variant AS pv
                ON pv.product_id = p.id

            WHERE
                hp.id = ?
                AND shp.id = ?
                AND pv.id = ?
            `,
            [
                product_id,
                home_page_id,
                sub_home_page_id,
                variant_id
            ]
        );


        if (validation.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page, sub home page, product or variant mapping"
            });
        }


        const [result] = await db.execute(
            `
            UPDATE home_page_product

            SET
                home_page_id = ?,
                sub_home_page_id = ?,
                product_id = ?,
                variant_id = ?

            WHERE id = ?
            `,
            [
                home_page_id,
                sub_home_page_id,
                product_id,
                variant_id,
                id
            ]
        );


        return res.status(200).json({
            success: true,
            message: "Home page product updated successfully"
        });

    } catch (error) {

        console.error("Update Home Page Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// DELETE HOME PAGE PRODUCT
export const deleteHomePageProduct = async (req, res) => {
    try {

        const { id } = req.query;


        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page product ID"
            });
        }


        const [result] = await db.execute(
            `
            DELETE FROM home_page_product
            WHERE id = ?
            `,
            [id]
        );


        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page product not found"
            });
        }


        return res.status(200).json({
            success: true,
            message: "Home page product deleted successfully"
        });

    } catch (error) {

        console.error("Delete Home Page Product Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};




// JSON PARSER
const parseJson = (value, fallback) => {
    if (value === null || value === undefined) {
        return fallback;
    }

    if (typeof value === "object") {
        return value;
    }

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};


// GET ALL HOME PAGE PRODUCTS - PUBLIC
export const getAllHomePageProducts = async (req, res) => {
    try {

        const { home_page_id, sub_home_page_id } = req.query;
        console.log('====================================');
        console.log(home_page_id);
        console.log(sub_home_page_id);
        console.log('====================================');

        const params = [];
        const conditions = [];


        // HOME PAGE FILTER
        if (home_page_id !== undefined) {

            if (
                !Number.isSafeInteger(Number(home_page_id)) ||
                Number(home_page_id) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid home_page_id"
                });
            }

            conditions.push("hpp.home_page_id = ?");
            params.push(Number(home_page_id));
        }


        // SUB HOME PAGE FILTER
        if (sub_home_page_id !== undefined) {

            if (
                !Number.isSafeInteger(Number(sub_home_page_id)) ||
                Number(sub_home_page_id) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid sub_home_page_id"
                });
            }

            conditions.push("hpp.sub_home_page_id = ?");
            params.push(Number(sub_home_page_id));
        }


        // SQL QUERY
        const query = `
            SELECT

                -- HOME PAGE
                hp.id AS home_page_id,
                hp.heading,

                -- SUB HOME PAGE
                shp.id AS sub_home_page_id,
                shp.sub_heading,
                shp.image_url AS sub_home_page_image,

                -- HOME PAGE PRODUCT
                hpp.id AS home_page_product_id,
                hpp.created_at AS product_added_at,

                -- PRODUCT
                p.id AS product_id,
                p.product_name,

                -- CATEGORY
                c.id AS category_id,
                c.category_name,

                -- SUB CATEGORY
                sc.id AS sub_category_id,
                sc.sub_category_name,

                -- VARIANT
                pv.id AS variant_id,
                pv.description AS variant_description,
                pv.SKU,
                pv.attributes,
                pv.stock AS variant_stock,

                -- VARIANT IMAGES
                (
                    SELECT JSON_ARRAYAGG(vi.image)
                    FROM variant_image AS vi
                    WHERE vi.product_variant_id = pv.id
                ) AS variant_images,

                -- VARIANT PRICES
                (
                    SELECT JSON_ARRAYAGG(
                        JSON_OBJECT(
                            'id', vp.id,
                            'country_name', vp.country_name,
                            'selling_price', vp.selling_price,
                            'mrp_price', vp.mrp_price,
                            'discount', vp.discount
                        )
                    )
                    FROM variant_price AS vp
                    WHERE vp.product_variant_id = pv.id
                ) AS variant_prices,

                hpp.updated_at AS product_updated_at

            FROM home_page_product AS hpp

            INNER JOIN home_page AS hp
                ON hp.id = hpp.home_page_id

            INNER JOIN sub_home_page AS shp
                ON shp.id = hpp.sub_home_page_id
                AND shp.home_page_id = hp.id

            INNER JOIN product AS p
                ON p.id = hpp.product_id

            INNER JOIN product_variant AS pv
                ON pv.id = hpp.variant_id
                AND pv.product_id = p.id

            LEFT JOIN category AS c
                ON c.id = p.category_id

            LEFT JOIN sub_category AS sc
                ON sc.id = p.sub_category_id

            ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}

            ORDER BY
                hp.id DESC,
                shp.id DESC,
                hpp.created_at DESC
        `;


        const [result] = await db.execute(query, params);


        // GROUP HOME PAGE AND SUB HOME PAGE
        const homePageMap = new Map();


        for (const row of result) {

            // CHECK HOME PAGE
            if (!homePageMap.has(row.home_page_id)) {

                homePageMap.set(row.home_page_id, {

                    home_page_id: row.home_page_id,

                    heading: row.heading,

                    sub_home_pages: [],

                    subHomePageMap: new Map()

                });

            }


            const homePage = homePageMap.get(row.home_page_id);


            // CHECK SUB HOME PAGE
            if (!homePage.subHomePageMap.has(row.sub_home_page_id)) {

                const subHomePage = {

                    sub_home_page_id: row.sub_home_page_id,

                    sub_heading: row.sub_heading,

                    image_url: row.sub_home_page_image,

                    total_products: 0,

                    products: []

                };


                homePage.sub_home_pages.push(subHomePage);

                homePage.subHomePageMap.set(
                    row.sub_home_page_id,
                    subHomePage
                );

            }


            const subHomePage = homePage.subHomePageMap.get(
                row.sub_home_page_id
            );


            // ADD PRODUCT
            subHomePage.products.push({

                home_page_product_id: row.home_page_product_id,

                product_id: row.product_id,

                product_name: row.product_name,

                category: {

                    id: row.category_id,

                    category_name: row.category_name

                },

                sub_category: {

                    id: row.sub_category_id,

                    sub_category_name: row.sub_category_name

                },

                variant: {

                    id: row.variant_id,

                    description: row.variant_description,

                    SKU: row.SKU,

                    attributes: parseJson(row.attributes, {}),

                    stock: row.variant_stock,

                    images: parseJson(row.variant_images, []),

                    prices: parseJson(row.variant_prices, [])

                },

                created_at: row.product_added_at,

                updated_at: row.product_updated_at

            });


            subHomePage.total_products++;

        }


        // CONVERT MAP INTO ARRAY
        const products = Array.from(homePageMap.values()).map(
            (homePage) => {

                const { subHomePageMap, ...formattedHomePage } = homePage;

                return formattedHomePage;

            }
        );


        return res.status(200).json({

            success: true,

            message: "Home page products fetched successfully",

            total: products.length,

            data: products

        });


    } catch (error) {

        console.error("Get All Home Page Products Error:", error);

        return res.status(500).json({

            success: false,

            message: "Internal server error",

            error: error.message

        });

    }
};