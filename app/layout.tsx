import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arc · Team room",
  description:
    "From Arc CRM's onboarding: pick a team size and the room grows to seat them; invite people by email and watch them take their chairs.",
};

export const viewport: Viewport = {
  themeColor: "#121212",
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body>{children}</body>
    </html>
  );
}
