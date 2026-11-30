import { NextRequest, NextResponse } from "next/server";
import { getAccessToken } from "@/lib/zoho";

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
    const ownerId = process.env.ZOHO_LEAD_OWNER_ID;

    const accessToken = await getAccessToken();
    const apiDomain = process.env.ZOHO_API_DOMAIN || "https://www.zohoapis.in";

    const sendToZoho = async (method: "POST" | "PUT", path: string, payload: object) => {
      const res = await fetch(`${apiDomain}/crm/v2/${path}`, {
        method,
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      return data.data?.[0] ?? data;
    };

    // Empty values are omitted so a re-subscribe never blanks saved data.
    const contactFields = {
      ...(cleanPhone ? { Phone: `+${cleanPhone}` } : {}),
      ...(city ? { City: city } : {}),
      ...(typeof country === "string" && country ? { Country: country } : {}),
    };

    // Zoho accepts repeat emails on a plain create, so upsert is what finds an existing lead.
    // Only contact details are sent: an existing lead may be in a sales pipeline.
    let result = await sendToZoho("POST", "Leads/upsert", {
      data: [{ Email: cleanEmail, ...contactFields }],
      duplicate_check_fields: ["Email"],
      trigger: [],
    });

    const newLead = {
      Last_Name: cleanEmail.split("@")[0] || "Subscriber",
      Email: cleanEmail,
      Company: "Food Talk Subscriber",
      Lead_Source: "Food Talk Newsletter",
      Lead_Status: "Not Contacted",
      LEADCF1: "Food Talk",
      ...contactFields,
      ...(ownerId ? { Owner: { id: ownerId } } : {}),
    };
    const triggers = ["approval", "workflow", "blueprint"];

    // No existing lead: Zoho either rejects the partial record or inserts it, so complete it.
    if (result.code === "MANDATORY_NOT_FOUND") {
      result = await sendToZoho("POST", "Leads", { data: [newLead], trigger: triggers });
    } else if (result.action === "insert" && result.details?.id) {
      result = await sendToZoho("PUT", `Leads/${result.details.id}`, {
        data: [newLead],
        trigger: triggers,
      });
    }

    if (result.status !== "success") {
      console.error("Zoho newsletter lead error:", JSON.stringify(result));
      return NextResponse.json({ error: "Failed to subscribe. Please try again." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Subscribe error:", err);
    return NextResponse.json({ error: "Failed to subscribe. Please try again." }, { status: 500 });
  }
}
