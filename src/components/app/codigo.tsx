import { formatarCodigo } from "@/lib/formatar";
import { cn } from "@/lib/utils";

/**
 * O código de 4 dígitos de um material ou colaborador, desenhado como a etiqueta
 * de patrimônio colada no equipamento: amarela, número estreito e firme.
 * `[font-stretch:75%]` usa o eixo de largura da Archivo (a fonte é variável).
 */
export function Codigo({
  numero,
  className,
}: {
  numero: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-demarcacao text-demarcacao-foreground inline-flex items-center rounded-[3px] px-1.5 py-px text-xs font-semibold tracking-wide [font-stretch:75%] tabular-nums",
        className,
      )}
    >
      {formatarCodigo(numero)}
    </span>
  );
}
