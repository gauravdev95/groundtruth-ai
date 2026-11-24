import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";

// SMTP path regression test: sendMail() against a minimal in-process stub
// SMTP server — no real mail, no real credentials, no network beyond
// localhost. Proves the SMTP path still works exactly as before the Resend
// provider was added (same transport, same from/to/subject/body).
//
// Env vars are set before the dynamic import because config/env.ts reads
// process.env at import time. Each test file runs in its own process.

const received: { commands: string[]; data: string } = {
  commands: [],
  data: "",
};

let stubPort = 0;
let stubServer: net.Server | null = null;

function startStub(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => {
      socket.write("220 localhost ESMTP stub\r\n");
      let buffer = "";
      let inData = false;
      let authStep = 0;
      socket.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        let idx: number;
        while ((idx = buffer.indexOf("\r\n")) >= 0) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          if (inData) {
            if (line === ".") {
              inData = false;
              socket.write("250 OK: queued\r\n");
            } else {
              received.data += line + "\n";
            }
            continue;
          }
          received.commands.push(line);
          const upper = line.toUpperCase();
          if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
            socket.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");
          } else if (upper.startsWith("AUTH PLAIN")) {
            socket.write("235 OK\r\n");
          } else if (upper.startsWith("AUTH LOGIN")) {
            authStep = 1;
            socket.write("334 VXNlcm5hbWU6\r\n");
          } else if (authStep === 1) {
            authStep = 2;
            socket.write("334 UGFzc3dvcmQ6\r\n");
          } else if (authStep === 2) {
            authStep = 0;
            socket.write("235 OK\r\n");
          } else if (upper.startsWith("MAIL FROM")) {
            socket.write("250 OK\r\n");
          } else if (upper.startsWith("RCPT TO")) {
            socket.write("250 OK\r\n");
          } else if (upper.startsWith("DATA")) {
            inData = true;
            socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
          } else if (upper.startsWith("QUIT")) {
            socket.write("221 Bye\r\n");
            socket.end();
          } else {
            socket.write("250 OK\r\n");
          }
        }
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      stubServer = server;
      resolve((server.address() as net.AddressInfo).port);
    });
  });
}

let sendMail: typeof import("../src/services/email").sendMail;
let resetPasswordMail: typeof import("../src/services/email").resetPasswordMail;
let emailConfigured: typeof import("../src/config/env").emailConfigured;
let env: typeof import("../src/config/env").env;

before(async () => {
  stubPort = await startStub();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(stubPort);
  process.env.SMTP_SECURE = "false";
  process.env.SMTP_USER = "stub-user";
  process.env.SMTP_PASS = "stub-pass-do-not-use";
  process.env.EMAIL_FROM = "GroundTruth <noreply@example.dev>";
  // EMAIL_PROVIDER deliberately unset: default must stay "smtp".
  ({ sendMail, resetPasswordMail } = await import("../src/services/email"));
  ({ emailConfigured, env } = await import("../src/config/env"));
});

after(async () => {
  await new Promise<void>((resolve) => {
    if (stubServer) stubServer.close(() => resolve());
    else resolve();
  });
});

test("provider defaults to smtp and emailConfigured() is true with SMTP vars", () => {
  assert.equal(env.emailProvider, "smtp");
  assert.equal(emailConfigured(), true);
});

test("sendMail() delivers the reset mail through the stub SMTP server", async () => {
  const resetUrl = "https://example.dev/auth/reset-password?token=abc123reset";
  // NOTE: the token is plain alphanumeric on purpose — Nodemailer sends
  // the body quoted-printable, which encodes "=" as "=3D" on the wire.
  await sendMail({
    to: "user@example.dev",
    ...resetPasswordMail(resetUrl),
  });
  const mailFrom = received.commands.find((c) =>
    c.toUpperCase().startsWith("MAIL FROM"),
  );
  const rcptTo = received.commands.find((c) =>
    c.toUpperCase().startsWith("RCPT TO"),
  );
  assert.ok(mailFrom, "MAIL FROM was sent");
  assert.ok(
    mailFrom?.includes("noreply@example.dev"),
    `MAIL FROM uses EMAIL_FROM (got ${mailFrom})`,
  );
  assert.ok(rcptTo, "RCPT TO was sent");
  assert.ok(
    rcptTo?.includes("user@example.dev"),
    `RCPT TO uses the recipient (got ${rcptTo})`,
  );
  assert.ok(received.commands.some((c) => c.toUpperCase() === "DATA"));
  // Nodemailer sends the body quoted-printable: long lines are soft-wrapped
  // with "=\n" (e.g. "https://example.=\ndev/...") and literal "=" is
  // encoded as "=3D" (so "?token=..." arrives as "?token=3D..."). Undo both
  // before asserting on the message content.
  const body = received.data.replace(/=\n/g, "").replace(/=3D/g, "=");
  assert.ok(
    body.includes("Reset your GroundTruth password"),
    "message body carries the reset subject",
  );
  assert.ok(
    body.includes(resetUrl),
    "message body carries the reset link",
  );
});
