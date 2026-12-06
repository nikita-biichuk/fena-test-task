import { EMAIL_TEMPLATE_DEFINITIONS, EMAIL_TYPES, type EmailType } from '@fena-test-task/shared';

export function checkEmailVariables(
  type: EmailType,
  variables: Record<string, string>,
): { path: string; message: string }[] {
  const declared = EMAIL_TEMPLATE_DEFINITIONS[type].variables;
  const declaredNames = new Set(declared.map((variable) => variable.name));
  const problems: { path: string; message: string }[] = [];
  for (const name of Object.keys(variables)) {
    if (!declaredNames.has(name)) {
      problems.push({ path: `variables.${name}`, message: `Unknown variable for ${type} emails.` });
    }
  }
  for (const variable of declared) {
    const value = variables[variable.name];
    if (variable.required && (value === undefined || value.trim() === '')) {
      problems.push({ path: `variables.${variable.name}`, message: 'This variable is required.' });
    }
  }
  return problems;
}

export function secretVariableNames(type: EmailType): string[] {
  return EMAIL_TEMPLATE_DEFINITIONS[type].variables
    .filter((variable) => variable.secret === true)
    .map((variable) => variable.name);
}

export function allSecretVariableNames(): string[] {
  return [...new Set(EMAIL_TYPES.flatMap(secretVariableNames))];
}
