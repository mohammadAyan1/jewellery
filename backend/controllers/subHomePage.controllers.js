import db from "../config/db.js";
import fs from "fs/promises";
import path from "path";

// CREATE SUB HOME PAGE
export const createSubHomePage = async (req, res) => {
    try {

        const {
            home_page_id,
            sub_heading,
            description,
        } = req.body;

        let uploadedImagePath = null;


        const files = req.organizedFiles || [];


        if (!home_page_id || !Number.isInteger(Number(home_page_id)) || Number(home_page_id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid home_page_id is required"
            });
        }

        if (!sub_heading || !sub_heading.trim()) {
            return res.status(400).json({
                success: false,
                message: "Sub heading is required"
            });
        }

        if (files.length > 1) {
            return res.status(400).json({
                success: false,
                message: "Only one  image is allowed"
            });
        }

        const image = files.length === 1 ? files[0] : null;



        if (image && image.category !== "image") {
            return res.status(400).json({
                success: false,
                message: "Only an image is allowed"
            });
        }

        let imageUrl = null;

        if (image) {
            imageUrl = image.path;

            uploadedImagePath = path.resolve(
                process.cwd(),
                image.path
            );
        }


        // Check Home Page
        const [homePage] = await db.execute(
            `
            SELECT id
            FROM home_page
            WHERE id = ?
            `,
            [home_page_id]
        );

        if (homePage.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page not found"
            });
        }




        const [result] = await db.execute(
            `
            INSERT INTO sub_home_page
            (
                home_page_id,
                sub_heading,
                image_url,
                description
            )

            VALUES (?, ?, ?, ?)
            `,
            [
                home_page_id,
                sub_heading.trim(),
                imageUrl,
                description || null
            ]
        );


        return res.status(201).json({
            success: true,
            message: "Sub home page created successfully",

            data: {
                id: result.insertId,
                home_page_id,
                sub_heading: sub_heading.trim(),
                imageUrl: imageUrl,
                description: description
            }
        });

    } catch (error) {

        console.error("Create Sub Home Page Error:", error);
        // 15. Registration fail hone par uploaded image delete karna
        if (uploadedImagePath) {
            try {
                await fs.unlink(uploadedImagePath);


            } catch (deleteError) {
                if (deleteError.code !== "ENOENT") {

                }
            }
        }
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// GET ALL SUB HOME PAGES
export const getAllSubHomePages = async (req, res) => {
    try {

        const { home_page_id } = req.query;

        let query = `
            SELECT
                shp.id,
                shp.home_page_id,
                shp.sub_heading,
                shp.image_url,
                shp.created_at,
                shp.updated_at,
                shp.description,

                hp.heading AS home_page_heading

            FROM sub_home_page AS shp

            INNER JOIN home_page AS hp
                ON hp.id = shp.home_page_id
        `;

        const params = [];

        if (home_page_id !== undefined) {

            if (!Number.isInteger(Number(home_page_id)) || Number(home_page_id) <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid home_page_id"
                });
            }

            query += ` WHERE shp.home_page_id = ?`;

            params.push(home_page_id);
        }

        query += ` ORDER BY shp.created_at DESC`;


        const [result] = await db.execute(query, params);


        return res.status(200).json({
            success: true,
            message: "Sub home pages fetched successfully",
            total: result.length,
            data: result
        });

    } catch (error) {

        console.error("Get Sub Home Pages Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// GET SINGLE SUB HOME PAGE
export const getSubHomePageById = async (req, res) => {
    try {

        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid sub home page ID"
            });
        }


        const [result] = await db.execute(
            `
            SELECT
                shp.id,
                shp.home_page_id,
                shp.sub_heading,
                shp.image_url,
                shp.created_at,
                shp.updated_at,
                shp.description,

                hp.heading AS home_page_heading

            FROM sub_home_page AS shp

            INNER JOIN home_page AS hp
                ON hp.id = shp.home_page_id

            WHERE shp.id = ?
            `,
            [id]
        );


        if (result.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Sub home page not found"
            });
        }


        return res.status(200).json({
            success: true,
            message: "Sub home page fetched successfully",
            data: result[0]
        });

    } catch (error) {

        console.error("Get Sub Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// UPDATE SUB HOME PAGE
export const updateSubHomePage = async (req, res) => {
    try {

        const { id } = req.params;

        const {
            home_page_id,
            sub_heading,
            // image_url,
            description
        } = req.body;
        let uploadedImagePath = null;
        const files = req.organizedFiles || [];



        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid sub home page ID"
            });
        }

        if (!home_page_id || !Number.isInteger(Number(home_page_id)) || Number(home_page_id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid home_page_id is required"
            });
        }

        if (!sub_heading || !sub_heading.trim()) {
            return res.status(400).json({
                success: false,
                message: "Sub heading is required"
            });
        }



        if (files.length > 1) {
            return res.status(400).json({
                success: false,
                message: "Only one  image is allowed"
            });
        }

        const image = files.length === 1 ? files[0] : null;


        if (image && image.category !== "image") {
            return res.status(400).json({
                success: false,
                message: "Only an image is allowed"
            });
        }


        const [subHomePage] = await db.execute(
            `SELECT id ,image_url FROM sub_home_page WHERE id = ?`, [id]
        )


        let imageUrl = null;

        if (image) {
            imageUrl = image.path;

            uploadedImagePath = path.resolve(
                process.cwd(),
                image.path
            );
        } else {
            imageUrl = subHomePage[0]?.image_url
        }



        const [homePage] = await db.execute(
            `
            SELECT id
            FROM home_page
            WHERE id = ?
            `,
            [home_page_id]
        );



        if (homePage.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Home page not found"
            });
        }


        const [result] = await db.execute(
            `
            UPDATE sub_home_page

            SET
                home_page_id = ?,
                sub_heading = ?,
                image_url = ?,
                description= ?

            WHERE id = ?
            `,
            [
                home_page_id,
                sub_heading.trim(),
                imageUrl,
                description,
                id
            ]
        );


        if (result.affectedRows === 0) {

            const [check] = await db.execute(
                "SELECT id FROM sub_home_page WHERE id = ?",
                [id]
            );

            if (check.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Sub home page not found"
                });
            }
        }


        return res.status(200).json({
            success: true,
            message: "Sub home page updated successfully"
        });

    } catch (error) {

        if (uploadedImagePath) {
            try {
                await fs.unlink(uploadedImagePath);


            } catch (deleteError) {
                if (deleteError.code !== "ENOENT") {

                }
            }
        }

        console.error("Update Sub Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};


// DELETE SUB HOME PAGE
export const deleteSubHomePage = async (req, res) => {
    try {

        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid sub home page ID"
            });
        }


        const [result] = await db.execute(
            `
            DELETE FROM sub_home_page
            WHERE id = ?
            `,
            [id]
        );


        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Sub home page not found"
            });
        }


        return res.status(200).json({
            success: true,
            message: "Sub home page deleted successfully"
        });

    } catch (error) {

        console.error("Delete Sub Home Page Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message
        });
    }
};