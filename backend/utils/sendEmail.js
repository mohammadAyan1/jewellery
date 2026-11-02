
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Verify SMTP configuration
export const verifyEmailConfig = async () => {
    try {
        await transporter.verify();


    } catch (error) {

    }
};

// Send email
export const sendEmail = async ({
    to,
    subject,
    text,
    html
}) => {
    try {
        const info = await transporter.sendMail({
            from: `"JewellerEcom" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text,
            html
        });



        return {
            success: true,
            messageId: info.messageId
        };
    } catch (error) {


        throw new Error("Unable to send email.");
    }
};
