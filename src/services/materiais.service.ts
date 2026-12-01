import "server-only";
import { prisma } from "@/lib/prisma";
import { picoDeUso } from "@/lib/regras";
import type { MaterialInput } from "@/schemas/material";
import { usosPendentes } from "./emprestimos.service";
import { RegraDeNegocioError, violouUnico } from "./erros";
import { criarComProximoCodigo } from "./numeracao";

export async function criarMaterial(empresaId: string, dados: MaterialInput) {
  try {
    return await criarComProximoCodigo({
      maiorAtual: async () =>
        (
          await prisma.material.aggregate({
            where: { empresaId },
            _max: { numero: true },
          })
        )._max.numero,
      criar: (numero) =>
        prisma.material.create({ data: { ...dados, empresaId, numero } }),
      oQue: "materiais",
    });
  } catch (erro) {
    throw traduzirErro(erro);
  }
}

export async function atualizarMaterial(
  empresaId: string,
  id: string,
  dados: MaterialInput,
) {
  await garantirMaterialDaEmpresa(empresaId, id);

  // Regra: não dá pra baixar a quantidade abaixo do que estará emprestado (ou reservado)
  // ao mesmo tempo, de agora em diante.
  const agora = new Date();
  const usos = await usosPendentes(prisma, [id], agora);
  const emprestado = picoDeUso(usos.get(id) ?? [], agora, null);
  if (dados.quantidade < emprestado) {
    throw new RegraDeNegocioError(
      `Há ${emprestado} unidade(s) emprestada(s) ou reservada(s) ao mesmo tempo. A quantidade não pode ser menor que isso.`,
      "quantidade",
    );
  }

  try {
    return await prisma.material.update({ where: { id }, data: dados });
  } catch (erro) {
    throw traduzirErro(erro);
  }
}

export async function excluirMaterial(empresaId: string, id: string) {
  await garantirMaterialDaEmpresa(empresaId, id);

  // Regra: material que já foi emprestado faz parte do histórico. Não apaga: dá baixa.
  const usos = await prisma.itemEmprestimo.count({ where: { materialId: id } });
  if (usos > 0) {
    throw new RegraDeNegocioError(
      "Este material já foi emprestado e faz parte do histórico. Em vez de excluir, edite e mude o estado para Baixado.",
    );
  }
  await prisma.material.delete({ where: { id } });
}

// ---------- auxiliares ----------

async function garantirMaterialDaEmpresa(empresaId: string, id: string) {
  const material = await prisma.material.findFirst({
    where: { id, empresaId },
  });
  if (!material) throw new RegraDeNegocioError("Material não encontrado.");
  return material;
}

function traduzirErro(erro: unknown) {
  if (violouUnico(erro)) {
    return new RegraDeNegocioError(
      "Já existe um material com esse patrimônio.",
      "codigo",
    );
  }
  return erro;
}
