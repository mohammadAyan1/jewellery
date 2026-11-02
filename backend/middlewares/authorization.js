export const authorization = async (req, res, next) => {
    try {

        // Check whether user is authenticated
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        // Check whether user is admin
        if (req.user.role !== "ADMIN") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Admin only."
            });
        }

        // User is admin
        next();



    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Internal server error."
        });
    }
}