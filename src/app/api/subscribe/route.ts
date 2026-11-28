import { NextRequest, NextResponse } from "next/server";

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

async function getAccessToken(): Promise<string> {
  const clientId = process.env.ZOHO_CLIENT_ID;
  const clientSecret = process.env.ZOHO_CLIENT_SECRET;
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Zoho credentials not configured.");
  }

  const res = await fetch("https://accounts.zoho.in/oauth/v2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  });

  const data = await res.json();
  if (!data.access_token) {
    throw new Error("Failed to get Zoho access token: " + JSON.stringify(data));
  }
  return data.access_token;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, phone, country, selectedCities } = body;

    if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      return NextResponse.json({ error: "Please provide a valid email address." }, { status: 400 });
    }

    let contactPhone = "";
    if (phone && typeof phone === "string") {
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 16) {
        return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });
      }
      contactPhone = phone.trim();
    }

    const cleanEmail = email.trim().toLowerCase();
    const contactName = cleanEmail.split("@")[0] || "Subscriber";

    const cityList =
      selectedCities && Array.isArray(selectedCities) && selectedCities.length > 0
        ? selectedCities.join(", ")
        : "";

    const descriptionParts = [
      "Newsletter Subscription via Food Talk Website",
      cityList ? `Cities: ${cityList}` : null,
      country ? `Country: ${country}` : null,
    ].filter(Boolean);
    const description = descriptionParts.join("\n");

    const accessToken = await getAccessToken();
    const apiDomain = process.env.ZOHO_API_DOMAIN || "https://www.zohoapis.in";
    const ownerId = process.env.ZOHO_LEAD_OWNER_ID;

    // Post to Zoho CRM Leads (triggers sync to Zoho Campaigns)
    const zohoRes = await fetch(`${apiDomain}/crm/v2/Leads`, {
      method: "POST",
      headers: {
        Authorization: `Zoho-oauthtoken ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [
          {
            Last_Name: contactName,
            Email: cleanEmail,
            Company: "Food Talk Subscriber",
            Phone: contactPhone,
            City: cityList,
            Country: country || "India",
            Description: description,
            Lead_Source: "Food Talk Newsletter",
            Lead_Status: "Not Contacted",
            LEADCF1: "Food Talk",
            ...(ownerId ? { Owner: { id: ownerId } } : {}),
          },
        ],
        // Upsert based on email so existing leads get updated rather than failing
        duplicate_check_fields: ["Email"],
      }),
    });

    const zohoData = await zohoRes.json();
    if (
      zohoData.data?.[0]?.status === "success" ||
      zohoData.data?.[0]?.code === "SUCCESS"
    ) {
      return NextResponse.json({ success: true });
    }

    // Even if duplicate record was updated/already exists
    if (zohoData.data?.[0]?.code === "DUPLICATE_DATA") {
      return NextResponse.json({ success: true });
    }

    console.error("Zoho CRM response error:", zohoData);
    return NextResponse.json(
      { error: "Failed to subscribe. Please try again." },
      { status: 500 }
    );
  } catch (err: unknown) {
    console.error("Subscribe error:", err);
    const message = err instanceof Error ? err.message : "Failed to subscribe";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
