/**
 * Placeholders con HTML incrustado (Word/DOCX) deben resolverse como la clave canónica.
 */

import { sanitizeTemplateVariable } from "../../../src/services/contracts/templateVariableSanitize";
import { extractTemplateVariables, validateTemplateVariables } from "../../../src/services/contracts/templateValidator";
import { renderTemplate } from "../../../src/services/contracts/templateEngine";

describe("sanitizeTemplateVariable", () => {
  it("elimina etiquetas HTML y deja la clave canónica", () => {
    expect(sanitizeTemplateVariable("<strong>worker.name</strong>")).toBe("worker.name");
    expect(sanitizeTemplateVariable("<a>worker.name</a>")).toBe("worker.name");
  });

  it("soporta etiquetas anidadas", () => {
    expect(
      sanitizeTemplateVariable('<span class="x"><em>worker</em>.name</span>')
    ).toBe("worker.name");
  });

  it("reemplaza &nbsp; y NBSP Unicode; normaliza espacios alrededor del punto", () => {
    expect(sanitizeTemplateVariable(" worker.name &nbsp; ")).toBe("worker.name");
    expect(sanitizeTemplateVariable(`worker\u00a0.name`)).toBe("worker.name");
    expect(sanitizeTemplateVariable("salary . daily")).toBe("salary.daily");
  });
});

describe("extractTemplateVariables", () => {
  it("extrae claves limpias aunque el HTML envuelva el contenido", () => {
    const html = `Texto {{<strong>worker.name</strong>}} y {{project.name}} fin`;
    expect(extractTemplateVariables(html)).toEqual(["worker.name", "project.name"]);
  });

  it("deduplica la misma variable con y sin HTML", () => {
    const html = `{{worker.name}} {{<a>worker.name</a>}}`;
    expect(extractTemplateVariables(html)).toEqual(["worker.name"]);
  });
});

describe("validateTemplateVariables", () => {
  it("valida contra rutas limpias: no marca faltante si el dato existe", () => {
    const template = `Contrato: {{<span>worker.name</span>}} — Obra: {{<em>project.name</em>}}`;
    const variables = {
      worker: { name: "Ana" },
      project: { name: "Obra X" },
    };
    const result = validateTemplateVariables(template, variables);
    expect(result.valid).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it("en missing devuelve solo claves limpias, sin HTML", () => {
    const template = "{{<strong>worker.name</strong>}}";
    const result = validateTemplateVariables(template, {});
    expect(result.valid).toBe(false);
    expect(result.missing).toEqual(["worker.name"]);
  });
});

describe("renderTemplate", () => {
  it("sustituye correctamente cuando el placeholder incluye HTML interno", () => {
    const html = `Hola {{<strong>worker.name</strong>}}, obra {{<a href="#">project.name</a>}}.`;
    const variables = {
      worker: { name: "Juan Pérez" },
      project: { name: "Los Pinos" },
    };
    expect(renderTemplate(html, variables)).toBe("Hola Juan Pérez, obra Los Pinos.");
  });
});
