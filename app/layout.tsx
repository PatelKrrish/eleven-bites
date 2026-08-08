import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "@/components/store";
import { Header } from "@/components/header";

export const metadata: Metadata = { title: "Eleven Bites", description: "Fresh coffee, good food, easy ordering." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        <StoreProvider>
          <Header />
          {children}
        </StoreProvider>
      </body>
    </html>
  );
}
