import { NextRequest, NextResponse } from "next/server";

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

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
    const contactName = cleanEmail.split("@")[0] || "Subscriber";

    // Direct submission to Zoho Campaigns WebOptin endpoint
    const formParams = new URLSearchParams({
      submitType: "optinCustomView",
      emailReportId: "",
      formType: "QuickForm",
      zx: "1dfae95282",
      zcvers: "2.0",
      oldListIds: "",
      mode: "OptinCreateView",
      zcld: "158b4e394f2002bf",
      zctd: "",
      document_domain: "",
      zc_Url: "njoqr-zgp4.maillist-manage.in",
      new_optin_response_in: "0",
      duplicate_optin_response_in: "0",
      zc_trackCode: "ZCFORMVIEW",
      zc_formIx: "3z46f91deba420a0099dd5dbc07037558d521619c4dc2d9d93c2406a3fe842bbf8",
      viewFrom: "URL_ACTION",
      fieldBorder: "",
      CONTACT_EMAIL: cleanEmail,
      LASTNAME: contactName,
    });

    const campaignsRes = await fetch("https://njoqr-zgp4.maillist-manage.in/weboptin.zc", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      },
      body: formParams.toString(),
    });

    if (campaignsRes.ok || campaignsRes.status === 302 || campaignsRes.status === 200) {
      return NextResponse.json({ success: true });
    }

    const errText = await campaignsRes.text().catch(() => "");
    console.error("Zoho Campaigns weboptin error:", campaignsRes.status, errText);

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
