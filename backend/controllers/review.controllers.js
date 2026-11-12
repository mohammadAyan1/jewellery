import db from "../config/db.js";


// ==========================================
// GET ALL REVIEWS FOR ADMIN
// ==========================================

export const getAllReviewsForAdmin = async (req, res) => {

    try {

        // 1. Fetch all reviews with user, order, product and variant details


        const { status } = req.params

        const [reviews] = await db.execute(

            `SELECT

                -- REVIEW DETAILS
                r.id AS review_id,
                r.user_id,
                r.order_id,
                r.order_item_id,
                r.star,
                r.caption,
                r.created_at AS review_created_at,
                r.updated_at AS review_updated_at,

                -- USER DETAILS
                u.name AS user_name,
                u.email AS user_email,
                u.phone AS user_phone,
                u.country_code AS user_country_code,
                u.image_url AS user_image_url,

                -- ORDER DETAILS
                o.created_at AS order_created_at,
                o.updated_at AS order_updated_at,
                o.subtotal,
                o.coupon_discount AS order_coupon_discount,
                o.reward_discount AS order_reward_discount,
                o.total_amount AS order_total_amount,
                o.payment_method,
                o.order_type,
                o.payment_status,
                o.order_status,

                -- ORDER ITEM DETAILS
                oi.product_name AS order_product_name,
                oi.variant_description,
                oi.product_variant_id,
                oi.product_variant_price_id,
                oi.selling_price AS order_selling_price,
                oi.mrp_price AS order_mrp_price,
                oi.discount AS order_discount,
                oi.country_name AS order_country_name,
                oi.quantity AS order_quantity,
                oi.total_amount AS order_item_total_amount,
                oi.coupon_discount AS item_coupon_discount,
                oi.reward_discount AS item_reward_discount,

                -- PRODUCT DETAILS
                p.id AS product_id,
                p.product_name,

                -- VARIANT DETAILS
                pv.id AS variant_id,
                pv.description AS variant_description_details,
                pv.SKU AS variant_sku,
                pv.attributes AS variant_attributes,
                pv.stock AS variant_stock,

                -- VARIANT PRICE DETAILS
                vp.id AS variant_price_id,
                vp.country_name AS variant_country_name,
                vp.selling_price AS variant_selling_price,
                vp.mrp_price AS variant_mrp_price,
                vp.discount AS variant_discount

            FROM review AS r

            INNER JOIN users AS u
                ON u.id = r.user_id

            INNER JOIN orders AS o
                ON o.id = r.order_id

            INNER JOIN order_item AS oi
                ON oi.id = r.order_item_id
                AND oi.order_id = r.order_id

            LEFT JOIN product_variant AS pv
                ON pv.id = oi.product_variant_id

            LEFT JOIN product AS p
                ON p.id = pv.product_id

            LEFT JOIN variant_price AS vp
                ON vp.id = oi.product_variant_price_id
                AND vp.product_variant_id = oi.product_variant_id

            WHERE r.status = ${status}

            ORDER BY r.created_at DESC, r.id DESC`

        );


        if (reviews.length === 0) {

            return res.status(200).json({
                success: true,
                message: "No reviews found",
                totalReviews: 0,
                data: []
            });

        }


        // 2. Collect review IDs and variant IDs

        const reviewIds = [
            ...new Set(reviews.map(item => item.review_id))
        ];

        const variantIds = [
            ...new Set(
                reviews
                    .map(item => item.variant_id)
                    .filter(id => id !== null)
            )
        ];


        // 3. Fetch all review images

        let reviewImages = [];

        if (reviewIds.length > 0) {

            const placeholders = reviewIds.map(() => "?").join(",");

            const [images] = await db.execute(

                `SELECT
                    id,
                    review_id,
                    image_url,
                    created_at

                 FROM review_images

                 WHERE review_id IN (${placeholders})

                 ORDER BY id ASC`,

                reviewIds

            );

            reviewImages = images;

        }


        // 4. Fetch all product variant images

        let variantImages = [];

        if (variantIds.length > 0) {

            const placeholders = variantIds.map(() => "?").join(",");

            const [images] = await db.execute(

                `SELECT
                    id,
                    product_variant_id,
                    image,
                    created_at

                 FROM variant_image

                 WHERE product_variant_id IN (${placeholders})

                 ORDER BY id ASC`,

                variantIds

            );

            variantImages = images;

        }


        // 5. Group review images by review ID

        const reviewImagesMap = new Map();

        for (const image of reviewImages) {

            if (!reviewImagesMap.has(image.review_id)) {
                reviewImagesMap.set(image.review_id, []);
            }

            reviewImagesMap.get(image.review_id).push({
                id: image.id,
                image_url: image.image_url,
                created_at: image.created_at
            });

        }


        // 6. Group variant images by variant ID

        const variantImagesMap = new Map();

        for (const image of variantImages) {

            if (!variantImagesMap.has(image.product_variant_id)) {
                variantImagesMap.set(image.product_variant_id, []);
            }

            variantImagesMap.get(image.product_variant_id).push({
                id: image.id,
                image: image.image,
                created_at: image.created_at
            });

        }


        // 7. Prepare final response

        const data = reviews.map(review => {

            return {

                // REVIEW DETAILS
                id: review.review_id,
                star: review.star,
                caption: review.caption,

                created_at: review.review_created_at,
                updated_at: review.review_updated_at,


                // USER DETAILS
                user: {
                    id: review.user_id,
                    name: review.user_name,
                    email: review.user_email,
                    phone: review.user_phone,
                    country_code: review.user_country_code,
                    image_url: review.user_image_url
                },


                // ORDER DETAILS
                order: {
                    id: review.order_id,
                    created_at: review.order_created_at,
                    updated_at: review.order_updated_at,

                    subtotal: review.subtotal,

                    coupon_discount: review.order_coupon_discount,
                    reward_discount: review.order_reward_discount,

                    total_amount: review.order_total_amount,

                    payment_method: review.payment_method,
                    order_type: review.order_type,
                    payment_status: review.payment_status,
                    order_status: review.order_status
                },


                // ORDER ITEM DETAILS
                orderItem: {

                    id: review.order_item_id,

                    product_name: review.order_product_name,
                    variant_description: review.variant_description,

                    product_variant_id: review.product_variant_id,

                    product_variant_price_id: review.product_variant_price_id,

                    selling_price: review.order_selling_price,
                    mrp_price: review.order_mrp_price,
                    discount: review.order_discount,

                    country_name: review.order_country_name,

                    quantity: review.order_quantity,

                    total_amount: review.order_item_total_amount,

                    coupon_discount: review.item_coupon_discount,
                    reward_discount: review.item_reward_discount

                },


                // PRODUCT DETAILS
                product: review.product_id ? {

                    id: review.product_id,
                    product_name: review.product_name

                } : null,


                // VARIANT DETAILS
                variant: review.variant_id ? {

                    id: review.variant_id,

                    description: review.variant_description_details,

                    sku: review.variant_sku,

                    attributes: review.variant_attributes,

                    stock: review.variant_stock,


                    // VARIANT PRICE DETAILS
                    price: review.variant_price_id ? {

                        id: review.variant_price_id,

                        country_name: review.variant_country_name,

                        selling_price: review.variant_selling_price,

                        mrp_price: review.variant_mrp_price,

                        discount: review.variant_discount

                    } : null,


                    // VARIANT IMAGES
                    images: variantImagesMap.get(review.variant_id) || []

                } : null,


                // REVIEW IMAGES
                images: reviewImagesMap.get(review.review_id) || []

            };

        });


        return res.status(200).json({

            success: true,

            message: "All reviews fetched successfully",

            totalReviews: data.length,

            data

        });


    } catch (error) {

        console.error("Get All Reviews Error:", error);

        return res.status(500).json({

            success: false,

            message: "Failed to fetch reviews",

            error: error.message

        });

    }

};




// ==========================================
// CREATE REVIEW BY USER
// ==========================================

export const createReview = async (req, res) => {

    let connection;

    try {

        const userId = req.user.id;

        const {
            order_id,
            order_item_id,
            star,
            caption,
            images = []
        } = req.body;


        // 1. Validation

        const orderId = Number(order_id);
        const orderItemId = Number(order_item_id);
        const rating = Number(star);

        if (
            !Number.isInteger(orderId) ||
            orderId <= 0 ||
            !Number.isInteger(orderItemId) ||
            orderItemId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid order_id and order_item_id are required"
            });
        }


        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {

            return res.status(400).json({
                success: false,
                message: "Star must be between 1 and 5"
            });

        }


        // Images validation

        if (!Array.isArray(images)) {

            return res.status(400).json({
                success: false,
                message: "Images must be an array"
            });

        }


        if (images.length > 5) {

            return res.status(400).json({
                success: false,
                message: "Maximum 5 images are allowed"
            });

        }


        if (
            images.some(
                image =>
                    typeof image !== "string" ||
                    !image.trim() ||
                    image.length > 500
            )
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid image URL"
            });

        }


        connection = await db.getConnection();

        await connection.beginTransaction();


        // 2. Check order belongs to logged-in user
        // and order must be delivered

        const [orders] = await connection.execute(

            `SELECT id, user_id, order_status
             FROM orders
             WHERE id = ?
             AND user_id = ?
             FOR UPDATE`,

            [orderId, userId]

        );


        if (orders.length === 0) {

            throw new Error("ORDER_NOT_FOUND");

        }


        if (orders[0].order_status !== "DELIVERED") {

            throw new Error("ORDER_NOT_DELIVERED");

        }


        // 3. Check order item belongs to this order

        const [orderItems] = await connection.execute(

            `SELECT id, order_id
             FROM order_item
             WHERE id = ?
             AND order_id = ?
             FOR UPDATE`,

            [orderItemId, orderId]

        );


        if (orderItems.length === 0) {

            throw new Error("ORDER_ITEM_NOT_FOUND");

        }


        // 4. Check duplicate review

        const [existingReview] = await connection.execute(

            `SELECT id
             FROM review
             WHERE user_id = ?
             AND order_item_id = ?
             LIMIT 1`,

            [userId, orderItemId]

        );


        if (existingReview.length > 0) {

            throw new Error("REVIEW_ALREADY_EXISTS");

        }


        // 5. Insert review

        const [reviewResult] = await connection.execute(

            `INSERT INTO review (
                user_id,
                order_id,
                order_item_id,
                star,
                caption
            )
            VALUES (?, ?, ?, ?, ?)`,

            [
                userId,
                orderId,
                orderItemId,
                rating,
                caption?.trim() || null
            ]

        );


        const reviewId = reviewResult.insertId;


        // 6. Insert multiple review images

        if (images.length > 0) {

            const imageValues = images.map(() => "(?, ?)").join(", ");

            const imageParams = [];

            for (const image of images) {

                imageParams.push(reviewId, image.trim());

            }


            await connection.execute(

                `INSERT INTO review_images (
                    review_id,
                    image_url
                )
                VALUES ${imageValues}`,

                imageParams

            );

        }


        // 7. Fetch created review

        const [createdReview] = await connection.execute(

            `SELECT *
             FROM review
             WHERE id = ?`,

            [reviewId]

        );


        const [createdImages] = await connection.execute(

            `SELECT id, review_id, image_url, created_at
             FROM review_images
             WHERE review_id = ?
             ORDER BY id ASC`,

            [reviewId]

        );


        await connection.commit();


        return res.status(201).json({

            success: true,

            message: "Review created successfully",

            data: {

                ...createdReview[0],

                images: createdImages

            }

        });


    } catch (error) {

        if (connection) {
            await connection.rollback().catch(() => { });
        }


        if (error.message === "ORDER_NOT_FOUND") {

            return res.status(404).json({
                success: false,
                message: "Order not found"
            });

        }


        if (error.message === "ORDER_NOT_DELIVERED") {

            return res.status(400).json({
                success: false,
                message: "You can review only delivered orders"
            });

        }


        if (error.message === "ORDER_ITEM_NOT_FOUND") {

            return res.status(404).json({
                success: false,
                message: "Order item not found in this order"
            });

        }


        if (error.message === "REVIEW_ALREADY_EXISTS" || error.code === "ER_DUP_ENTRY") {

            return res.status(409).json({
                success: false,
                message: "You have already reviewed this product"
            });

        }


        console.error("Create Review Error:", error);

        return res.status(500).json({

            success: false,

            message: "Failed to create review",

            error: error.message

        });

    } finally {

        if (connection) {
            connection.release();
        }

    }

};



// ==========================================
// GET MY REVIEWS
// ==========================================

export const getMyReviews = async (req, res) => {

    try {

        const userId = req.user.id;


        // 1. Fetch user reviews with product and order details

        const [reviews] = await db.execute(

            `SELECT

                -- REVIEW DETAILS
                r.id AS review_id,
                r.star,
                r.caption,
                r.created_at AS review_created_at,
                r.updated_at AS review_updated_at,

                -- ORDER DETAILS
                o.id AS order_id,
                o.payment_method,
                o.payment_status,
                o.order_status,
                o.order_type,
                o.total_amount AS order_total_amount,
                o.created_at AS order_created_at,

                -- ORDER ITEM DETAILS
                oi.id AS order_item_id,
                oi.product_name AS order_product_name,
                oi.variant_description,
                oi.product_variant_id,
                oi.product_variant_price_id,
                oi.selling_price,
                oi.mrp_price,
                oi.discount,
                oi.country_name,
                oi.quantity,
                oi.total_amount AS item_total_amount,

                -- PRODUCT DETAILS
                p.id AS product_id,
                p.product_name,

                -- VARIANT DETAILS
                pv.id AS variant_id,
                pv.description AS variant_description,
                pv.SKU AS variant_sku,
                pv.attributes AS variant_attributes,
                pv.stock AS variant_stock,

                -- VARIANT PRICE
                vp.id AS variant_price_id,
                vp.country_name AS variant_country_name,
                vp.selling_price AS variant_selling_price,
                vp.mrp_price AS variant_mrp_price,
                vp.discount AS variant_discount

            FROM review AS r

            INNER JOIN orders AS o
                ON o.id = r.order_id

            INNER JOIN order_item AS oi
                ON oi.id = r.order_item_id
                AND oi.order_id = r.order_id

            LEFT JOIN product_variant AS pv
                ON pv.id = oi.product_variant_id

            LEFT JOIN product AS p
                ON p.id = pv.product_id

            LEFT JOIN variant_price AS vp
                ON vp.id = oi.product_variant_price_id
                AND vp.product_variant_id = oi.product_variant_id

            WHERE r.user_id = ? AND r.status = TRUE

            ORDER BY r.created_at DESC, r.id DESC`,

            [userId]

        );


        if (reviews.length === 0) {

            return res.status(200).json({

                success: true,

                message: "You have not submitted any reviews yet",

                totalReviews: 0,

                data: []

            });

        }


        // 2. Collect IDs

        const reviewIds = [
            ...new Set(reviews.map(item => item.review_id))
        ];

        const variantIds = [
            ...new Set(
                reviews
                    .map(item => item.variant_id)
                    .filter(id => id !== null)
            )
        ];


        // 3. Fetch review images

        let reviewImages = [];

        if (reviewIds.length > 0) {

            const placeholders = reviewIds.map(() => "?").join(",");

            const [images] = await db.execute(

                `SELECT
                    id,
                    review_id,
                    image_url,
                    created_at

                 FROM review_images

                 WHERE review_id IN (${placeholders})

                 ORDER BY id ASC`,

                reviewIds

            );

            reviewImages = images;

        }


        // 4. Fetch variant images

        let variantImages = [];

        if (variantIds.length > 0) {

            const placeholders = variantIds.map(() => "?").join(",");

            const [images] = await db.execute(

                `SELECT
                    id,
                    product_variant_id,
                    image,
                    created_at

                 FROM variant_image

                 WHERE product_variant_id IN (${placeholders})

                 ORDER BY id ASC`,

                variantIds

            );

            variantImages = images;

        }


        // 5. Group review images

        const reviewImagesMap = new Map();

        for (const image of reviewImages) {

            if (!reviewImagesMap.has(image.review_id)) {
                reviewImagesMap.set(image.review_id, []);
            }

            reviewImagesMap.get(image.review_id).push({

                id: image.id,

                image_url: image.image_url,

                created_at: image.created_at

            });

        }


        // 6. Group variant images

        const variantImagesMap = new Map();

        for (const image of variantImages) {

            if (!variantImagesMap.has(image.product_variant_id)) {
                variantImagesMap.set(image.product_variant_id, []);
            }

            variantImagesMap.get(image.product_variant_id).push({

                id: image.id,

                image: image.image,

                created_at: image.created_at

            });

        }


        // 7. Prepare response

        const data = reviews.map(review => {

            return {

                id: review.review_id,

                star: review.star,

                caption: review.caption,

                created_at: review.review_created_at,

                updated_at: review.review_updated_at,


                // ORDER DETAILS

                order: {

                    id: review.order_id,

                    payment_method: review.payment_method,

                    payment_status: review.payment_status,

                    order_status: review.order_status,

                    order_type: review.order_type,

                    total_amount: review.order_total_amount,

                    created_at: review.order_created_at

                },


                // ORDER ITEM DETAILS

                orderItem: {

                    id: review.order_item_id,

                    product_name: review.order_product_name,

                    variant_description: review.variant_description,

                    product_variant_id: review.product_variant_id,

                    product_variant_price_id: review.product_variant_price_id,

                    selling_price: review.selling_price,

                    mrp_price: review.mrp_price,

                    discount: review.discount,

                    country_name: review.country_name,

                    quantity: review.quantity,

                    total_amount: review.item_total_amount

                },


                // PRODUCT DETAILS

                product: review.product_id ? {

                    id: review.product_id,

                    product_name: review.product_name

                } : null,


                // VARIANT DETAILS

                variant: review.variant_id ? {

                    id: review.variant_id,

                    description: review.variant_description,

                    sku: review.variant_sku,

                    attributes: review.variant_attributes,

                    stock: review.variant_stock,


                    // PRICE DETAILS

                    price: review.variant_price_id ? {

                        id: review.variant_price_id,

                        country_name: review.variant_country_name,

                        selling_price: review.variant_selling_price,

                        mrp_price: review.variant_mrp_price,

                        discount: review.variant_discount

                    } : null,


                    // VARIANT IMAGES

                    images: variantImagesMap.get(review.variant_id) || []

                } : null,


                // REVIEW IMAGES

                images: reviewImagesMap.get(review.review_id) || []

            };

        });


        return res.status(200).json({

            success: true,

            message: "Your reviews fetched successfully",

            totalReviews: data.length,

            data

        });


    } catch (error) {

        console.error("Get My Reviews Error:", error);

        return res.status(500).json({

            success: false,

            message: "Failed to fetch your reviews",

            error: error.message

        });

    }

};




// ==========================================
// TOOGLE REVIEWS
// ==========================================

export const toogleReviews = async (req, res) => {

    try {

        const { reviewId } = req.params
        console.log(reviewId);



        // 1. Fetch user reviews with product and order details

        const [reviews] = await db.execute(
            `SELECT status
            FROM review 
            WHERE id = ?`,
            [reviewId]
        );


        if (reviews.length === 0) {
            return res.status(200).json({
                success: true,
                message: "Not Found Any Review",
            });

        }


        let flag

        if (reviews[0].status == 1) {
            flag = 0
        } else {
            flag = 1
        }



        const [toogleStatus] = await db.execute(`UPDATE review SET status=? WHERE id =?`, [flag, reviewId])
        console.log(toogleStatus);

        if (toogleStatus.affectedRows !== 1) {
            throw new Error("review status update failed.");
        }


        return res.status(200).json({
            success: true,
            message: "Your reviews toogle successfully",
        });


    } catch (error) {

        console.error("toogle Reviews Error:", error);

        return res.status(500).json({

            success: false,

            message: "Failed to toogle your reviews",

            error: error.message

        });

    }

};