/**
 * Course descriptions as they should be shown to people.
 *
 * The WordPress import filled missing descriptions with a placeholder ("Imported premium
 * module." / "Imported premium product"), which then appeared on cards, the home banner and
 * course pages. Treat it as no description at all.
 */
const IMPORT_PLACEHOLDER = /^\s*imported\s+premium\s+(module|product)\.?\s*$/i;

export function realDescription(text: string | null | undefined): string {
  if (!text || IMPORT_PLACEHOLDER.test(text)) return '';
  return text;
}
