import {
  DIAS_STANDBY_EXCLUSAO,
  devePurgarRelatorio,
  filtrarRelatoriosAtivos,
  marcarExclusaoStandby,
  relatorioExcluido,
} from "../../../src/dominio/regras/exclusaoRelatorio";
import type { Relatorio } from "../../../src/dominio/entidade/relatorio";

const base = {
  id: "r1",
  usuarioId: "u1",
  empresa: "Acme",
  dataTratamento: "2026-01-01T12:00:00.000Z",
  tipoControle: "Fumigação",
  compartilhamento: { token: "abc", tokenHash: "hash", ativo: true },
} as Relatorio;

describe("exclusaoRelatorio", () => {
  it("marca standby por 7 dias e revoga compartilhamento", () => {
    const agora = new Date("2026-12-08T15:00:00.000Z");
    const marcado = marcarExclusaoStandby(base, agora);
    expect(marcado.excluidoEm).toBe(agora.toISOString());
    expect(marcado.compartilhamento?.ativo).toBe(false);
    const esperado = new Date(agora.getTime() + DIAS_STANDBY_EXCLUSAO * 86400000).toISOString();
    expect(marcado.excluirApos).toBe(esperado);
    expect(relatorioExcluido(marcado)).toBe(true);
  });

  it("filtra ativos e decide purge pelo prazo", () => {
    const agora = new Date("2026-12-15T15:00:00.000Z");
    const standby = marcarExclusaoStandby(base, new Date("2026-12-08T15:00:00.000Z"));
    const ativos = filtrarRelatoriosAtivos([base, standby]);
    expect(ativos.length).toBe(1);
    expect(ativos[0].id).toBe("r1");
    expect(devePurgarRelatorio(standby, agora)).toBe(true);
    expect(devePurgarRelatorio(standby, new Date("2026-12-10T15:00:00.000Z"))).toBe(false);
  });

  it("não purga sem marcação ou com data inválida", () => {
    expect(devePurgarRelatorio(base)).toBe(false);
    expect(devePurgarRelatorio({ ...base, excluidoEm: "x", excluirApos: "invalida" })).toBe(false);
    expect(relatorioExcluido(null)).toBe(false);
  });

  it("mantém compartilhamento ausente ao marcar standby", () => {
    const semShare = { ...base, compartilhamento: undefined };
    expect(marcarExclusaoStandby(semShare).compartilhamento).toBeUndefined();
  });
});
