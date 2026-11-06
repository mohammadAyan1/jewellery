import db from "../config/db.js";


// CREATE HOME PAGE
export const createHomePage = async (req, res) => {
    try {

        const { heading } = req.body;

        if (!heading || !heading.trim()) {
            return res.status(400).json({
                success: false,
                message: "Heading is required"
            });
        }

        const [result] = await db.execute(
            `
            INSERT INTO home_page (heading)
            VALUES (?)
            `,
            [heading.trim()]
        );

        return res.status(201).json({
            success: true,
            message: "Home page created successfully",
            data: {
                id: result.insertId,
                heading: heading.trim()
            }
        });

    } catch (error) {

        console.error("Create Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// GET ALL HOME PAGES
export const getAllHomePages = async (req, res) => {
    try {

        const [result] = await db.execute(
            `
            SELECT
                hp.id,
                hp.heading,
                hp.created_at,
                hp.updated_at,

                COUNT(shp.id) AS total_sub_home_pages

            FROM home_page AS hp

            LEFT JOIN sub_home_page AS shp
                ON shp.home_page_id = hp.id

            GROUP BY hp.id

            ORDER BY hp.created_at DESC
            `
        );

        return res.status(200).json({
            success: true,
            message: "Home pages fetched successfully",
            total: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get All Home Pages Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// GET SINGLE HOME PAGE
export const getHomePageById = async (req, res) => {
    try {

        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page ID"
            });
        }

        const [result] = await db.execute(
            `
            SELECT
                id,
                heading,
                created_at,
                updated_at

            FROM home_page

            WHERE id = ?
            `,
            [id]
        );

        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Home page fetched successfully",
            data: result[0]
        });

    } catch (error) {

        console.error("Get Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// UPDATE HOME PAGE
export const updateHomePage = async (req, res) => {
    try {

        const { id } = req.params;
        const { heading } = req.body;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page ID"
            });
        }

        if (!heading || !heading.trim()) {
            return res.status(400).json({
                success: false,
                message: "Heading is required"
            });
        }

        const [result] = await db.execute(
            `
            UPDATE home_page

            SET heading = ?

            WHERE id = ?
            `,
            [heading.trim(), id]
        );

        if (result.affectedRows === 0) {

            const [check] = await db.execute(
                "SELECT id FROM home_page WHERE id = ?",
                [id]
            );

            if (check.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Home page not found"
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: "Home page updated successfully"
        });

    } catch (error) {

        console.error("Update Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// DELETE HOME PAGE
export const deleteHomePage = async (req, res) => {
    try {

        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid home page ID"
            });
        }

        const [result] = await db.execute(
            `
            DELETE FROM home_page
            WHERE id = ?
            `,
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Home page deleted successfully"
        });

    } catch (error) {

        console.error("Delete Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};