import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { fimDoDia, inicioDoDia, meioDoDia, paraInputDate } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { picoDeUso, type Uso } from "@/lib/regras";
import type { DevolucaoInput, RetiradaInput } from "@/schemas/emprestimo";
import { RegraDeNegocioError } from "./erros";

// O CORAÇÃO DO SISTEMA: retirada e devolução.
//
// As duas operações mexem em várias linhas ao mesmo tempo (empréstimo, itens, material),
// então rodam dentro de uma TRANSAÇÃO: ou tudo é gravado, ou nada é.

/**
 * Registra uma retirada.
 * Regras: colaborador ativo e da empresa; material da empresa e em estado BOM;
 * unitário sai de 1 em 1; não sai mais do que está livre NO PERÍODO pedido; prazo não pode ser no passado.
 * Retirada marcada pra frente é uma reserva: só ocupa o material a partir daquele dia.
 */
export async function registrarRetirada(
  empresaId: string,
  dados: RetiradaInput,
  agora: Date,
) {
  // Retirada hoje → guarda a hora exata. Outro dia (registrando depois, ou agendando) →
  // início daquele dia.
  const retiradoEm =
    dados.retiradoEm === paraInputDate(agora)
      ? agora
      : inicioDoDia(dados.retiradoEm);
  const previsaoDevolucao = dados.previsaoDevolucao
    ? fimDoDia(dados.previsaoDevolucao)
    : null;
  if (previsaoDevolucao && previsaoDevolucao < agora) {
    throw new RegraDeNegocioError(
      "O prazo de devolução não pode ser no passado.",
      "previsaoDevolucao",
    );
  }

  // $transaction(async (tx) => ...) — "transação interativa":
  // tudo que usar `tx` aqui dentro faz parte da mesma transação.
  return prisma.$transaction(async (tx) => {
    const colaborador = await tx.colaborador.findFirst({
      where: { id: dados.colaboradorId, empresaId },
    });
    if (!colaborador) {
      throw new RegraDeNegocioError(
        "Colaborador não encontrado.",
        "colaboradorId",
      );
    }
    if (!colaborador.ativo) {
      throw new RegraDeNegocioError(
        `${colaborador.nome} está desativado(a) e não pode retirar material.`,
        "colaboradorId",
      );
    }

    const ids = dados.itens.map((item) => item.materialId);

    // TRAVA as linhas desses materiais até o fim da transação (SELECT ... FOR UPDATE).
    // Sem isso, duas retiradas ao mesmo tempo poderiam ver "1 disponível" e levar
    // as duas a última unidade. Com a trava, a segunda espera a primeira terminar.
    // É SQL "cru": o Prisma não tem FOR UPDATE no findMany.
    await tx.$queryRaw`SELECT id FROM materiais WHERE id IN (${Prisma.join(ids)}) FOR UPDATE`;

    const materiais = await tx.material.findMany({
      where: { id: { in: ids }, empresaId },
    });
    const usos = await usosPendentes(tx, ids, agora);

    for (const item of dados.itens) {
      const material = materiais.find((m) => m.id === item.materialId);
      if (!material) {
        throw new RegraDeNegocioError("Material não encontrado.", "itens");
      }
      if (material.estado !== "BOM") {
        throw new RegraDeNegocioError(
          `"${material.nome}" não está em bom estado e não pode sair.`,
          "itens",
        );
      }
      if (material.controle === "UNITARIO" && item.quantidade !== 1) {
        throw new RegraDeNegocioError(
          `"${material.nome}" é unitário: sai 1 por vez.`,
          "itens",
        );
      }
      // Quantas unidades já estão ocupadas (emprestadas ou reservadas) em algum
      // momento do período desta retirada. Sem prazo de devolução = período sem fim.
      const ocupadas = picoDeUso(
        usos.get(material.id) ?? [],
        retiradoEm,
        previsaoDevolucao,
      );
      const disponivel = material.quantidade - ocupadas;
      if (item.quantidade > disponivel) {
        throw new RegraDeNegocioError(
          disponivel <= 0
            ? `"${material.nome}" já está emprestado ou reservado nesse período.`
            : `"${material.nome}": só ${disponivel} livre(s) nesse período.`,
          "itens",
        );
      }
    }

    // Tudo certo: cria o empréstimo e os itens de uma vez (nested write).
    return tx.emprestimo.create({
      data: {
        empresaId,
        colaboradorId: colaborador.id,
        retiradoEm,
        previsaoDevolucao,
        observacao: dados.observacao,
        dataEvento: dados.dataEvento ? meioDoDia(dados.dataEvento) : null,
        localEvento: dados.localEvento,
        enderecoEvento: dados.enderecoEvento,
        itens: {
          create: dados.itens.map((item) => ({
            materialId: item.materialId,
            quantidade: item.quantidade,
          })),
        },
      },
    });
  });
}

/**
 * Registra a devolução de alguns (ou todos) os itens de um empréstimo.
 * Itens marcados como danificados mudam o estado do material para DANIFICADO.
 */
export async function registrarDevolucao(
  empresaId: string,
  emprestimoId: string,
  dados: DevolucaoInput,
  agora: Date,
) {
  return prisma.$transaction(async (tx) => {
    const emprestimo = await tx.emprestimo.findFirst({
      where: { id: emprestimoId, empresaId },
      include: { itens: { include: { material: true } } },
    });
    if (!emprestimo)
      throw new RegraDeNegocioError("Empréstimo não encontrado.");
    if (emprestimo.status === "DEVOLVIDO") {
      throw new RegraDeNegocioError("Este empréstimo já foi devolvido.");
    }

    const pendentes = emprestimo.itens.filter((item) => !item.devolvidoEm);
    const voltando = pendentes.filter((item) =>
      dados.itemIds.includes(item.id),
    );
    if (voltando.length === 0) {
      throw new RegraDeNegocioError("Nenhum dos itens marcados está pendente.");
    }

    await tx.itemEmprestimo.updateMany({
      where: { id: { in: voltando.map((item) => item.id) } },
      data: { devolvidoEm: agora },
    });

    // Voltou quebrado → o material fica DANIFICADO e sai da lista de disponíveis.
    const danificados = voltando.filter(
      (item) =>
        dados.danificados.includes(item.id) &&
        item.material.controle === "UNITARIO",
    );
    if (danificados.length > 0) {
      await tx.material.updateMany({
        where: { id: { in: danificados.map((item) => item.materialId) } },
        data: { estado: "DANIFICADO" },
      });
    }

    // Voltou tudo? DEVOLVIDO. Voltou uma parte? PARCIAL.
    const todosVoltaram = voltando.length === pendentes.length;
    return tx.emprestimo.update({
      where: { id: emprestimo.id },
      data: { status: todosVoltaram ? "DEVOLVIDO" : "PARCIAL" },
    });
  });
}

// ---------- auxiliares ----------

/**
 * Itens que ainda não voltaram, como períodos de uso (início → previsão), por material.
 * Inclui reservas (retirada no futuro). Empréstimo atrasado não tem fim conhecido:
 * enquanto não volta, ocupa o material sem prazo.
 */
export async function usosPendentes(
  db: Prisma.TransactionClient,
  materialIds: string[],
  agora: Date,
): Promise<Map<string, Uso[]>> {
  const itens = await db.itemEmprestimo.findMany({
    where: {
      materialId: { in: materialIds },
      devolvidoEm: null,
      emprestimo: { status: { not: "DEVOLVIDO" } },
    },
    select: {
      materialId: true,
      quantidade: true,
      emprestimo: { select: { retiradoEm: true, previsaoDevolucao: true } },
    },
  });

  const porMaterial = new Map<string, Uso[]>();
  for (const item of itens) {
    const { retiradoEm, previsaoDevolucao } = item.emprestimo;
    const atrasado = previsaoDevolucao !== null && previsaoDevolucao < agora;
    const usos = porMaterial.get(item.materialId) ?? [];
    usos.push({
      inicio: retiradoEm,
      fim: atrasado ? null : previsaoDevolucao,
      quantidade: item.quantidade,
    });
    porMaterial.set(item.materialId, usos);
  }
  return porMaterial;
}
