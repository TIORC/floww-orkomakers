// Cadastros de teste (ex.: "Ana Teste") não aparecem em Configurações nem no banco de horas.
// A mesma regra está nos filtros do banco (importacao-colaboradores.ts). Mantenha as duas alinhadas.
export function ehContaDeTeste(nome: string | null | undefined): boolean {
  return /teste/i.test(nome ?? "");
}
