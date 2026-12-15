type ResendClient = {
  emails: {
    send: (message: { from: string; to: string; subject: string; text: string; html: string }) =>
      Promise<{ error?: unknown | null }>;
  };
};

export const buildInvitationUrl = (path: string, token: string) => {
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl) throw new Error("Invitation links are unavailable because FRONTEND_URL is not configured.");
  let invitationUrl: URL;
  try {
    invitationUrl = new URL(path, frontendUrl);
  } catch {
    throw new Error("The invitation service is not configured correctly.");
  }
  if (invitationUrl.protocol !== "https:" && invitationUrl.protocol !== "http:") {
    throw new Error("The invitation service is not configured correctly.");
  }
  invitationUrl.searchParams.set("token", token);
  return invitationUrl.toString();
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]!));

const safeResendError = (error: unknown, token: string) => {
  let message = "Unknown Resend error.";
  if (error instanceof Error) message = error.message;
  else if (typeof error === "string") message = error;
  else if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    message = error.message;
  }
  if (token) message = message.split(token).join("[INVITATION TOKEN REDACTED]");
  return message
    .replace(/Bearer\s+[^\s,;"']+/gi, "Bearer [REDACTED]")
    .replace(/re_[A-Za-z0-9_-]+/g, "[API KEY REDACTED]")
    .replace(/([?&]token=)[^&\s"'<>]+/gi, "$1[REDACTED]")
    .replace(/\b[a-f0-9]{64}\b/gi, "[TOKEN REDACTED]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
    .slice(0, 500);
};

export const sendInvitationEmail = async (input: {
  to: string;
  name: string;
  token: string;
  url: string;
  subject: string;
  senderDescription: string;
  actionLabel: string;
  expiryDescription: string;
}) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Email delivery is unavailable because Resend is not configured.");

  const Resend = (require("resend") as { Resend: new (key: string) => ResendClient }).Resend;
  const resend = new Resend(apiKey);
  let error: unknown;
  try {
    ({ error } = await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      text: `Hello ${input.name},\n\n${input.senderDescription}\n${input.url}\n\nThis secure, single-use link ${input.expiryDescription}. If you were not expecting this invitation, you can ignore this email.`,
      html: `<p>Hello ${escapeHtml(input.name)},</p><p>${escapeHtml(input.senderDescription)}</p><p><a href="${escapeHtml(input.url)}">${escapeHtml(input.actionLabel)}</a></p><p>This secure, single-use link ${escapeHtml(input.expiryDescription)}. If you were not expecting this invitation, you can ignore this email.</p>`,
    }));
  } catch (sendError) {
    console.error("NearPassway invitation Resend request failed:", safeResendError(sendError, input.token));
    throw new Error("Email provider rejected the invitation");
  }
  if (error) {
    console.error("NearPassway invitation Resend request failed:", safeResendError(error, input.token));
    throw new Error("Email provider rejected the invitation");
  }
};
