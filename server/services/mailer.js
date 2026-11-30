import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const hasSmtpCredentials =
  process.env.SMTP_USER &&
  process.env.SMTP_PASS &&
  !process.env.SMTP_PASS.includes("xxxx");

const transporter = hasSmtpCredentials
  ? nodemailer.createTransport({
      service: "gmail",
      family: 4,
      connectionTimeout: 4000,
      greetingTimeout: 4000,
      socketTimeout: 5000,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

export async function sendMfaOtpEmail({
  toEmail,
  username,
  otpCode,
  clientIp,
}) {
  if (!transporter) {
    console.log(
      `[MFA-MAIL-FALLBACK] Gmail SMTP not configured. OTP for ${username} (${toEmail}) from IP ${clientIp}: ${otpCode}`,
    );
    return;
  }

  await transporter.sendMail({
    from: `"Security Demo App" <${process.env.SMTP_USER}>`,
    to: toEmail,
    subject: `[Security Alert] Verification Code: ${otpCode}`,
    text: [
      `Hello ${username},`,
      ``,
      `A login attempt with your password was detected from an unrecognized IP address: ${clientIp}.`,
      `Your 6-digit verification code is: ${otpCode}`,
      ``,
      `This code expires in 5 minutes and can only be used once.`,
    ].join("\n"),
  });
}
