import db from "../config/db.js";

// Add column
export async function addColumn(table, column, type) {
    const [result] = await db.query(
        `SHOW COLUMNS FROM \`${table}\` LIKE ?`,
        [column]
    );

    if (result.length === 0) {
        await db.query(
            `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${type}`
        );


    }
}

// Modify column
export async function modifyColumn(table, column, type) {
    const [result] = await db.query(
        `SHOW COLUMNS FROM \`${table}\` LIKE ?`,
        [column]
    );

    if (result.length > 0) {
        await db.query(
            `ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${type}`
        );


    }
}



// Remove column
export async function removeColumn(table, column) {
    const [result] = await db.query(
        `SHOW COLUMNS FROM \`${table}\` LIKE ?`,
        [column]
    );

    if (result.length > 0) {
        await db.query(
            `ALTER TABLE \`${table}\` DROP COLUMN \`${column}\``
        );


    }
}