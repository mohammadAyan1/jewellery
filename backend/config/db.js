import mysql from "mysql2/promise";

const db = mysql.createPool({
    host: "localhost",
    user: "root",
    password: process.env.DB_PASSWORD || "Ayan$$78",
    database: "jeweller_db",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

export default db;