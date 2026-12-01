import type { Metadata } from "next";
import "./globals.css";
import { cookies } from 'next/headers';

const siteUrl = "https://officia-mena.com";

export const metadata: Metadata = {
  title: {
    default: "Officia MENA | منصة محاسبية ذكية للشركات في الشرق الأوسط",
    template: "%s | Officia MENA",
  },
  description: "مساحة عمل عربية مدعومة بالذكاء الاصطناعي لإدارة الفواتير والمصروفات والمخزون والرواتب للشركات في منطقة الشرق الأوسط.",
  keywords: ["محاسبة", "ERP", "ZATCA", "الشرق الأوسط", "ذكاء اصطناعي", "فوترة إلكترونية", "إدارة مالية", "السعودية", "برنامج محاسبة"],
  authors: [{ name: "Agri Nexus Ltd", url: "https://agrinexus.eu" }],
  metadataBase: new URL(siteUrl),
  openGraph: {
    title: "Officia MENA | منصة محاسبية ذكية للشركات في الشرق الأوسط",
    description: "مساحة عمل عربية مدعومة بالذكاء الاصطناعي لإدارة الفواتير والمصروفات والمخزون والرواتب.",
    url: siteUrl,
    siteName: "Officia MENA",
    locale: "ar_SA",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Officia MENA | منصة محاسبية ذكية",
    description: "مساحة عمل عربية مدعومة بالذكاء الاصطناعي لإدارة الفواتير والمصروفات والمخزون والرواتب.",
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: siteUrl,
  },
};

// Cache-bust: clean redeploy
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = (await cookies()).get('officia_locale')?.value === 'en' ? 'en' : 'ar';
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} className="dark">
      <body className="antialiased bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
