import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inferirTipoControleDeTexto } from "./configuracao";
import { escolherTipoControle } from "./interpretarPacote";
import { parseChatExport } from "./importarZip";
import { ehAncora, segmentarRelatorios, type MensagemSegmentavel } from "./segmentarRelatorios";

function msg(parcial: Partial<MensagemSegmentavel> & { texto: string; timestamp: number }): MensagemSegmentavel {
  return {
    grupoId: "zip:teste",
    de: "tecnico",
    nomePerfil: "Técnico",
    tipo: parcial.tipo || (parcial.midia ? "image" : "text"),
    ...parcial,
  };
}

describe("inferirTipoControleDeTexto", () => {
  it("carregamento com inspeção/expurgo", () => {
    assert.equal(inferirTipoControleDeTexto("Mogiana, carregamento inspecionado e expurgado"), "Carregamento");
  });

  it("pulverização com palavra carregamento no local não vira Carregamento", () => {
    assert.equal(
      inferirTipoControleDeTexto("Pulverização edf 53 carregamento de glucose"),
      "Pulverização Manual",
    );
  });

  it("troca de luminária vira manutenção", () => {
    assert.equal(inferirTipoControleDeTexto("Troca de luminária no armazém 2"), "Serviços de manutenção");
  });
});

describe("segmentarRelatorios", () => {
  it("separa Mogiana e Grandfood em pacotes distintos", () => {
    const base = 1_700_000_000;
    const mensagens = [
      msg({ timestamp: base, tipo: "image", midia: {}, texto: "" }),
      msg({ timestamp: base + 30, tipo: "image", midia: {}, texto: "" }),
      msg({ timestamp: base + 60, texto: "Mogiana, carregamento inspecionado e expurgado" }),
      msg({ timestamp: base + 600, tipo: "image", midia: {}, texto: "" }),
      msg({ timestamp: base + 630, texto: "Grandfood, carregamento inspecionado e expurgado" }),
    ];

    const pacotes = segmentarRelatorios(mensagens);
    assert.equal(pacotes.length, 2);
    assert.match(pacotes[0].ancora?.texto || "", /Mogiana/i);
    assert.equal(pacotes[0].tipoControle, "Carregamento");
    assert.equal(pacotes[0].mensagens.filter((m) => m.tipo === "image").length, 2);
    assert.match(pacotes[1].ancora?.texto || "", /Grandfood/i);
    assert.equal(pacotes[1].mensagens.filter((m) => m.tipo === "image").length, 1);
  });

  it("âncora intermediária texto-primeiro puxa fotos depois dela", () => {
    const base = 1_700_100_000;
    const mensagens = [
      msg({ timestamp: base, texto: "Pulverização edf 12 sala de embalagem finalizada" }),
      msg({ timestamp: base + 40, tipo: "image", midia: {}, texto: "" }),
      msg({ timestamp: base + 80, tipo: "image", midia: {}, texto: "" }),
      msg({ timestamp: base + 900, texto: "Limpeza de armazém edf 12 organizada e varrida" }),
      msg({ timestamp: base + 940, tipo: "image", midia: {}, texto: "" }),
    ];

    const pacotes = segmentarRelatorios(mensagens);
    assert.equal(pacotes.length, 2);
    assert.equal(pacotes[0].tipoControle, "Pulverização Manual");
    assert.equal(pacotes[0].mensagens.filter((m) => m.tipo === "image").length, 2);
    assert.equal(pacotes[1].tipoControle, "Limpeza de armazém");
    assert.equal(pacotes[1].mensagens.filter((m) => m.tipo === "image").length, 1);
  });

  it("não cria micro-âncora com texto curto genérico", () => {
    assert.equal(ehAncora(msg({ timestamp: 1, texto: "pulverização" })), false);
    assert.equal(ehAncora(msg({ timestamp: 1, texto: "Pulverização edf 53 carregamento de glucose" })), true);
  });
});

describe("escolherTipoControle", () => {
  it("com visão, tipo do certificado vence texto ambíguo de limpeza", () => {
    assert.equal(
      escolherTipoControle({
        textoAncora: "Limpeza sala edf 3 organizada e varrida",
        tipoModelo: "Pulverização Manual",
        comVisao: true,
      }),
      "Pulverização Manual",
    );
  });

  it("com visão, âncora forte de carregamento vence o modelo", () => {
    assert.equal(
      escolherTipoControle({
        textoAncora: "Mogiana, carregamento inspecionado e expurgado",
        tipoModelo: "Pulverização Manual",
        comVisao: true,
      }),
      "Carregamento",
    );
  });

  it("sem visão, âncora de manutenção prevalece", () => {
    assert.equal(
      escolherTipoControle({
        textoAncora: "Troca de luminária no armazém 2",
        tipoModelo: "",
        comVisao: false,
      }),
      "Serviços de manutenção",
    );
  });
});

describe("parseChatExport", () => {
  it("aceita ano com 4 dígitos e gera wamid com de+timestamp+foto", () => {
    const chat = [
      "[17/11/2025, 10:15:01] ~ João: <attached: PHOTO-2025-11-17-10-15-01.jpg>",
      "[17/11/2025, 10:16:00] ~ João: Mogiana, carregamento inspecionado e expurgado",
      "[17/11/25, 11:00:00] ~ João: Pulverização edf 1",
    ].join("\n");
    const mensagens = parseChatExport(chat);
    assert.equal(mensagens.length, 3);
    assert.equal(mensagens[0].tipo, "image");
    assert.match(mensagens[0].wamid, /^zip:[a-f0-9]{40}$/);
    const outra = parseChatExport([
      "[17/11/2025, 10:15:01] ~ Maria: <attached: PHOTO-2025-11-17-10-15-01.jpg>",
    ].join("\n"));
    assert.notEqual(mensagens[0].wamid, outra[0].wamid);
  });
});
