/**
 * Email Templates for EventHub Platform
 * All templates use inline CSS for maximum email client compatibility
 */

const BRAND_COLOR = "#7c3aed"; // purple-600
const BRAND_LIGHT = "#f5f3ff"; // purple-50
const BRAND_GOLD = "#d4a843";
const TEXT_PRIMARY = "#1a1a1a";
const TEXT_SECONDARY = "#6b7280";
const BORDER_COLOR = "#e5e7eb";

// ==================== BASE LAYOUT ====================

const baseLayout = (content, preheader = "") => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>EventHub</title>
</head>
<body style="margin:0;padding:0;background-color:#f9fafb;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;">${preheader}</div>` : ""}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f9fafb;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,${BRAND_COLOR},#6d28d9);padding:28px 32px;text-align:center;">
              <h1 style="margin:0;font-size:24px;font-weight:700;color:#ffffff;letter-spacing:-0.5px;">EventHub</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:24px 32px;background-color:#f9fafb;border-top:1px solid ${BORDER_COLOR};text-align:center;">
              <p style="margin:0 0 8px;font-size:12px;color:${TEXT_SECONDARY};">
                &copy; ${new Date().getFullYear()} EventHub. All rights reserved.
              </p>
              <p style="margin:0;font-size:12px;color:${TEXT_SECONDARY};">
                This is an automated email. Please do not reply directly.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

// ==================== HELPER COMPONENTS ====================

const infoRow = (label, value) => `
  <tr>
    <td style="padding:8px 12px;font-size:13px;color:${TEXT_SECONDARY};font-weight:600;border-bottom:1px solid #f3f4f6;white-space:nowrap;width:140px;">${label}</td>
    <td style="padding:8px 12px;font-size:13px;color:${TEXT_PRIMARY};border-bottom:1px solid #f3f4f6;">${value}</td>
  </tr>
`;

const infoTable = (rows) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BORDER_COLOR};border-radius:8px;overflow:hidden;margin:16px 0;">
    ${rows}
  </table>
`;

const primaryButton = (text, url) => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px auto;">
    <tr>
      <td style="background-color:${BRAND_COLOR};border-radius:8px;">
        <a href="${url}" target="_blank" style="display:inline-block;padding:12px 32px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${text}</a>
      </td>
    </tr>
  </table>
`;

const statusBadge = (text, color = BRAND_COLOR) => `
  <span style="display:inline-block;padding:4px 12px;font-size:12px;font-weight:600;color:${color};background-color:${color}15;border-radius:20px;">${text}</span>
`;

const formatCurrency = (amount) => {
  const num = Number(amount);
  if (isNaN(num)) return "Rs. 0";
  return `Rs. ${num.toLocaleString("en-PK")}`;
};

const formatDate = (date) => {
  if (!date) return "N/A";
  return new Date(date).toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

// ==================== AUTH TEMPLATES ====================

const welcomeEmail = ({ fullName }) => {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Welcome to EventHub! 🎉</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${fullName || "there"},
    </p>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Your account has been created successfully. You now have access to Pakistan's premier event planning platform where you can discover amazing vendors, book services, and plan your dream events.
    </p>
    <div style="background-color:${BRAND_LIGHT};border-radius:8px;padding:20px;margin:20px 0;">
      <h3 style="margin:0 0 12px;font-size:15px;color:${TEXT_PRIMARY};font-weight:600;">What you can do now:</h3>
      <ul style="margin:0;padding:0 0 0 20px;font-size:13px;color:${TEXT_SECONDARY};line-height:2;">
        <li>Browse and compare top vendors</li>
        <li>Book venues, photographers, decorators & more</li>
        <li>Use planning tools — budget, checklist, guest list</li>
        <li>Save your favorite vendors</li>
        <li>Secure online payments via Stripe</li>
      </ul>
    </div>
    ${primaryButton("Explore Vendors", process.env.FRONTEND_URL || "http://localhost:3001")}
    <p style="margin:20px 0 0;font-size:13px;color:${TEXT_SECONDARY};text-align:center;">
      Need help? Contact us anytime at <a href="mailto:support@eventhub.pk" style="color:${BRAND_COLOR};">support@eventhub.pk</a>
    </p>
  `;

  return {
    subject: "Welcome to EventHub — Let's Plan Something Amazing!",
    html: baseLayout(content, "Welcome to EventHub! Start planning your dream event today."),
    message: `Welcome to EventHub, ${fullName}! Your account is ready. Start exploring vendors and planning your events.`,
  };
};

const vendorWelcomeEmail = ({ fullName, vendorType }) => {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Welcome, ${fullName}!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Thank you for registering as a <strong>${vendorType || "vendor"}</strong> on EventHub.
    </p>
    <div style="background-color:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:16px;margin:16px 0;">
      <p style="margin:0;font-size:13px;color:#92400e;line-height:1.5;">
        <strong>Profile Under Review:</strong> Your profile is being reviewed by our team. You'll receive an email once it's approved and visible to customers. This usually takes 1-2 business days.
      </p>
    </div>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      While you wait, make sure to:
    </p>
    <ul style="margin:0 0 20px;padding:0 0 0 20px;font-size:13px;color:${TEXT_SECONDARY};line-height:2;">
      <li>Complete your business profile with photos and descriptions</li>
      <li>Add your service packages with pricing</li>
      <li>Set up your bank details for receiving payouts</li>
    </ul>
    ${primaryButton("Complete Your Profile", `${process.env.FRONTEND_URL || "http://localhost:3001"}/dashboard/business`)}
  `;

  return {
    subject: "Welcome to EventHub — Your Vendor Account is Being Reviewed",
    html: baseLayout(content, "Your vendor profile is under review. Complete your profile in the meantime."),
    message: `Welcome to EventHub, ${fullName}! Your ${vendorType} profile is under review. Complete your business profile while you wait.`,
  };
};

const passwordResetEmail = ({ fullName, resetToken, resetUrl }) => {
  const url = resetUrl || `${process.env.FRONTEND_URL || "http://localhost:3001"}/reset-password?token=${resetToken}`;

  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Password Reset Request</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${fullName || "there"},
    </p>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      We received a request to reset your password. Click the button below to create a new password. This link will expire in <strong>15 minutes</strong>.
    </p>
    ${primaryButton("Reset Password", url)}
    <p style="margin:20px 0 0;font-size:12px;color:${TEXT_SECONDARY};text-align:center;line-height:1.5;">
      If you didn't request this, you can safely ignore this email. Your password will remain unchanged.
    </p>
    <hr style="border:none;border-top:1px solid ${BORDER_COLOR};margin:24px 0;" />
    <p style="margin:0;font-size:11px;color:#9ca3af;text-align:center;">
      If the button doesn't work, copy and paste this URL into your browser:<br/>
      <a href="${url}" style="color:${BRAND_COLOR};word-break:break-all;">${url}</a>
    </p>
  `;

  return {
    subject: "Reset Your EventHub Password",
    html: baseLayout(content, "Reset your EventHub password. This link expires in 15 minutes."),
    message: `Hi ${fullName}, visit this link to reset your password: ${url}. This link expires in 15 minutes.`,
  };
};

// ==================== BOOKING TEMPLATES ====================

const bookingConfirmationEmail = ({ customerName, bookingId, bookingDate, bookingTime, totalAmount, downPayment, businesses = [] }) => {
  const businessRows = businesses.map(b =>
    infoRow(b.name || "Vendor", formatCurrency(b.amount || 0))
  ).join("");

  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Booking Confirmed!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${customerName}, your booking has been placed successfully. Here are the details:
    </p>
    ${infoTable(
      infoRow("Booking ID", `<strong>#${bookingId}</strong>`) +
      infoRow("Date", formatDate(bookingDate)) +
      infoRow("Time", bookingTime || "N/A") +
      infoRow("Total Amount", `<strong>${formatCurrency(totalAmount)}</strong>`) +
      infoRow("Down Payment", formatCurrency(downPayment)) +
      infoRow("Status", statusBadge("Pending Payment", "#f59e0b"))
    )}
    ${businesses.length > 0 ? `
      <h3 style="margin:20px 0 8px;font-size:15px;color:${TEXT_PRIMARY};font-weight:600;">Booked Vendors</h3>
      ${infoTable(businessRows)}
    ` : ""}
    <div style="background-color:${BRAND_LIGHT};border-radius:8px;padding:16px;margin:20px 0;">
      <p style="margin:0;font-size:13px;color:${BRAND_COLOR};line-height:1.5;">
        <strong>Next Step:</strong> Please complete the down payment of <strong>${formatCurrency(downPayment)}</strong> to confirm your booking.
      </p>
    </div>
    ${primaryButton("View Booking", `${process.env.FRONTEND_URL || "http://localhost:3001"}/user/bookings/${bookingId}`)}
  `;

  return {
    subject: `Booking #${bookingId} — Confirmation & Payment Required`,
    html: baseLayout(content, `Your booking #${bookingId} has been placed. Down payment of ${formatCurrency(downPayment)} is required.`),
    message: `Hi ${customerName}, your booking #${bookingId} for ${formatDate(bookingDate)} has been placed. Total: ${formatCurrency(totalAmount)}. Please pay ${formatCurrency(downPayment)} to confirm.`,
  };
};

const vendorNewBookingEmail = ({ vendorName, customerName, bookingId, bookingDate, bookingTime, businessName, amount }) => {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">New Booking Received!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${vendorName}, you have a new booking request for <strong>${businessName}</strong>.
    </p>
    ${infoTable(
      infoRow("Booking ID", `<strong>#${bookingId}</strong>`) +
      infoRow("Customer", customerName) +
      infoRow("Business", businessName) +
      infoRow("Date", formatDate(bookingDate)) +
      infoRow("Time", bookingTime || "N/A") +
      infoRow("Amount", `<strong>${formatCurrency(amount)}</strong>`)
    )}
    <div style="background-color:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:16px;margin:20px 0;">
      <p style="margin:0;font-size:13px;color:#065f46;line-height:1.5;">
        The customer will need to make their down payment before the booking is confirmed. You'll be notified once payment is received.
      </p>
    </div>
    ${primaryButton("View in Dashboard", `${process.env.FRONTEND_URL || "http://localhost:3001"}/dashboard/bookings`)}
  `;

  return {
    subject: `New Booking #${bookingId} for ${businessName}`,
    html: baseLayout(content, `New booking request from ${customerName} for ${businessName} on ${formatDate(bookingDate)}.`),
    message: `Hi ${vendorName}, new booking #${bookingId} from ${customerName} for ${businessName} on ${formatDate(bookingDate)}. Amount: ${formatCurrency(amount)}.`,
  };
};

const bookingApprovedEmail = ({ customerName, bookingId, bookingDate, bookingTime }) => {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Booking Approved!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Great news, ${customerName}! Your booking <strong>#${bookingId}</strong> has been approved by the vendor.
    </p>
    ${infoTable(
      infoRow("Booking ID", `<strong>#${bookingId}</strong>`) +
      infoRow("Date", formatDate(bookingDate)) +
      infoRow("Time", bookingTime || "N/A") +
      infoRow("Status", statusBadge("Confirmed", "#059669"))
    )}
    <p style="margin:20px 0;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Your event is confirmed! Make sure to complete any remaining payments before the event date.
    </p>
    ${primaryButton("View Booking Details", `${process.env.FRONTEND_URL || "http://localhost:3001"}/user/bookings/${bookingId}`)}
  `;

  return {
    subject: `Booking #${bookingId} Approved — You're All Set!`,
    html: baseLayout(content, `Your booking #${bookingId} has been approved and confirmed.`),
    message: `Great news, ${customerName}! Your booking #${bookingId} for ${formatDate(bookingDate)} has been approved.`,
  };
};

// ==================== PAYMENT TEMPLATES ====================

const paymentReceiptEmail = ({ customerName, bookingId, amount, paymentType, bookingDate }) => {
  const paymentLabel = paymentType === "down_payment"
    ? "Down Payment"
    : paymentType === "remaining_payment"
    ? "Remaining Payment"
    : "Full Payment";

  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Payment Received!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${customerName}, we've received your payment. Here's your receipt:
    </p>
    ${infoTable(
      infoRow("Booking ID", `<strong>#${bookingId}</strong>`) +
      infoRow("Payment Type", paymentLabel) +
      infoRow("Amount Paid", `<strong style="color:#059669;">${formatCurrency(amount)}</strong>`) +
      infoRow("Event Date", formatDate(bookingDate)) +
      infoRow("Payment Date", formatDate(new Date())) +
      infoRow("Status", statusBadge("Paid", "#059669"))
    )}
    ${paymentType === "down_payment" ? `
      <div style="background-color:${BRAND_LIGHT};border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-size:13px;color:${BRAND_COLOR};line-height:1.5;">
          <strong>Reminder:</strong> The remaining balance will need to be paid before or on the event date.
        </p>
      </div>
    ` : ""}
    ${primaryButton("View Booking", `${process.env.FRONTEND_URL || "http://localhost:3001"}/user/bookings/${bookingId}`)}
  `;

  return {
    subject: `Payment Receipt — ${paymentLabel} for Booking #${bookingId}`,
    html: baseLayout(content, `Payment of ${formatCurrency(amount)} received for booking #${bookingId}.`),
    message: `Hi ${customerName}, your ${paymentLabel.toLowerCase()} of ${formatCurrency(amount)} for booking #${bookingId} has been received.`,
  };
};

const paymentFailedEmail = ({ customerName, bookingId, amount, bookingDate }) => {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Payment Failed</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${customerName}, unfortunately your payment for booking <strong>#${bookingId}</strong> was not successful.
    </p>
    ${infoTable(
      infoRow("Booking ID", `<strong>#${bookingId}</strong>`) +
      infoRow("Amount", formatCurrency(amount)) +
      infoRow("Event Date", formatDate(bookingDate)) +
      infoRow("Status", statusBadge("Failed", "#dc2626"))
    )}
    <div style="background-color:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:16px;margin:20px 0;">
      <p style="margin:0;font-size:13px;color:#991b1b;line-height:1.5;">
        <strong>What to do:</strong> Please check your payment method and try again. If the issue persists, contact your bank or try a different card.
      </p>
    </div>
    ${primaryButton("Retry Payment", `${process.env.FRONTEND_URL || "http://localhost:3001"}/user/bookings/${bookingId}`)}
  `;

  return {
    subject: `Payment Failed — Booking #${bookingId}`,
    html: baseLayout(content, `Your payment for booking #${bookingId} was unsuccessful. Please try again.`),
    message: `Hi ${customerName}, your payment of ${formatCurrency(amount)} for booking #${bookingId} failed. Please try again.`,
  };
};

// ==================== VENDOR PAYOUT TEMPLATES ====================

const vendorPayoutEmail = ({ vendorName, bookingId, businessName, payoutAmount, platformFee, originalAmount, payoutMethod, customerName }) => {
  const content = `
    <h2 style="margin:0 0 8px;font-size:22px;color:${TEXT_PRIMARY};font-weight:700;">Payout Scheduled!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:${TEXT_SECONDARY};line-height:1.6;">
      Hi ${vendorName}, a payout has been scheduled for your business <strong>${businessName}</strong>.
    </p>
    ${infoTable(
      infoRow("Booking ID", `<strong>#${bookingId}</strong>`) +
      infoRow("Customer", customerName || "N/A") +
      infoRow("Original Amount", formatCurrency(originalAmount)) +
      infoRow("Platform Fee", `<span style="color:#dc2626;">-${formatCurrency(platformFee)}</span>`) +
      infoRow("Your Payout", `<strong style="color:#059669;">${formatCurrency(payoutAmount)}</strong>`) +
      infoRow("Method", payoutMethod === "bank_transfer" ? "Bank Transfer" : "Held (add bank details)")
    )}
    ${payoutMethod !== "bank_transfer" ? `
      <div style="background-color:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:16px;margin:20px 0;">
        <p style="margin:0;font-size:13px;color:#92400e;line-height:1.5;">
          <strong>Action Needed:</strong> Add and verify your bank details to receive payouts directly to your account.
        </p>
      </div>
    ` : ""}
    ${primaryButton("View Payouts", `${process.env.FRONTEND_URL || "http://localhost:3001"}/dashboard/payments`)}
  `;

  return {
    subject: `Payout of ${formatCurrency(payoutAmount)} — Booking #${bookingId}`,
    html: baseLayout(content, `A payout of ${formatCurrency(payoutAmount)} has been scheduled for ${businessName}.`),
    message: `Hi ${vendorName}, a payout of ${formatCurrency(payoutAmount)} has been scheduled for ${businessName} (Booking #${bookingId}).`,
  };
};

module.exports = {
  welcomeEmail,
  vendorWelcomeEmail,
  passwordResetEmail,
  bookingConfirmationEmail,
  vendorNewBookingEmail,
  bookingApprovedEmail,
  paymentReceiptEmail,
  paymentFailedEmail,
  vendorPayoutEmail,
};
