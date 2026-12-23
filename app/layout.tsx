import type { Metadata } from "next";
import WinterTheme from "../src/features/seasonal/winter-theme.tsx";
import "./globals.css";

export const metadata: Metadata = {
  title: "Спільно — тестовий простір",
  robots: { index: false, follow: false },
  description: "Розклад, завдання та відвідуваність університетської групи в одному місці.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk">
      <head>
        <link rel="stylesheet" href="/fonts/inter.css" />
      </head>
      <body className="antialiased">
        <WinterTheme>{children}</WinterTheme>
      </body>
    </html>
  );
}
