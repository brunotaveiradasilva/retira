import Link from "next/link";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EstadoBadge } from "@/components/app/badges";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Suspense } from "react";
import {
  BarraDeFiltros,
  CampoBusca,
  FiltroSelect,
} from "@/components/app/filtros-url";
import {
  listarMateriais,
  unidadesEmprestadasPorMaterial,
} from "@/lib/consultas";
import { lerOpcao, lerTexto } from "@/lib/filtros";
import { nomeDoEstado } from "@/lib/formatar";
import { agora } from "@/lib/empresa-atual";
import { quantidadeDisponivel } from "@/lib/regras";
import type { EstadoMaterial } from "@/types";
import { Codigo } from "@/components/app/codigo";

export const metadata: Metadata = { title: "Materiais" };

const ESTADOS = Object.keys(nomeDoEstado) as EstadoMaterial[];

export default async function MateriaisPage({
  searchParams,
}: PageProps<"/materiais">) {
  // /materiais?busca=fur&estado=BOM → cada parte vira um filtro no banco.
  const parametros = await searchParams;
  const filtro = {
    busca: lerTexto(parametros.busca),
    estado: lerOpcao(parametros.estado, ESTADOS), // valor fora da lista → sem filtro
  };
  const filtrando = Boolean(filtro.busca || filtro.estado);

  // Duas consultas independentes: em paralelo.
  const hoje = await agora();
  const [materiais, emprestadas] = await Promise.all([
    listarMateriais(filtro),
    unidadesEmprestadasPorMaterial(hoje),
  ]);

  return (
    <>
      <PageHeader
        titulo="Materiais"
        descricao={
          filtrando
            ? `${materiais.length} encontrado(s)`
            : `${materiais.length} materiais cadastrados`
        }
        acoes={
          <Link href="/materiais/novo" className={buttonVariants()}>
            <Plus aria-hidden="true" /> Novo material
          </Link>
        }
      />

      {/* Os filtros são Client Components que leem a URL (useSearchParams):
          precisam de um Suspense em volta. */}
      <Suspense>
        <BarraDeFiltros>
          <CampoBusca placeholder="Buscar por nome, código ou patrimônio" />
          <FiltroSelect
            parametro="estado"
            rotulo="Filtrar por estado"
            opcoes={[
              { valor: "", rotulo: "Qualquer estado" },
              ...ESTADOS.map((estado) => ({
                valor: estado,
                rotulo: nomeDoEstado[estado],
              })),
            ]}
          />
        </BarraDeFiltros>
      </Suspense>

      {materiais.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          {filtrando
            ? "Nenhum material com esses filtros."
            : "Nenhum material cadastrado ainda."}
        </p>
      ) : (
        <div className="bg-card rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Material</TableHead>
                <TableHead className="text-right">Disponível</TableHead>
                <TableHead className="hidden sm:table-cell">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {materiais.map((material) => {
                const disponivel = quantidadeDisponivel(
                  material,
                  emprestadas.get(material.id) ?? 0,
                );
                return (
                  <TableRow key={material.id}>
                    <TableCell>
                      <Codigo numero={material.numero} className="mr-2" />
                      <Link
                        href={`/materiais/${material.id}`}
                        className="font-medium hover:underline"
                      >
                        {material.nome}
                      </Link>
                      {material.codigo && (
                        <div className="text-muted-foreground text-xs">
                          Patrimônio {material.codigo}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span
                        className={
                          disponivel === 0 ? "text-muted-foreground" : ""
                        }
                      >
                        {disponivel}
                      </span>
                      <span className="text-muted-foreground">
                        {" "}
                        / {material.quantidade}
                      </span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <EstadoBadge estado={material.estado} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
