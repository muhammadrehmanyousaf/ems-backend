const nodemailer = require("nodemailer");

// Create reusable transporter
let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_SECURE === "true",
    auth: {
      user: process.env.EMAIL_USERNAME,
      pass: process.env.EMAIL_PASSWORD,
    },
  });

  return transporter;
};

/**
 * Send an email using nodemailer
 * @param {Object} options
 * @param {string} options.email - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.message - Plain text body (fallback)
 * @param {string} options.html - HTML body
 * @param {Array}  options.attachments - Optional attachments
 */
const sendEmail = async (options) => {
  try {
    if (!process.env.EMAIL_USERNAME || !process.env.EMAIL_PASSWORD) {
      console.log(`[Email Skipped] To: ${options.email}, Subject: ${options.subject}`);
      console.log("[Email] Configure EMAIL_USERNAME and EMAIL_PASSWORD in .env to enable sending");
      return { success: false, reason: "not_configured" };
    }

    const transport = getTransporter();

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || "EventHub"}" <${process.env.EMAIL_FROM || process.env.EMAIL_USERNAME}>`,
      to: options.email,
      subject: options.subject,
      text: options.message || "",
      html: options.html || undefined,
      attachments: options.attachments || [],
    };

    const info = await transport.sendMail(mailOptions);
    console.log(`[Email Sent] To: ${options.email}, Subject: ${options.subject}, MessageId: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[Email Error] To: ${options.email}, Subject: ${options.subject}`, error.message);
    return { success: false, error: error.message };
  }
};

module.exports = sendEmail;
