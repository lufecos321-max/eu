export interface TemplateVars {
  nome: string;
  valor: string;
  vencimento: string;
  descricao: string;
  link: string;
}

const TOKEN_RE = /\{\{\s*(nome|valor|vencimento|descricao|link)\s*\}\}/gi;

export function renderChargeMessage(template: string, vars: TemplateVars): string {
  const values: Record<string, string> = {
    nome: vars.nome.trim() || "cliente",
    valor: vars.valor,
    vencimento: vars.vencimento,
    descricao: vars.descricao.trim(),
    link: vars.link.trim() || "(link indisponível)",
  };

  const rendered = template.replace(TOKEN_RE, (_, key: string) => values[key.toLowerCase()] ?? "");
  return collapseBlankLines(rendered).trim();
}

export function templateParameters(vars: TemplateVars): string[] {
  return [
    vars.nome.trim() || "cliente",
    vars.valor,
    vars.vencimento,
    vars.descricao.trim() || "Pagamento pendente",
    vars.link.trim() || "link indisponivel",
  ];
}

function collapseBlankLines(text: string): string {
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}
