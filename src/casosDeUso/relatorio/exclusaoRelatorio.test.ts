import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DIAS_STANDBY_EXCLUSAO,
  devePurgarRelatorio,
  filtrarRelatoriosAtivos,
  marcarExclusaoStandby,
  relatorioExcluido,
} from "./exclusaoRelatorio";
import type { RelatorioDoc } from "../../infra/dynamodb/tipos";

const base = {
  id: "r1",
  usuarioId: "u1",
  empresa: "Acme",
  dataTratamento: "2026-01-01T12:00:00.000Z",
  tipoControle: "Fumigação",
  compartilhamento: { token: "abc", tokenHash: "hash", ativo: true },
} as RelatorioDoc;

describe("exclusaoRelatorio", () => {
  it("marca standby por 7 dias e revoga compartilhamento", () => {
    const agora = new Date("2026-12-08T15:00:00.000Z");
    const marcado = marcarExclusaoStandby(base, agora);
    assert.equal(marcado.excluidoEm, agora.toISOString());
    assert.equal(marcado.compartilhamento?.ativo, false);
    const esperado = new Date(agora.getTime() + DIAS_STANDBY_EXCLUSAO * 86400000).toISOString();
    assert.equal(marcado.excluirApos, esperado);
    assert.equal(relatorioExcluido(marcado), true);
  });

  it("filtra ativos e decide purge pelo prazo", () => {
    const agora = new Date("2026-12-15T15:00:00.000Z");
    const standby = marcarExclusaoStandby(base, new Date("2026-12-08T15:00:00.000Z"));
    const ativos = filtrarRelatoriosAtivos([base, standby]);
    assert.equal(ativos.length, 1);
    assert.equal(ativos[0].id, "r1");
    assert.equal(devePurgarRelatorio(standby, agora), true);
    assert.equal(devePurgarRelatorio(standby, new Date("2026-12-10T15:00:00.000Z")), false);
  });
});
