import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";

// Main uploads directory
const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");





// Supported file types
const ALLOWED_TYPES = {
    image: [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "image/avif",
    ],

    video: [
        "video/mp4",
        "video/webm",
        "video/quicktime",
        "video/x-msvideo",
        "video/x-matroska",
    ],

    audio: [
        "audio/mpeg",
        "audio/wav",
        "audio/x-wav",
        "audio/ogg",
        "audio/mp4",
        "audio/aac",
        "audio/flac",
        "audio/webm",
    ],

    document: [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "application/rtf",
        "application/zip",
    ],
};

// Create directory if it doesn't exist
function ensureDirectory(directory) {

    fs.mkdirSync(directory, { recursive: true });
}

// Create main uploads folder
ensureDirectory(UPLOAD_ROOT);

// Detect category from verified MIME type
function getFileCategory(mimeType) {

    for (const [category, mimeTypes] of Object.entries(ALLOWED_TYPES)) {

        if (mimeTypes.includes(mimeType)) {
            return category;
        }
    }

    return null;
}

// Temporary storage configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_ROOT);
    },

    filename: (req, file, cb) => {
        // Temporary unique filename without spaces
        const filename = `${crypto.randomUUID()}.upload`;

        cb(null, filename);
    },
});

// Multer configuration
const upload = multer({
    storage,

    limits: {
        fileSize: 100 * 1024 * 1024, // 100 MB per file
        files: 10,
        fields: 20,
    },
});

// Delete temporary files
function removeTemporaryFiles(files = []) {
    for (const file of files) {
        try {
            if (file.path && fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
        } catch (error) {

        }
    }
}

// Verify and organize uploaded files
async function organizeFiles(req, res, next) {
    const files = req.files || [];
    const organizedFiles = [];

    try {
        const parentFolder = req.uploadParentFolder;

        if (!parentFolder) {
            removeTemporaryFiles(files);

            return res.status(400).json({
                success: false,
                message: "Upload folder name is required",
            });
        }

        if (req.httpMethods !== "put") {



            if (files.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Please select at least one file",
                });
            }

        }

        // file-type is an ESM package
        const { fileTypeFromFile } = await import("file-type");

        // First validate all files before moving any to final folders
        const validatedFiles = [];

        for (const file of files) {
            const detected = await fileTypeFromFile(file.path);

            if (!detected) {
                throw new Error(
                    `File content could not be verified: ${file.originalname}`
                );
            }

            const category = getFileCategory(detected.mime);

            if (!category) {
                throw new Error(
                    `Unsupported file type: ${detected.mime}`
                );
            }

            validatedFiles.push({
                file,
                detected,
                category,
            });
        }

        // Organize verified files
        for (const item of validatedFiles) {
            const { file, detected, category } = item;

            // Example: uploads/users/document
            const categoryFolder = path.join(
                UPLOAD_ROOT,
                parentFolder,
                category
            );

            ensureDirectory(categoryFolder);

            // Use verified extension
            const finalFilename =
                `${crypto.randomUUID()}.${detected.ext}`;

            const finalPath = path.join(
                categoryFolder,
                finalFilename
            );

            // Move file from temporary storage to final folder
            fs.renameSync(file.path, finalPath);

            // Generate relative path without spaces
            const relativePath = path.posix.join(
                "uploads",
                parentFolder,
                category,
                finalFilename
            );

            organizedFiles.push({
                originalName: file.originalname,
                filename: finalFilename,
                category,
                mimeType: detected.mime,
                size: file.size,
                path: relativePath,
                urlPath: `/${relativePath}`,
            });

        }

        // Make file details available to the controller
        req.organizedFiles = organizedFiles;

        next();

    } catch (error) {
        // Remove temporary files that haven't been moved
        removeTemporaryFiles(files);

        // Remove files already moved if this request failed
        for (const file of organizedFiles) {
            const absolutePath = path.join(
                UPLOAD_ROOT,
                file.path.replace(/^uploads[\\/]/, "")
            );

            try {
                if (fs.existsSync(absolutePath)) {
                    fs.unlinkSync(absolutePath);
                }
            } catch (cleanupError) {

            }
        }

        next(error);
    }
}

// Middleware factory
function uploadFiles(parentFolder, methods) {



    // Only allow simple folder names
    if (
        typeof parentFolder !== "string" ||
        !/^[a-zA-Z0-9_-]+$/.test(parentFolder)
    ) {
        throw new Error("Invalid upload folder name");
    }

    return [
        (req, res, next) => {
            req.uploadParentFolder = parentFolder
            req.httpMethods = methods;
            next();
        },

        upload.array("files", 10),

        organizeFiles,
    ];
}

export default uploadFiles;