import { NextRequest, NextResponse } from "next/server";
import { getAccessToken } from "@/lib/zoho";
import { addSignupToSheet, isEmailInSheet } from "@/lib/googleSheets";

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  // 10-digit Indian number without country code
  if (digits.length === 10) {
    return `91${digits}`;
  }
  // 11 digits starting with 0 (e.g. 09876543210)
  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

async function subscribeToCampaigns(
  credentials: Parameters<typeof getAccessToken>[0],
  listKey: string,
  contactInfo: Record<string, string>,
) {
  const accessToken = await getAccessToken(credentials);
  const res = await fetch("https://campaigns.zoho.in/api/v1.1/json/listsubscribe", {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      resfmt: "JSON",
      listkey: listKey,
      contactinfo: JSON.stringify(contactInfo),
    }),
  });
  // Zoho reports failures in the body, often with HTTP 200.
  const data = await res.json();
  if (data.status !== "success") {
    console.error("Zoho Campaigns subscribe error:", JSON.stringify(data));
    return false;
  }
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, phone, country, selectedCities } = body;

    if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      return NextResponse.json({ error: "Please provide a valid email address." }, { status: 400 });
    }

    if (phone && typeof phone === "string") {
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 16) {
        return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });
      }
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone ? formatPhone(String(phone)) : "";
    const city = Array.isArray(selectedCities) ? selectedCities.join(", ") : "";

    const clientId = process.env.ZOHO_CAMPAIGNS_CLIENT_ID;
    const clientSecret = process.env.ZOHO_CAMPAIGNS_CLIENT_SECRET;
    const refreshToken = process.env.ZOHO_CAMPAIGNS_REFRESH_TOKEN;
    const listKey = process.env.ZOHO_CAMPAIGNS_LIST_KEY;
    // No fallback: newsletter signups must never become CRM leads.
    if (!clientId || !clientSecret || !refreshToken || !listKey) {
      console.error("Zoho Campaigns is not configured.");
      return NextResponse.json({ error: "Failed to subscribe. Please try again." }, { status: 500 });
    }

    // The sheet is a record of website signups; it must never block a signup.
    let alreadyRegistered = false;
    try {
      alreadyRegistered = await isEmailInSheet(cleanEmail);
    } catch (err) {
      console.error("Signup sheet lookup failed:", err);
    }

    if (alreadyRegistered) {
      return NextResponse.json({ success: true, alreadyRegistered: true });
    }

    // No name is sent, so an existing contact's name is never replaced.
    const subscribed = await subscribeToCampaigns({ clientId, clientSecret, refreshToken }, listKey, {
      "Contact Email": cleanEmail,
      ...(cleanPhone ? { Phone: `+${cleanPhone}` } : {}),
      ...(city ? { City: city } : {}),
      ...(typeof country === "string" && country ? { Country: country } : {}),
    });

    if (!subscribed) {
      return NextResponse.json({ error: "Failed to subscribe. Please try again." }, { status: 500 });
    }

    try {
      await addSignupToSheet({
        email: cleanEmail,
        phone: cleanPhone ? `+${cleanPhone}` : "",
        country: typeof country === "string" ? country : "",
        city,
      });
    } catch (err) {
      console.error("Signup sheet append failed:", err);
    }

    return NextResponse.json({ success: true, alreadyRegistered: false });
  } catch (err: unknown) {
    console.error("Subscribe error:", err);
    return NextResponse.json({ error: "Failed to subscribe. Please try again." }, { status: 500 });
  }
}
