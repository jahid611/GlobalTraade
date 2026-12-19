// Fausse base Supabase, en mémoire, pour les tests Deno des paiements.
// Ne couvre que ce dont fulfill.ts / stripeFlow.ts se servent :
//   from(t).select().eq().is().in().maybeSingle()
//   from(t).insert(row)            (clé primaire `id` unique → erreur 23505)
//   from(t).update(v).eq()….select()
//   from(t).delete().eq()….select()
//   from(t).upsert(rows, { onConflict, ignoreDuplicates })
// `failNext(table, op)` simule une panne de la base sur la prochaine opération.

type Row = Record<string, any>;
type Filter = (r: Row) => boolean;
type Op = "select" | "insert" | "update" | "delete" | "upsert";

export class FakeDb {
  tables: Record<string, Row[]> = {};
  private failures: { table: string; op: Op; message: string }[] = [];

  constructor(seed: Record<string, Row[]> = {}) {
    for (const [k, v] of Object.entries(seed)) this.tables[k] = v.map((r) => ({ ...r }));
  }

  rows(table: string): Row[] {
    return (this.tables[table] ||= []);
  }

  failNext(table: string, op: Op, message = "panne simulée") {
    this.failures.push({ table, op, message });
  }

  takeFailure(table: string, op: Op): string | null {
    const i = this.failures.findIndex((f) => f.table === table && f.op === op);
    if (i < 0) return null;
    return this.failures.splice(i, 1)[0].message;
  }

  from(table: string) {
    return new Query(this, table);
  }
}

class Query implements PromiseLike<{ data: any; error: any }> {
  private op: Op = "select";
  private filters: Filter[] = [];
  private payload: any = null;
  private upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private single = false;
  private returning = false;

  constructor(private db: FakeDb, private table: string) {}

  select(_cols?: string) {
    if (this.op !== "select") this.returning = true;
    return this;
  }
  insert(row: Row | Row[]) { this.op = "insert"; this.payload = row; return this; }
  update(values: Row) { this.op = "update"; this.payload = values; return this; }
  delete() { this.op = "delete"; return this; }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = "upsert"; this.payload = rows; this.upsertOpts = opts; return this;
  }
  eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this; }
  is(col: string, v: unknown) { this.filters.push((r) => (r[col] ?? null) === v); return this; }
  in(col: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[col])); return this; }
  maybeSingle() { this.single = true; return this; }

  then<A, B>(ok?: ((v: { data: any; error: any }) => A | PromiseLike<A>) | null, ko?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, ko);
  }

  private run(): { data: any; error: any } {
    const fail = this.db.takeFailure(this.table, this.op);
    if (fail) return { data: null, error: { code: "XX000", message: fail } };
    const rows = this.db.rows(this.table);
    const match = (r: Row) => this.filters.every((f) => f(r));

    switch (this.op) {
      case "select": {
        const found = rows.filter(match).map((r) => ({ ...r }));
        return { data: this.single ? (found[0] ?? null) : found, error: null };
      }
      case "insert": {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload];
        for (const r of list) {
          if (r.id !== undefined && rows.some((x) => x.id === r.id)) {
            return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
          }
        }
        rows.push(...list.map((r: Row) => ({ ...r })));
        return { data: null, error: null };
      }
      case "update": {
        const hit = rows.filter(match);
        for (const r of hit) Object.assign(r, this.payload);
        return { data: this.returning ? hit.map((r) => ({ ...r })) : null, error: null };
      }
      case "delete": {
        const hit = rows.filter(match);
        this.db.tables[this.table] = rows.filter((r) => !match(r));
        return { data: this.returning ? hit : null, error: null };
      }
      case "upsert": {
        const keys = (this.upsertOpts.onConflict || "id").split(",").map((k) => k.trim());
        const list = Array.isArray(this.payload) ? this.payload : [this.payload];
        for (const r of list) {
          const existing = rows.find((x) => keys.every((k) => x[k] === r[k]));
          if (existing) { if (!this.upsertOpts.ignoreDuplicates) Object.assign(existing, r); }
          else rows.push({ ...r });
        }
        return { data: null, error: null };
      }
    }
  }
}
