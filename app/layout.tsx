import type { Metadata, Viewport } from "next";
import Script from "next/script";
import SiteChrome from "./components/SiteChrome";
import ForgeAtmosphere from "./components/ForgeAtmosphere";
import { absoluteUrl, siteConfig } from "./site-config";
import "@fontsource-variable/cinzel/wght.css";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import "./forge-theme.css";

const defaultTitle = "Dreki Solutions | Social Media Marketing and Branding for Small Businesses";
const defaultDescription =
  "More customers find you. Dreki Solutions helps owner-led small businesses with a free audit, brand, and monthly social content.";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: {
    default: defaultTitle,
    template: "%s | Dreki Solutions",
  },
  description: defaultDescription,
  applicationName: siteConfig.name,
  authors: [{ name: "Dreki Solutions LLC", url: siteConfig.siteUrl }],
  creator: "Dreki Solutions LLC",
  publisher: "Dreki Solutions LLC",
  category: "Marketing",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
  openGraph: {
    type: "website",
    siteName: "Dreki Solutions",
    title: defaultTitle,
    description: defaultDescription,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Dreki Solutions",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: defaultTitle,
    description: defaultDescription,
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#090909",
  colorScheme: "dark",
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: siteConfig.legalName,
      url: absoluteUrl("/"),
      logo: absoluteUrl("/brand/dreki-icon-1024.webp"),
      email: "brett@dreki-solutions.com",
      telephone: "+1-517-215-7573",
      founder: { "@type": "Person", name: "Brett Moser" },
    },
    {
      "@type": "Service",
      name: "Social media marketing",
      serviceType: "Social media marketing",
      areaServed: "US",
      provider: {
        "@type": "Organization",
        name: siteConfig.legalName,
        email: "brett@dreki-solutions.com",
      },
    },
  ],
};

const serializedStructuredData = JSON.stringify(structuredData).replace(
  /</g,
  "\\u003c",
);

const analyticsToken =
  process.env.NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN?.trim();

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="dreki-forge">
        <SiteChrome>{children}</SiteChrome>
        <ForgeAtmosphere />
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-9NPJ7GQ70H"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-9NPJ7GQ70H');
          `}
        </Script>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializedStructuredData }}
        />
        {analyticsToken ? (
          <Script
            id="cloudflare-web-analytics"
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: analyticsToken })}
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}
