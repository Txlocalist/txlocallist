import { Bungee, Geist_Mono, Shrikhand, Space_Grotesk, Ultra } from "next/font/google";
import "./globals.css";
import "./results/globals.css";
import ListingNavigationTracker from "@/components/ListingReturn/ListingNavigationTracker";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const shrikhand = Shrikhand({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

const bungee = Bungee({
  variable: "--font-accent",
  subsets: ["latin"],
  weight: "400",
});

const ultra = Ultra({
  variable: "--font-editorial",
  subsets: ["latin"],
  weight: "400",
});

export const metadata = {
  title: "TX Local List",
  description:
    "TX Local List with secure signup, login, and a protected admin dashboard.",
  verification: {
    google: "SQdvozvqiE2QJAzkB9VqdZcVAy8iz_7QoqGvKs2AiK0",
  },
  icons: {
    icon: [{ url: "/favicon.webp", type: "image/webp" }],
    shortcut: "/favicon.webp",
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${geistMono.variable} ${shrikhand.variable} ${bungee.variable} ${ultra.variable}`}
    >
      <head>
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NT8MWJMK" />
        <script
          dangerouslySetInnerHTML={{
            __html: "window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());",
          }}
        />
      </head>
      <body suppressHydrationWarning={true}>
        <ListingNavigationTracker />
        {children}
      </body>
    </html>
  );
}
