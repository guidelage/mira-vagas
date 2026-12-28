/*
 * O que uma operação aceita, dito uma vez. Daqui saem a conferência do pedido, o
 * OpenAPI e o formato de cada ferramenta do MCP.
 */

export interface Field {
  type: "string" | "integer" | "number" | "boolean";
  about: string;
  required?: true;
  options?: readonly string[];
  /** Menor e maior número, ou tamanho máximo do texto. */
  min?: number;
  max?: number;
  example?: string | number | boolean;
}
export type Fields = Record<string, Field>;

type Value<F extends Field> = F extends { options: readonly (infer O)[] } ? O : F["type"] extends "string" ? string : F["type"] extends "boolean" ? boolean : number;
export type Values<F extends Fields> = { [K in keyof F]: F[K] extends { required: true } ? Value<F[K]> : Value<F[K]> | undefined };

/** A falha vai para o agente: código fixo para ele tratar, frase para a pessoa ler. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const MAX_TEXT = 500;

/** `loose`: na consulta e no caminho tudo chega como texto. */
export function parseFields<F extends Fields>(fields: F, raw: Record<string, unknown>, loose: boolean): Values<F> {
  const errors: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  for (const name of Object.keys(raw)) if (!Object.hasOwn(fields, name)) errors[name] = "Campo desconhecido.";
  for (const [name, field] of Object.entries(fields)) {
    const given = raw[name];
    if (given === undefined || given === null || given === "") {
      if (field.required) errors[name] = "Falta este campo.";
      continue;
    }
    const value = convert(field, given, loose);
    if (typeof value === "object") errors[name] = value.problem;
    else values[name] = value;
  }
  if (Object.keys(errors).length > 0) throw new ApiError(400, "invalid_input", "Confira os campos.", errors);
  return values as Values<F>;
}

function convert({ type, options, min, max }: Field, given: unknown, loose: boolean): string | number | boolean | { problem: string } {
  if (type === "boolean") {
    const value = loose ? { true: true, "1": true, false: false, "0": false }[String(given)] : given;
    return typeof value === "boolean" ? value : { problem: "Use true ou false." };
  }
  if (type === "string") {
    if (typeof given !== "string") return { problem: "Precisa ser texto." };
    const value = given.trim();
    if (options && !options.includes(value)) return { problem: `Use um destes: ${options.join(", ")}.` };
    return value.length > (max ?? MAX_TEXT) ? { problem: `Use até ${max ?? MAX_TEXT} caracteres.` } : value;
  }
  const value = loose && typeof given === "string" ? Number(given) : given;
  if (typeof value !== "number" || !Number.isFinite(value) || (type === "integer" && !Number.isInteger(value))) return { problem: type === "integer" ? "Precisa ser um número inteiro." : "Precisa ser um número." };
  return value < (min ?? 0) || value > (max ?? Number.MAX_SAFE_INTEGER) ? { problem: `Vai de ${min ?? 0} a ${max}.` } : value;
}

/** JSON Schema de um campo, para o OpenAPI e o MCP. */
export const fieldSchema = ({ type, about, options, min, max, example }: Field) => ({
  type,
  description: about,
  ...(options && { enum: options }),
  ...(type === "string" ? !options && { maxLength: max ?? MAX_TEXT } : type !== "boolean" && { minimum: min ?? 0, ...(max !== undefined && { maximum: max }) }),
  ...(example !== undefined && { examples: [example] }),
});

export const objectSchema = (fields: Fields) => ({
  type: "object" as const,
  properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, fieldSchema(field)])),
  required: Object.keys(fields).filter((name) => fields[name]?.required),
  additionalProperties: false,
});
