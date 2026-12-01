import type { Emprestimo, ItemEmprestimo, Material } from "@/types";

// Regras puras: recebem dados e devolvem uma resposta. Não falam com o banco.
// Por isso dá pra usar em qualquer tela e, na fase 7, testar sem precisar de banco.

// Pick<Tipo, "campo"> = só os campos que a função usa. Assim ela aceita um
// Emprestimo completo, um com relações incluídas, ou um objeto montado num teste.

export function estaAberto(emprestimo: Pick<Emprestimo, "status">): boolean {
  return emprestimo.status !== "DEVOLVIDO";
}

export function estaAtrasado(
  emprestimo: Pick<Emprestimo, "status" | "previsaoDevolucao">,
  hoje: Date,
): boolean {
  if (!estaAberto(emprestimo) || !emprestimo.previsaoDevolucao) return false;
  return emprestimo.previsaoDevolucao < hoje;
}

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/** Há quantos dias está atrasado (0 se não está). Conta dias inteiros, arredondando pra cima. */
export function diasDeAtraso(
  emprestimo: Pick<Emprestimo, "status" | "previsaoDevolucao">,
  hoje: Date,
): number {
  if (!estaAtrasado(emprestimo, hoje) || !emprestimo.previsaoDevolucao)
    return 0;
  return Math.ceil(
    (hoje.getTime() - emprestimo.previsaoDevolucao.getTime()) / UM_DIA_MS,
  );
}

/** Vence (ainda não venceu) dentro dos próximos `dias` dias? */
export function venceEmBreve(
  emprestimo: Pick<Emprestimo, "status" | "previsaoDevolucao">,
  hoje: Date,
  dias = 3,
): boolean {
  if (!estaAberto(emprestimo) || !emprestimo.previsaoDevolucao) return false;
  const limite = new Date(hoje.getTime() + dias * UM_DIA_MS);
  return (
    emprestimo.previsaoDevolucao >= hoje &&
    emprestimo.previsaoDevolucao <= limite
  );
}

/** Soma as unidades que ainda não voltaram (opcionalmente só de um material). */
export function unidadesPendentes(
  emprestimos: {
    status: Emprestimo["status"];
    itens: Pick<ItemEmprestimo, "materialId" | "quantidade" | "devolvidoEm">[];
  }[],
  materialId?: string,
): number {
  return emprestimos
    .filter(estaAberto)
    .flatMap((emprestimo) => emprestimo.itens)
    .filter((item) => !item.devolvidoEm)
    .filter((item) => !materialId || item.materialId === materialId)
    .reduce((soma, item) => soma + item.quantidade, 0);
}

/**
 * O material já saiu? Um empréstimo com retirada marcada pra frente é uma RESERVA:
 * o material continua na prateleira (e pode ser emprestado pra antes disso).
 */
export function jaRetirado(
  emprestimo: Pick<Emprestimo, "retiradoEm">,
  hoje: Date,
): boolean {
  return emprestimo.retiradoEm <= hoje;
}

/** Um uso de material no tempo: `fim` null = sem data pra voltar. */
export type Uso = { inicio: Date; fim: Date | null; quantidade: number };

/**
 * Maior número de unidades ocupadas AO MESMO TEMPO dentro do período [inicio, fim].
 * Ex.: material reservado de 16/12 a 11/01 → pico 0 entre 01/12 e 15/12,
 * pico 1 entre 10/12 e 20/12.
 *
 * Por que "pico" e não "soma"? Dois empréstimos que não se cruzam (01–05 e 10–15)
 * usam a mesma unidade em momentos diferentes: um período de 01 a 15 precisa de 1, não de 2.
 * O pico sempre acontece no começo de algum uso (ou no começo do período), então basta
 * olhar esses instantes.
 */
export function picoDeUso(usos: Uso[], inicio: Date, fim: Date | null): number {
  const relevantes = usos.filter(
    (uso) =>
      (fim === null || uso.inicio <= fim) &&
      (uso.fim === null || uso.fim >= inicio),
  );
  const instantes = [
    inicio,
    ...relevantes.map((uso) => uso.inicio).filter((data) => data > inicio),
  ];
  const ocupadasEm = (instante: Date) =>
    relevantes
      .filter(
        (uso) =>
          uso.inicio <= instante && (uso.fim === null || uso.fim >= instante),
      )
      .reduce((soma, uso) => soma + uso.quantidade, 0);
  return Math.max(0, ...instantes.map(ocupadasEm));
}

/** Quantas unidades podem sair agora. Material que não está BOM não sai. */
export function quantidadeDisponivel(
  material: Pick<Material, "estado" | "quantidade">,
  emprestado: number,
): number {
  if (material.estado !== "BOM") return 0;
  return Math.max(material.quantidade - emprestado, 0);
}
