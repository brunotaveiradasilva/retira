import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// next/font baixa a fonte no build e serve do próprio site (sem chamar o Google no navegador).
// A Archivo é variável também na LARGURA (eixo "wdth", de 62% a 125%): uma família só faz
// os títulos largos e os números estreitos das etiquetas. `axes` pede esse eixo extra.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  // Cada página pode definir só o título dela; o template completa: "Materiais · Retira".
  title: {
    default: "Retira · Almoxarifado",
    template: "%s · Retira",
  },
  description: "Saiba com quem está cada material da sua empresa.",
};

// O layout raiz envolve TODAS as páginas. `children` é a página da rota atual.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${archivo.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        {/* Onde aparecem os avisos rápidos (toast.success / toast.error). */}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
