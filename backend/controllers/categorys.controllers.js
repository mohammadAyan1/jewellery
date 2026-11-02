import db from "../config/db.js";

export const createCategory = async (req, res) => {
    try {

        const { category_name } = req.body


        if (!category_name) {
            return res.status(401).json({
                success: false,
                message: "All fields required"
            })
        }


        const [categoryResult] = await db.execute(
            `INSERT INTO category(
            category_name
            )VALUES (?)`, [category_name]
        )



        return res.status(201).json({
            success: true,
            message: "category created successfully",
            data: {
                id: categoryResult.insertId,
                category_name: category_name
            }
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: "category creation failed. Please try again."
        });
    }
}


export const getAllCategory = async (req, res) => {
    try {

        const [category] = await db.execute(
            `SELECT id,category_name FROM category`
        )

        return res.status(200).json({
            success: true,
            message: "get all category successful.",
            category
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: "Internal server error."
        });
    }
}