import type { Metadata } from "next";
import type { ReactNode } from "react";

import "@/shared/ui/globals.css";
import { fontVariables } from "@/shared/ui/fonts";
import { StoreProvider } from "@/store/provider";

export const metadata: Metadata = {
  title: "Security Cam Sim",
  description: "Simula cámaras de seguridad, cobertura y cableado sobre un modelo 3D de tu sala.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${fontVariables} app-scrollbar`}>
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
