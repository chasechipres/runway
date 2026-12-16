import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Finance Coach", description: "Your money, on your own computer" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
