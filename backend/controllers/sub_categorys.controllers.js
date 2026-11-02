import db from "../config/db.js";


export const subCategoryCreated = async (req, res) => {
    try {
        const { sub_category_name, category_id } = req.body


        if (!sub_category_name || !category_id) {
            return res.status(401).json({
                success: false,
                message: "All fields required"
            })
        }


        const [subCategoryResult] = await db.execute(
            `INSERT INTO sub_category(
            sub_category_name,category_id
            )VALUES (?,?)`, [sub_category_name, category_id]
        )



        return res.status(201).json({
            success: true,
            message: "sub category created successfully",
            data: {
                id: subCategoryResult.insertId,
                sub_category_name: subCategoryResult
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "sub category creation failed. Please try again."
        });
    }
}

export const getAllSubCategory = async (req, res) => {
    try {

        const [subCategory] = await db.execute(
            `SELECT sc.id,
                sc.category_id,
                sc.sub_category_name,
                c.category_name,
                c.id AS category_id
            FROM sub_category AS sc
            INNER JOIN category AS c
                ON sc.category_id = c.id`
        );



        const result = subCategory.map((item) => ({
            id: item.id,
            sub_category_name: item.sub_category_name,
            category: {
                id: item.category_id,
                name: item.category_name
            }
        }))


        return res.status(200).json({
            success: true,
            message: "get all category successful.",
            result
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Internal server error."
        });
    }
}