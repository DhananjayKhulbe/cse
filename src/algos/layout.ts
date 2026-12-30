/** x86-64 System V struct layout for scalar members. */
export const C_TYPES: Record<string, number> = { char: 1, short: 2, int: 4, float: 4, long: 8, double: 8, 'char *': 8 };
export interface Field { type: string; name: string }
export interface Layout { fields: { name: string; type: string; offset: number; size: number }[]; size: number; align: number }
export function layoutStruct(fields: Field[]): Layout {
  let off = 0; let align = 1; const out = fields.map((f) => { const s = C_TYPES[f.type]; off = Math.ceil(off / s) * s; const r = { name: f.name, type: f.type, offset: off, size: s }; off += s; align = Math.max(align, s); return r; });
  return { fields: out, size: Math.ceil(off / align) * align, align };
}
