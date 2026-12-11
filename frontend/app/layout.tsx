import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "./providers/auth-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Biblioteca de fotocopias",
  description: "Búsqueda de fotocopias y materiales de cátedra",
};

/**
 * Script anti-flash: corre antes del primer paint y deja la clase `dark`
 * y el `data-theme` correctos según `localStorage.theme`.
 * Ojo: en la referencia este código va dentro de un `<template>`, pero el
 * HTML compilado de esa app lo emite como texto inerte (sin etiqueta
 * `<script>`) y nunca se ejecuta; acá va como `<script>` real en el
 * `<head>` para que efectivamente corra antes de pintar.
 */
const themeScript = `(function(){try{var k=localStorage.getItem('theme');var ok=['light','dark','navy','gray','black'];var a=ok.indexOf(k)>=0?k:null;var d=a?a!=='light':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d);if(a==='navy'||a==='gray'||a==='black'){document.documentElement.setAttribute('data-theme',a);}}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body suppressHydrationWarning>
        <AuthProvider>
          {children}
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </body>
    </html>
  );
}
