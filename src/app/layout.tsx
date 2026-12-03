import type { Metadata } from "next";
import Script from "next/script";
import { Poppins, Roboto } from "next/font/google";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  display: "swap",
});

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://foodtalk.in"),
  title: {
    default: "Food Talk India — Food. People. Experiences.",
    template: "%s · Food Talk India",
  },
  description:
    "Food Talk India is a food experiences platform bringing people together around food, drinks and culture.",
  openGraph: {
    title: "Food Talk India — Food. People. Experiences.",
    description:
      "A food experiences platform bringing people together around food, drinks and culture.",
    type: "website",
    locale: "en_IN",
  },
};

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Food Talk India",
  url: "https://foodtalk.in",
  sameAs: [
    "https://www.instagram.com/anthem.in/",
    "https://www.linkedin.com/company/anthemagency/",
    "https://www.instagram.com/foodtalkindia/",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${roboto.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg text-fg font-body">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
        />
        {children}
        {GA_MEASUREMENT_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());

                gtag('config', '${GA_MEASUREMENT_ID}');
              `}
            </Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
