import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { NavLinks } from "@/components/app/nav-links";
import {
  UsuarioMenu,
  UsuarioMenuCarregando,
} from "@/components/app/usuario-menu";

// A pasta "(app)" entre parênteses é um ROUTE GROUP: agrupa as páginas do sistema
// pra elas dividirem este layout, mas NÃO entra na URL. /painel, não /app/painel.
// A página inicial (src/app/page.tsx) fica fora do grupo, então não tem barra lateral.
//
// O layout NÃO lê a sessão diretamente (nada de `await` aqui no topo): se lesse,
// a página inteira esperaria o banco. Só o <UsuarioMenu> lê, dentro do seu Suspense.

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh flex-1 flex-col md:flex-row">
      {/* Computador: barra lateral fixa à esquerda */}
      {/* O menu é o "quadro de ferramentas": verde-escuro, preso à esquerda enquanto a página rola. */}
      <aside className="bg-sidebar text-sidebar-foreground sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-8 p-4 md:flex print:hidden">
        <Link href="/painel" className="px-2 pt-2">
          <Logo size={28} tom="quadro" />
        </Link>
        <NavLinks />
        <div className="border-sidebar-border mt-auto border-t pt-4">
          <Suspense fallback={<UsuarioMenuCarregando />}>
            <UsuarioMenu />
          </Suspense>
        </div>
      </aside>

      {/* Celular: logo + usuário no topo, menu rolável embaixo */}
      <header className="bg-sidebar text-sidebar-foreground sticky top-0 z-10 flex flex-col gap-2 px-4 pt-3 pb-2 md:hidden print:hidden">
        <div className="flex items-center justify-between gap-4">
          <Link href="/painel">
            <Logo size={24} tom="quadro" />
          </Link>
          <div className="max-w-[60%] flex-1">
            <Suspense fallback={<UsuarioMenuCarregando />}>
              <UsuarioMenu />
            </Suspense>
          </div>
        </div>
        <NavLinks direcao="horizontal" />
      </header>

      {/* children = a página da rota atual (painel, materiais...) */}
      <main className="flex-1 px-4 py-6 md:px-10 md:py-10 print:p-0">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
