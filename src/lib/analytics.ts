declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_ID || "G-XFWQCFV4ZC";

/**
 * Safely send a custom event to Google Analytics (GA4)
 */
export function trackEvent(
  eventName: string,
  eventParams: Record<string, unknown> = {}
) {
  if (typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", eventName, eventParams);
  }
}

/**
 * Track lead submission (Brand Partners, Advertise, Careers)
 */
export function trackLeadSubmission(params: {
  inquiryType: string;
  leadSource?: string;
  role?: string;
}) {
  trackEvent("generate_lead", {
    inquiry_type: params.inquiryType,
    lead_source: params.leadSource || "Food Talk Website",
    ...(params.role ? { role: params.role } : {}),
  });
}

/**
 * Track newsletter subscription
 */
export function trackNewsletterSubscription(selectedCities: string[]) {
  trackEvent("sign_up", {
    method: "Newsletter",
    selected_cities: selectedCities.join(", "),
  });
}
