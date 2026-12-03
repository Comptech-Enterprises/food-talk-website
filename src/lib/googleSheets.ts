import { createSign } from "node:crypto";

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

let cachedToken: { value: string; expiresAt: number } | null = null;

function base64url(input: string | Buffer) {
  return Buffer.from(input).toString("base64url");
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !privateKey) throw new Error("Google service account credentials are not configured.");

  const now = Math.floor(Date.now() / 1000);
  const unsigned =
    base64url(JSON.stringify({ alg: "RS256", typ: "JWT" })) +
    "." +
    base64url(
      JSON.stringify({
        iss: email,
        scope: "https://www.googleapis.com/auth/spreadsheets",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      }),
    );
  const signature = createSign("RSA-SHA256").update(unsigned).sign(privateKey).toString("base64url");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error("Google token request failed: " + (data.error ?? res.status));

  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

function sheetConfig() {
  const id = process.env.GOOGLE_NEWSLETTER_SHEET_ID;
  if (!id) throw new Error("GOOGLE_NEWSLETTER_SHEET_ID is not configured.");
  return { id, tab: process.env.GOOGLE_NEWSLETTER_SHEET_TAB || "Sheet1" };
}

async function sheetsFetch(path: string, init?: RequestInit) {
  const token = await getAccessToken();
  const res = await fetch(`${SHEETS_API}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google Sheets ${res.status}: ${data.error?.message ?? "request failed"}`);
  return data;
}

async function appendRow(values: string[]) {
  const { id, tab } = sheetConfig();
  await sheetsFetch(
    `${id}/values/${encodeURIComponent(tab)}!A:F:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: [values] }) },
  );
}

export async function isEmailInSheet(email: string): Promise<boolean> {
  const { id, tab } = sheetConfig();
  const data = await sheetsFetch(`${id}/values/${encodeURIComponent(tab)}!B:B`);
  const rows: string[][] = data.values ?? [];
  if (rows.length === 0) {
    await appendRow(["Signed up at", "Email", "Phone", "Country", "City", "Source"]);
    return false;
  }
  const target = email.trim().toLowerCase();
  return rows.some((row) => row[0]?.trim().toLowerCase() === target);
}

export async function addSignupToSheet(signup: {
  email: string;
  phone: string;
  country: string;
  city: string;
}) {
  await appendRow([new Date().toISOString(), signup.email, signup.phone, signup.country, signup.city, "Website"]);
}
