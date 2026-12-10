import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "./providers/auth-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Biblioteca de fotocopias",
  description: "Búsqueda de fotocopias y materiales de cátedra",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>
          {children}
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </body>
    </html>
  );
}
