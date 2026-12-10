import type { PerfilDisc } from "@/components/processos-seletivos/perfis-disc";
import { F, computeReport, decodeCode } from "@/lib/disc/disc-core";

// Perfil mais forte e secundário de um código de resultado DISC (mesma regra do relatório).
// D = Executor, I = Comunicador, S = Planejador, C = Analista.
export function perfisDoCodigo(
  codigo: string,
): { principal: PerfilDisc; secundario: PerfilDisc | null } | null {
  try {
    const { prof } = computeReport(decodeCode(codigo));
    return {
      principal: F[prof.p].perfil as PerfilDisc,
      secundario: prof.s ? (F[prof.s].perfil as PerfilDisc) : null,
    };
  } catch {
    return null;
  }
}
