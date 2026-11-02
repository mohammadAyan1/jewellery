import fs from "fs";
import path from "path";

// Delete already organized files from disk (used when validation fails).
function removeOrganizedFiles(files = []) {
    for (const file of files) {
        try {
            const absolutePath = path.resolve(process.cwd(), file.path);

            if (fs.existsSync(absolutePath)) {
                fs.unlinkSync(absolutePath);
            }
        } catch (error) {
            console.error("Failed to remove file:", error);
        }
    }
}

// Maps uploaded files (in order) to variants using each variant's image_count.
export const mapVariantImages = (req, res, next) => {
    const files = req.organizedFiles || [];

    const fail = (message) => {
        removeOrganizedFiles(files);

        return res.status(400).json({
            success: false,
            message
        });
    };

    let variants;

    try {
        variants = JSON.parse(req.body.variants);
    } catch {
        return fail("Variants must be valid JSON.");
    }

    if (!Array.isArray(variants) || variants.length === 0) {
        return fail("At least one variant is required.");
    }

    // Number of images for each variant
    let counts;

    if (
        variants.length === 1 &&
        variants[0].image_count === undefined
    ) {
        // Single variant: all uploaded files belong to it
        counts = [files.length];
    } else {
        counts = variants.map(variant => Number(variant.image_count));

        const invalidCount = counts.some(
            count => !Number.isInteger(count) || count < 0
        );

        if (invalidCount) {
            return fail(
                "Each variant requires image_count as a whole number (0 or more)."
            );
        }
    }

    const totalCount = counts.reduce((sum, count) => sum + count, 0);

    if (totalCount !== files.length) {
        return fail(
            `Total image_count (${totalCount}) does not match uploaded files (${files.length}).`
        );
    }

    // Assign files to variants in upload order
    let fileIndex = 0;

    counts.forEach((count, variantIndex) => {
        for (let i = 0; i < count; i++) {
            files[fileIndex].variantIndex = variantIndex;
            fileIndex++;
        }
    });

    next();
};