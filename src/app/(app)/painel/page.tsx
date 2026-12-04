import Link from "next/link";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowLeftRight,
  Package,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ListaEmprestimos } from "@/components/app/lista-emprestimos";
import { PageHeader } from "@/components/app/page-header";
import {
  listarEmprestimos,
  materiaisMaisEmprestados,
  resumoDoPainel,
} from "@/lib/consultas";
import { agora } from "@/lib/empresa-atual";
import { formatarData } from "@/lib/formatar";
import { estaAtrasado, venceEmBreve } from "@/lib/regras";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Painel" };

export default async function PainelPage() {
  const hoje = await agora();
  const [resumo, abertos, maisEmprestados] = await Promise.all([
    resumoDoPainel(hoje),
    listarEmprestimos({ abertos: true }),
    materiaisMaisEmprestados(),
  ]);

  // Os atrasados mais antigos primeiro: são os mais urgentes de cobrar.
  const atrasados = abertos
    .filter((emprestimo) => estaAtrasado(emprestimo, hoje))
    .sort(
      (a, b) =>
        (a.previsaoDevolucao?.getTime() ?? 0) -
        (b.previsaoDevolucao?.getTime() ?? 0),
    );
  const vencendo = abertos.filter((emprestimo) =>
    venceEmBreve(emprestimo, hoje, 3),
  );
  const maiorQuantidade = maisEmprestados[0]?.unidades ?? 0;

  return (
    <>
      <PageHeader
        titulo="Painel"
        descricao={`Situação em ${formatarData(hoje)}`}
      />

      {/* Os 4 indicadores numa régua só, separados por linhas de 1px (não 4 cartões soltos).
          O truque: o fundo do grid é a cor da borda e `gap-px` deixa ela aparecer entre as células.
          Cada indicador leva à lista já filtrada (o filtro mora na URL). */}
      <div className="bg-border mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border lg:grid-cols-4">
        <Indicador
          rotulo="Empréstimos abertos"
          valor={resumo.emprestimosAbertos}
          icone={ArrowLeftRight}
          href="/emprestimos"
        />
        <Indicador
          rotulo="Atrasados"
          valor={resumo.atrasados}
          icone={AlertTriangle}
          alerta={resumo.atrasados > 0}
          href="/emprestimos?situacao=atrasados"
        />
        <Indicador
          rotulo="Unidades fora"
          valor={resumo.unidadesFora}
          icone={Package}
          href="/materiais"
        />
        <Indicador
          rotulo="Colaboradores com material"
          valor={resumo.colaboradoresComMaterial}
          icone={Users}
          href="/colaboradores"
        />
      </div>

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-medium">
            Atrasados
            {atrasados.length > 0 && (
              <span className="text-destructive text-sm font-normal">
                precisam ser cobrados
              </span>
            )}
          </h2>
          {atrasados.length > 5 && (
            <Link
              href="/emprestimos?situacao=atrasados"
              className="text-primary text-sm hover:underline"
            >
              Ver todos ({atrasados.length})
            </Link>
          )}
        </div>
        <ListaEmprestimos
          emprestimos={atrasados.slice(0, 5)}
          hoje={hoje}
          vazio="Nenhum atraso."
        />
      </section>

      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <section>
          <h2 className="mb-3 font-medium">Vencem nos próximos 3 dias</h2>
          <ListaEmprestimos
            emprestimos={vencendo}
            hoje={hoje}
            vazio="Nada vencendo nos próximos dias."
          />
        </section>

        <section>
          <h2 className="mb-3 font-medium">Mais emprestados</h2>
          {maisEmprestados.length === 0 ? (
            <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
              Nenhuma retirada ainda.
            </p>
          ) : (
            <ol className="bg-card flex flex-col gap-3 rounded-xl border p-4">
              {maisEmprestados.map((material) => (
                <li key={material.id}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <Link
                      href={`/materiais/${material.id}`}
                      className="truncate hover:underline"
                    >
                      {material.nome}
                    </Link>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {material.unidades} un. · {material.retiradas}{" "}
                      {material.retiradas === 1 ? "retirada" : "retiradas"}
                    </span>
                  </div>
                  {/* Barra proporcional ao maior: só uma div com largura em %. */}
                  <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{
                        width: `${(material.unidades / maiorQuantidade) * 100}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

type IndicadorProps = {
  rotulo: string;
  valor: number;
  icone: LucideIcon;
  href: string;
  alerta?: boolean;
};

function Indicador({
  rotulo,
  valor,
  icone: Icone,
  href,
  alerta = false,
}: IndicadorProps) {
  return (
    <Link
      href={href}
      className={cn(
        "bg-card hover:bg-muted flex flex-col justify-between gap-3 p-4 transition-colors focus-visible:-outline-offset-2 md:p-5",
        // Com atraso, a célula ganha uma faixa vermelha em cima: chama o olho sem pintar tudo.
        alerta && "shadow-[inset_0_3px_0_var(--destructive)]",
      )}
    >
      <div className="text-muted-foreground flex items-start justify-between gap-2 text-sm leading-snug">
        {rotulo}
        <Icone
          className={cn("mt-0.5 size-4 shrink-0", alerta && "text-destructive")}
          aria-hidden="true"
        />
      </div>
      {/* Número grande e estreito (Archivo em 75% de largura), como num contador. */}
      <div
        className={cn(
          "text-5xl leading-none font-semibold [font-stretch:75%] tabular-nums",
          alerta && "text-destructive",
        )}
      >
        {valor}
      </div>
    </Link>
  );
}
