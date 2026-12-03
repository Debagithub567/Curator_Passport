import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PassportProvider } from "@/lib/state/passport-provider";
import "@/styles/globals.css";
export const metadata: Metadata = {
  title: "Curator Passport — Trust the evidence.",
  description:
    "Persistent curator identity and verifiable Uniswap v4 liquidity activity.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <PassportProvider>{children}</PassportProvider>
      </body>
    </html>
  );
}
