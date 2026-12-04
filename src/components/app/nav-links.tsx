"use client";
// ↑ Este componente precisa saber a URL atual (usePathname), e hooks só rodam no navegador.
// Por isso ele é um Client Component. O resto da barra lateral continua no servidor.

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarDays,
  LayoutDashboard,
  Package,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type ItemDeMenu = {
  href: string;
  rotulo: string;
  icone: LucideIcon; // o tipo de um componente de ícone do lucide
};

const itens: ItemDeMenu[] = [
  { href: "/painel", rotulo: "Painel", icone: LayoutDashboard },
  { href: "/materiais", rotulo: "Materiais", icone: Package },
  { href: "/colaboradores", rotulo: "Colaboradores", icone: Users },
  { href: "/emprestimos", rotulo: "Empréstimos", icone: ArrowLeftRight },
  { href: "/calendario", rotulo: "Calendário", icone: CalendarDays },
];

type NavLinksProps = {
  /** "vertical" na barra lateral (computador), "horizontal" na barra do topo (celular). */
  direcao?: "vertical" | "horizontal";
};

// O menu exportado. Em rotas como /materiais/[id] o endereço só é conhecido quando alguém
// acessa, então o Next pede um <Suspense> em volta de quem lê a URL (usePathname).
// Enquanto isso, o fallback desenha o mesmo menu sem nenhum item aceso.
export function NavLinks({ direcao = "vertical" }: NavLinksProps) {
  return (
    <Suspense fallback={<Menu direcao={direcao} pathname={null} />}>
      <MenuComRotaAtual direcao={direcao} />
    </Suspense>
  );
}

function MenuComRotaAtual({ direcao = "vertical" }: NavLinksProps) {
  const pathname = usePathname();
  return <Menu direcao={direcao} pathname={pathname} />;
}

// Só desenha: recebe a rota atual (ou null) por prop.
function Menu({
  direcao = "vertical",
  pathname,
}: NavLinksProps & { pathname: string | null }) {
  return (
    <nav
      className={cn(
        "flex gap-1",
        direcao === "vertical"
          ? "flex-col"
          : "[scrollbar-width:none] overflow-x-auto",
      )}
    >
      {itens.map((item) => {
        // Ativo na própria página e nas de dentro: /materiais/m1 acende "Materiais".
        const ativo =
          pathname !== null &&
          (pathname === item.href || pathname.startsWith(item.href + "/"));
        // Componente guardado numa variável precisa começar com letra maiúscula pra virar <Icone />.
        const Icone = item.icone;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={ativo ? "page" : undefined}
            className={cn(
              // O menu fica no "quadro" verde-escuro (cores sidebar-*).
              "relative flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              // A faixa amarela de demarcação marca onde você está: na lateral (computador)
              // ou embaixo (celular). `before:` desenha um elemento extra só com CSS.
              "before:bg-demarcacao before:absolute before:rounded-full before:opacity-0 before:transition-opacity",
              direcao === "vertical"
                ? "before:inset-y-2 before:-left-4 before:w-1"
                : "before:inset-x-3 before:bottom-0 before:h-[3px]",
              ativo
                ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium before:opacity-100"
                : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}
          >
            <Icone className="size-4" aria-hidden="true" />
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
