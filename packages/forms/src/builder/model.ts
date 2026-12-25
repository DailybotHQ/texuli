import {
  FORM_FIELD_TYPES,
  type FormField,
  type FormFieldType,
  type FormSchema,
} from '../model/types.ts';

export interface BuilderField extends FormField {
  readonly name: string;
  readonly label: string;
}

/** Read the editable, single-page field list from a schema. */
export function builderFields(schema: FormSchema): readonly BuilderField[] {
  if (schema.fields) return schema.fields;
  if (schema.sections) return schema.sections.flatMap((section) => section.fields);
  if (schema.steps)
    return schema.steps.flatMap((step) => [
      ...(step.fields ?? []),
      ...(step.sections ?? []).flatMap((section) => section.fields),
    ]);
  return [];
}

/** Create a safe, minimally valid field for a palette choice. */
export function createBuilderField(
  type: FormFieldType,
  fields: readonly FormField[]
): BuilderField | null {
  if (!(FORM_FIELD_TYPES as readonly string[]).includes(type) || fields.length >= 200) return null;
  const base = type.replace(/[^a-z0-9]+/g, '_');
  let name = base;
  for (let suffix = 2; fields.some((field) => field.name === name); suffix += 1)
    name = `${base}_${suffix}`;
  const field: Record<string, unknown> = {
    name,
    type,
    label: type[0]?.toUpperCase() + type.slice(1),
  };
  if (type === 'select' || type === 'multiselect' || type === 'radio') {
    field.options = [{ value: 'option_1', label: 'Option 1' }];
  }
  if (type === 'custom') field.kind = 'custom';
  return field as unknown as BuilderField;
}

/**
 * Replace the fields with the builder's edited order and values. Every other
 * member of the schema stays as it is, members this version does not know
 * included; `sections` and `steps` go, because the result is one flat list.
 */
export function withBuilderFields(schema: FormSchema, fields: readonly FormField[]): FormSchema {
  const { sections: _sections, steps: _steps, ...rest } = schema;
  return { ...rest, fields };
}

/** Move an item to a final index; invalid indices and ids leave the list intact. */
export function reorderBuilderFields<T extends { readonly name: string }>(
  fields: readonly T[],
  name: string,
  index: number
): readonly T[] {
  const from = fields.findIndex((field) => field.name === name);
  if (from < 0 || !Number.isInteger(index) || index < 0 || index >= fields.length || from === index)
    return fields;
  const next = [...fields];
  const [field] = next.splice(from, 1);
  next.splice(index, 0, field as T);
  return next;
}

/** Convert a pointer insertion slot into the moved item's final index. */
export function sortableDropIndex(
  sourceIndex: number,
  targetIndex: number | null,
  afterTarget: boolean,
  itemCount: number
): number {
  if (itemCount <= 0) return 0;
  const source = Math.min(itemCount - 1, Math.max(0, Math.trunc(sourceIndex)));
  const insertion = Math.min(
    itemCount,
    Math.max(0, targetIndex === null ? itemCount : Math.trunc(targetIndex) + (afterTarget ? 1 : 0))
  );
  return Math.min(itemCount - 1, Math.max(0, insertion - (source < insertion ? 1 : 0)));
}
