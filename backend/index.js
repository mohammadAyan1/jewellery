import "dotenv/config";

import express from "express";
import path from "path";
import cookieParser from "cookie-parser";
import cors from "cors";
import multer from "multer";
import swaggerUi from "swagger-ui-express";
// db connection
import db from "./config/db.js";
// routes import
import userRoutes from "./routes/users.routes.js";
import categoryRoutes from "./routes/categorys.routes.js";
import subCategoryRoutes from "./routes/sub_categorys.routes.js";
import productRoutes from "./routes/products.routes.js";
import cartRoutes from "./routes/carts.routes.js";
// swagger set up
import { getSwaggerSpec } from "./config/swagger.js";
// multer
import orderRoutes from "./routes/orders.routes.js";
import couponRoutes from "./routes/coupons.routes.js";
import rewardRoutes from "./routes/rewards.routes.js";
import { addColumn, modifyColumn } from "./utils/manageColumns.js";
import paymentRoutes from "./routes/payment.routes.js";
// import requiredAuth from "./middlewares/auth.js";
import addressRoutes from "./routes/address.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import userRoutesRoutes from "./routes/user.routes.js";
import adminUsageRoutes from "./routes/adminUsage.routes.js";
import adminDashboardRoutes from "./routes/adminDashboard.routes.js";
import productStockRoutes from "./routes/productStock.routes.js";
import homePageRoutes from "./routes/homePage.routes.js";
import subHomePageRoutes from "./routes/subHomePage.routes.js";
import homePageProductRoutes from "./routes/homePageProduct.routes.js";
import adminReportsRoutes from "./routes/Adminreports.routes.js";
import recommendedProductRoutes from "./routes/recommended.routes.js";

const app = express();

const PORT = process.env.PORT || 3000;


// ========================================
// MIDDLEWARES
// ========================================

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);

app.use(cookieParser());

app.use(
    cors({
        origin: [process.env.CLIENT_URL || "http://localhost:5173", "http://localhost:3001", "https://jewelry-chi-silk.vercel.app", "https://admin-jewellery.vercel.app", "https://jewelerry.netlify.app", "https://admin-nursery.vercel.app", "https://shubham-nursery.onrender.com"],
        credentials: true
    })
);


// ========================================
// SWAGGER DOCUMENTATION
// ========================================

app.get("/api-docs.json", (req, res) => {
    res.json(getSwaggerSpec());
});

app.use(
    "/api-docs",
    swaggerUi.serve,
    (req, res, next) => swaggerUi.setup(getSwaggerSpec())(req, res, next)
);


// ========================================
// STATIC UPLOADS
// ========================================

const uploadsDirectory = path.resolve(
    process.cwd(),
    "uploads"
);

app.use(
    "/uploads",
    express.static(uploadsDirectory)
);


// ========================================
// API ROUTES
// ========================================

// USER
app.use("/api/auth", userRoutes);

// CATEGORY
app.use("/api/category", categoryRoutes);

// SUBCATEGORY
app.use("/api/sub_category", subCategoryRoutes);

// PRODUCT
app.use("/api/products", productRoutes);

// CART
app.use("/api/cart", cartRoutes)

// REWARD
app.use("/api/reward", rewardRoutes)

// COUPON
app.use("/api/coupon", couponRoutes)

// ORDER
app.use("/api/order", orderRoutes)

// PAYMENTS
app.use("/api/payment", paymentRoutes)

// address
app.use("/api/address", addressRoutes);

// review
app.use("/api/review", reviewRoutes);

// auth me
app.use("/api/user", userRoutesRoutes);

// reward usage
app.use("/api/admin", adminUsageRoutes);

// admin dashboard 
app.use("/api/admin", adminDashboardRoutes);

// product record
app.use("/api/admin/product-stock", productStockRoutes);

// home page 
app.use("/api/home-page", homePageRoutes);

//sub home page 
app.use("/api/sub-home-page", subHomePageRoutes);

// product home page 
app.use("/api/home-page-product", homePageProductRoutes);


app.use("/api/admin_product_report", adminReportsRoutes);

app.use("/api/recommended-product", recommendedProductRoutes)

// ========================================
// ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {

    if (err instanceof multer.MulterError) {
        return res.status(
            err.code === "LIMIT_FILE_SIZE"
                ? 413
                : 400
        ).json({
            success: false,
            message: err.message,
            code: err.code
        });
    }

    return res.status(500).json({
        success: false,

        message:
            err.message ||
            "Something went wrong"
    });
});


// ========================================
// START SERVERs
// ========================================

async function startServer() {
    try {
        // user table
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(150) UNIQUE NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                image_url VARCHAR(500),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                role ENUM('USER','ADMIN','VENDOR') NOT NULL DEFAULT 'USER',
                is_deactive BOOLEAN NOT NULL DEFAULT FALSE,
                otp_expiry DATETIME,
                password VARCHAR(250) NOT NULL,
                otp VARCHAR(6),
                otp_verify BOOLEAN NOT NULL DEFAULT FALSE,
                country_code VARCHAR(5) NOT NULL DEFAULT '+91',
                phone VARCHAR(10)
            )
        `);

        // recommended table
        // Recommended Product Table
        await db.query(`
    CREATE TABLE IF NOT EXISTS recommended_product (
        id INT AUTO_INCREMENT PRIMARY KEY,

        parent_product_id INT NOT NULL,

        recommended_product_id INT NOT NULL,

        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP,

        CONSTRAINT fk_recommended_parent_product
            FOREIGN KEY (parent_product_id)
            REFERENCES product(id)
            ON DELETE CASCADE,

        CONSTRAINT fk_recommended_product
            FOREIGN KEY (recommended_product_id)
            REFERENCES product(id)
            ON DELETE CASCADE,

        CONSTRAINT unique_recommended_product
            UNIQUE (parent_product_id, recommended_product_id),

        CONSTRAINT chk_recommended_product
            CHECK (parent_product_id != recommended_product_id)
    )
`);

        // category table
        await db.query(`
            CREATE TABLE IF NOT EXISTS category (
            id INT AUTO_INCREMENT PRIMARY KEY,
            category_name VARCHAR(100) NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )`);

        // sub category table
        await db.query(`
            CREATE TABLE IF NOT EXISTS sub_category(
            id INT AUTO_INCREMENT PRIMARY KEY,
            category_id INT NOT NULL,
            sub_category_name VARCHAR(100) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (category_id)
                REFERENCES category(id)
                ON DELETE CASCADE,
            UNIQUE (category_id,sub_category_name)
            )
            `);

        // product table
        await db.query(`
            CREATE TABLE IF NOT EXISTS product (
                id INT AUTO_INCREMENT PRIMARY KEY,
                product_name VARCHAR(100) NOT NULL,
                category_id INT NOT NULL,
                sub_category_id INT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

                FOREIGN KEY (category_id)
                    REFERENCES category(id)
                    ON DELETE CASCADE,
                
                FOREIGN KEY (sub_category_id)
                    REFERENCES sub_category(id)
                    ON DELETE CASCADE
            )
        `);

        // variant table
        await db.query(`
            CREATE TABLE IF NOT EXISTS product_variant(
            id INT AUTO_INCREMENT PRIMARY KEY,
            description TEXT,
            SKU VARCHAR(100) NOT NULL,
            attributes JSON NULL,
            product_id INT NOT NULL,
            stock DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id)
                REFERENCES product(id)
                ON DELETE CASCADE
            )
            `);

        // variant image table
        await db.query(`
            CREATE TABLE IF NOT EXISTS variant_image(
            id INT AUTO_INCREMENT PRIMARY KEY,
            image TEXT,
            product_variant_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (product_variant_id)
                REFERENCES product_variant(id)
                ON DELETE CASCADE
            )
            `);

        // variant price table
        await db.query(`
            CREATE TABLE IF NOT EXISTS variant_price(
            id INT AUTO_INCREMENT PRIMARY KEY,
            country_name VARCHAR(250) NOT NULL,
            selling_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            mrp_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            discount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            product_variant_id INT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(product_variant_id)
                REFERENCES product_variant(id)
                ON DELETE CASCADE
            )    
            `);

        // cart table
        await db.query(`
            CREATE TABLE IF NOT EXISTS cart (
                id INT AUTO_INCREMENT PRIMARY KEY,

                user_id INT DEFAULT NULL,
                guest_id VARCHAR(36) DEFAULT NULL,

                status ENUM('ACTIVE', 'CONVERTED', 'ABANDONED')
                    NOT NULL DEFAULT 'ACTIVE',

                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,

                CONSTRAINT fk_cart_user
                    FOREIGN KEY (user_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE,

                CONSTRAINT chk_cart_owner
                    CHECK (
                    (user_id IS NOT NULL AND guest_id IS NULL)
                    OR
                    (user_id IS NULL AND guest_id IS NOT NULL)
                        ),

                INDEX idx_cart_guest (guest_id),
                INDEX idx_cart_user_status (user_id, status)
        )`);

        // cart item table
        await db.query(
            `
            CREATE TABLE IF NOT EXISTS cart_items (
            id INT AUTO_INCREMENT PRIMARY KEY,

            cart_id INT NOT NULL,

            product_variant_price_id INT NOT NULL,

            quantity DECIMAL(10,2) NOT NULL DEFAULT 1.00,

            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,

            CONSTRAINT fk_cart_items_cart
                FOREIGN KEY (cart_id)
                REFERENCES cart(id)
                ON DELETE CASCADE,

            CONSTRAINT fk_cart_items_variant_price
                FOREIGN KEY (product_variant_price_id)
                REFERENCES variant_price(id)
                ON DELETE CASCADE,

            CONSTRAINT uq_cart_product_price
                UNIQUE (cart_id, product_variant_price_id),

            CONSTRAINT chk_cart_item_quantity
                CHECK (quantity > 0)
)
            `
        );

        // coupoun table
        await db.query(

            `
    CREATE TABLE IF NOT EXISTS coupons(
            id INT AUTO_INCREMENT PRIMARY KEY,
            coupon_code VARCHAR(50) UNIQUE NOT NULL,
            discount_type ENUM('PERCENTAGE', 'FLAT','UP TO') NOT NULL,
            discount_value DECIMAL(10, 2) NOT NULL,
            apply_type ENUM(
                'PRODUCT',
                'VARIANT',
                'CATEGORY',
                'SUBCATEGORY',
                'ALL'
            ) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )

        `);

        await db.query(
            `

    CREATE TABLE IF NOT EXISTS coupon_products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    product_id INT NOT NULL,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES product(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_coupon_product (coupon_id, product_id)
)
    `
        );

        await db.query(`
            CREATE TABLE IF NOT EXISTS coupon_variants (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    variant_id INT NOT NULL,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id)
        ON DELETE CASCADE,

    FOREIGN KEY (variant_id)
        REFERENCES product_variant(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_coupon_variant (coupon_id, variant_id)
)
            `);

        await db.query(
            `
            CREATE TABLE IF NOT EXISTS coupon_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    category_id INT NOT NULL,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id)
        ON DELETE CASCADE,

    FOREIGN KEY (category_id)
        REFERENCES category(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_coupon_category (coupon_id, category_id)
)
            `
        );

        await db.query(
            `
            CREATE TABLE IF NOT EXISTS coupon_subcategories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    subcategory_id INT NOT NULL,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id)
        ON DELETE CASCADE,

    FOREIGN KEY (subcategory_id)
        REFERENCES sub_category(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_coupon_subcategory (
        coupon_id,
        subcategory_id
    )
)

            `
        );

        // reward table
        await db.query(

            `
    CREATE TABLE IF NOT EXISTS rewards(
            id INT AUTO_INCREMENT PRIMARY KEY,
            rewards_code VARCHAR(50) UNIQUE NOT NULL,
            user_id INT NOT NULL,
            discount_type ENUM('PERCENTAGE', 'FLAT','UP TO') NOT NULL,
            discount_value DECIMAL(10, 2) NOT NULL,
            apply_type ENUM(
                'PRODUCT',
                'VARIANT',
                'CATEGORY',
                'SUBCATEGORY',
                'ALL'
            ) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id)
                REFERENCES users(id)
                ON DELETE CASCADE
        )

        `);

        await db.query(
            `

    CREATE TABLE IF NOT EXISTS reward_products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reward_id INT NOT NULL,
    product_id INT NOT NULL,

    FOREIGN KEY (reward_id)
        REFERENCES rewards(id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES product(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_reward_product (reward_id, product_id)
)
    `
        );

        await db.query(`
            CREATE TABLE IF NOT EXISTS reward_variants (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reward_id INT NOT NULL,
    variant_id INT NOT NULL,

    FOREIGN KEY (reward_id)
        REFERENCES rewards(id)
        ON DELETE CASCADE,

    FOREIGN KEY (variant_id)
        REFERENCES product_variant(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_reward_variant (reward_id, variant_id)
)
            `);

        await db.query(
            `
            CREATE TABLE IF NOT EXISTS reward_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reward_id INT NOT NULL,
    category_id INT NOT NULL,

    FOREIGN KEY (reward_id)
        REFERENCES rewards(id)
        ON DELETE CASCADE,

    FOREIGN KEY (category_id)
        REFERENCES category(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_reward_category (reward_id, category_id)
)
            `
        );

        await db.query(
            `
            CREATE TABLE IF NOT EXISTS reward_subcategories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reward_id INT NOT NULL,
    subcategory_id INT NOT NULL,

    FOREIGN KEY (reward_id)
        REFERENCES rewards(id)
        ON DELETE CASCADE,

    FOREIGN KEY (subcategory_id)
        REFERENCES sub_category(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_reward_subcategory (
        reward_id,
        subcategory_id
    )
)

            `
        );

        // order table
        await db.query(`
    CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        rewards_id INT NULL,
        coupons_id INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE,

        FOREIGN KEY (rewards_id)
            REFERENCES rewards(id)
            ON DELETE SET NULL,

        FOREIGN KEY (coupons_id)
            REFERENCES coupons(id)
            ON DELETE SET NULL
        )`);

        // order item table
        await db.query(`
    CREATE TABLE IF NOT EXISTS order_item (
        id INT AUTO_INCREMENT PRIMARY KEY,
        product_name VARCHAR(250) NOT NULL,
        variant_description TEXT NOT NULL,
        product_variant_id INT NOT NULL,
        product_variant_price_id INT NOT NULL,
        selling_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        mrp_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        discount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        country_name VARCHAR(250) NOT NULL,
        quantity DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP,
        order_id INT NOT NULL,

        FOREIGN KEY (order_id)
            REFERENCES orders(id)
            ON DELETE CASCADE,

        FOREIGN KEY (product_variant_id)
            REFERENCES product_variant(id)
            ON DELETE CASCADE,

        FOREIGN KEY (product_variant_price_id)
            REFERENCES variant_price(id)
            ON DELETE CASCADE
    )
        `);

        // payment table
        await db.query(`
           CREATE TABLE IF NOT EXISTS payments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    order_id BIGINT NOT NULL,

    merchant_order_id VARCHAR(100) NOT NULL UNIQUE,

    amount BIGINT NOT NULL,

    transaction_id VARCHAR(150),

    payment_status ENUM(
        'PENDING',
        'SUCCESS',
        'FAILED'
    ) DEFAULT 'PENDING',

    payment_source ENUM(
        'WEBSITE',
        'MOBILE_APP'
    ) NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_order_id (order_id)
) 
        `);



        // Order status
        await db.query(`
            CREATE TABLE IF NOT EXISTS order_status(
            id INT AUTO_INCREMENT PRIMARY KEY,
            order_id INT NOT NULL,
            order_status ENUM(
            'PENDING',
            'CONFIRMED',
            'PROCESSING',
            'SHIPPED',
            'DELIVERED',
            'CANCELLED',
            'RETURN'
            ) NOT NULL,
            create_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (order_id)
                REFERENCES orders(id)
                ON DELETE CASCADE
            )`);




        // review table
        await db.execute(
            `
CREATE TABLE IF NOT EXISTS review (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    order_id INT NOT NULL,
    order_item_id INT NOT NULL,
    star TINYINT UNSIGNED NOT NULL,
    caption TEXT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_review_star
        CHECK (star BETWEEN 1 AND 5),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE CASCADE,

    FOREIGN KEY (order_item_id)
        REFERENCES order_item(id)
        ON DELETE CASCADE,

    UNIQUE KEY unique_user_order_item (user_id, order_item_id)
)            
            `
        );

        // review images
        await db.execute(

            `
            CREATE TABLE IF NOT EXISTS review_images (
    id INT AUTO_INCREMENT PRIMARY KEY,

    review_id INT NOT NULL,

    image_url VARCHAR(500) NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (review_id)
        REFERENCES review(id)
        ON DELETE CASCADE,

    INDEX idx_review_id (review_id)
)
            
            `
        );

        // product record
        await db.execute(
            `CREATE TABLE IF NOT EXISTS product_record(
                id INT AUTO_INCREMENT PRIMARY KEY,
                product_id INT NOT NULL,
                variant_id INT NOT NULL,
                variant_price_id INT NOT NULL,
                selling_price DECIMAL(10,2) DEFAULT(0.00),
                mrp_price DECIMAL(10,2) DEFAULT(0.00),
                discount DECIMAL(10,2) DEFAULT(0.00),
                stock DECIMAL(10,2) DEFAULT(0.00),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,

                FOREIGN KEY(product_id)
                    REFERENCES product(id)
                    ON DELETE CASCADE,

                
                FOREIGN KEY(variant_id)
                    REFERENCES product_variant(id)
                    ON DELETE CASCADE,

                FOREIGN KEY(variant_price_id)
                    REFERENCES variant_price(id)
                    ON DELETE CASCADE

                    
            )`
        );

        await db.execute(
            `CREATE TABLE IF NOT EXISTS home_page(
            id INT AUTO_INCREMENT PRIMARY KEY,
            heading VARCHAR(250),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP
            )`
        );

        await db.execute(
            `CREATE TABLE IF NOT EXISTS sub_home_page(
            id INT AUTO_INCREMENT PRIMARY KEY,
            home_page_id INT NOT NULL,
            sub_heading VARCHAR(250),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,

            FOREIGN KEY (home_page_id)
                REFERENCES home_page(id)
                ON DELETE CASCADE
            )`
        );

        await db.execute(
            `CREATE TABLE IF NOT EXISTS home_page_product(
            id INT AUTO_INCREMENT PRIMARY KEY,
            home_page_id INT NOT NULL,
            sub_home_page_id INT NOT NULL,
            product_id INT NOT NULL,
            variant_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,

            FOREIGN KEY (home_page_id)
                REFERENCES home_page(id)
                ON DELETE CASCADE,

            FOREIGN KEY (sub_home_page_id)
                REFERENCES sub_home_page(id)
                ON DELETE CASCADE,
            
            FOREIGN KEY (product_id)
                REFERENCES product(id)
                ON DELETE CASCADE,
            
            FOREIGN KEY (variant_id)
                REFERENCES product_variant(id)
                ON DELETE CASCADE

            )`
        );


        // Address table
        await db.query(`
            CREATE TABLE IF NOT EXISTS address(
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            is_default BOOLEAN NOT NULL DEFAULT FALSE,
            country_code VARCHAR(10),
            phone DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            pin_code DECIMAL(6,2) NOT NULL DEFAULT 0.00,
            city VARCHAR(250),
            state VARCHAR(250),
            country VARCHAR(250),
            create_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id)
                REFERENCES users(id)
                ON DELETE CASCADE
            )`);



        await addColumn(
            "orders",
            "subtotal",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "orders",
            "coupon_discount",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "orders",
            "reward_discount",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "orders",
            "total_amount",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "orders",
            "payment_method",
            "ENUM('COD','ONLINE') NOT NULL DEFAULT 'COD'"
        );

        await addColumn(
            "order_item",
            "coupon_discount",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "order_item",
            "reward_discount",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "coupons",
            "expiry_date",
            "DATETIME NULL"
        );

        await addColumn(
            "coupons",
            "max_discount",
            "DECIMAL(10,2) NOT NULL DEFAULT 0"
        );

        await addColumn(
            "rewards",
            "is_used",
            "BOOLEAN NOT NULL DEFAULT FALSE"
        );

        await addColumn(
            "rewards",
            "max_discount",
            "DECIMAL(10,2) NULL"
        );

        await addColumn(
            "orders",
            "payment_status",
            `ENUM('UNPAID',
            'PENDING',
            'PAID',
            'FAILED',
            'REFUNDED')DEFAULT 'UNPAID' AFTER payment_method`
        );


        await addColumn(
            "orders",
            "order_status",
            `ENUM('PENDING',
            'CONFIRMED',
            'PROCESSING',
            'SHIPPED',
            'DELIVERED',
            'CANCELLED'
            )DEFAULT 'PENDING' AFTER payment_status`
        );

        await addColumn(
            "orders",
            "order_type",
            `ENUM('CART','BUY_NOW') NOT NULL DEFAULT 'CART' AFTER payment_method`
        );

        await addColumn(
            "order_status",
            "order_item_id",
            "INT NULL DEFAULT NULL"
        );

        await addColumn(
            "order_item", //table
            "order_item_status",//column
            `ENUM(
            'PENDING',
            'CONFIRMED',
            'PROCESSING',
            'SHIPPED',
            'DELIVERED',
            'CANCELLED',
            'RETURN_REQUEST',
            'RETURN_ACCEPT',
            'RETURN_REJECT'
        ) NOT NULL` // enum value
        );




        await addColumn(
            "sub_home_page",
            "image_url",
            "VARCHAR(250) NOT NULL"
        );



        await addColumn(
            "sub_home_page",
            "description",
            "TEXT"
        );

        await addColumn(
            "order_status",
            "remark",
            "TEXT"
        );


        await addColumn(
            "review",
            "status",
            "BOOLEAN NOT NULL DEFAULT TRUE"
        );




        await modifyColumn(
            "coupons",
            "max_discount",
            "DECIMAL(10,2) NULL DEFAULT NULL"
        );

        await modifyColumn(
            "rewards",
            "max_discount",
            "DECIMAL(10,2) NULL DEFAULT NULL"
        );


        await modifyColumn(
            "orders", //table
            "order_status",//column
            `ENUM(
            'PENDING',
            'CONFIRMED',
            'PROCESSING',
            'SHIPPED',
            'DELIVERED',
            'CANCELLED',
            'RETURN',
            'RETURN_REQUEST',
            'RETURN_ACCEPT',
            'RETURN_REJECT'
        ) NOT NULL DEFAULT 'PENDING'` // enum value
        );

        await modifyColumn(
            "order_status", //table
            "order_status",//column
            `ENUM(
            'PENDING',
            'CONFIRMED',
            'PROCESSING',
            'SHIPPED',
            'DELIVERED',
            'CANCELLED',
            'RETURN',
            'RETURN_REQUEST',
            'RETURN_ACCEPT',
            'RETURN_REJECT'
        ) NOT NULL` // enum value
        );






        const [fkExists] = await db.query(`
    SELECT CONSTRAINT_NAME
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'order_status'
    AND CONSTRAINT_NAME = 'fk_order_status_order_item'
    AND CONSTRAINT_TYPE = 'FOREIGN KEY'
`);

        if (fkExists.length === 0) {

            await db.query(`
        ALTER TABLE order_status
        ADD CONSTRAINT fk_order_status_order_item
        FOREIGN KEY (order_item_id)
        REFERENCES order_item(id)
        ON DELETE SET NULL
    `);

            console.log("Foreign key added successfully");

        } else {
            console.log("Foreign key already exists");
        }






        await modifyColumn(
            "address",
            "phone",
            "VARCHAR(15) NOT NULL"
        );


        await modifyColumn(
            "address",
            "pin_code",
            "VARCHAR(8) NOT NULL"
        );





        const connection = await db.getConnection();

        connection.release();

        app.listen(PORT, () => {
            console.log(
                `Server running at http://localhost:${PORT}`
            );

            console.log(
                `Swagger: http://localhost:${PORT}/api-docs`
            );

            console.log(
                `Swagger JSON: http://localhost:${PORT}/api-docs.json`
            );
        });

    } catch (error) {
        console.error("Server failed to start:", error);

        await db.end();

        process.exit(1);
    }
}

startServer();