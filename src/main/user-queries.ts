import type { ChangeSet, Engine, ParamValues, QueryResult, TableChange } from "../shared/api"
import { bindParameters } from "../shared/params"
import { startsLikeRead } from "../shared/statements"
import type { Connections } from "./connections"

/** Rows a statement typed into the SQL tab may bring back. */
export const QUERY_ROWS = 2000

/**
 * A statement from the renderer — the SQL tab, a dashboard tile — under the
 * connection's access: on a read-only connection only a read runs, and it
 * runs in a read-only transaction whatever the caller asked for.
 */
export async function runUserQuery(
  connections: Connections,
  connectionId: string,
  sql: string,
  requestedReadOnly: boolean,
  params?: ParamValues,
  /** Another database of the connection's server to run it in. */
  database?: string | null
): Promise<QueryResult> {
  const readOnly =
    requestedReadOnly || connections.access(connectionId) === "read_only"
  if (readOnly && !requestedReadOnly && !startsLikeRead(sql)) {
    connections.assertWritable(connectionId)
  }
  const driver = connections.driver(connectionId, database)
  if (!params) return driver.query(sql, { readOnly, maxRows: QUERY_ROWS })
  // A tile's SQL with the dashboard's filters: bound, never spliced in.
  const bound = bindParameters(sql, params, connections.get(connectionId).engine)
  return driver.query(bound.text, {
    readOnly,
    maxRows: QUERY_ROWS,
    values: bound.values,
  })
}

/** Rows edited in a table tab; refused on a read-only connection. */
export async function applyUserChanges(
  connections: Connections,
  connectionId: string,
  changes: ChangeSet
): Promise<number> {
  connections.assertWritable(connectionId)
  return connections.driver(connectionId).apply(changes)
}

/** The statement that makes a change to a table from the tree. */
export function tableChangeSql(engine: Engine, change: TableChange): string {
  if (engine === "duckdb") throw new Error("Tables read from files are not renamed or dropped here.")
  const quote =
    engine === "mysql"
      ? (name: string) => `\`${name.replaceAll("`", "``")}\``
      : (name: string) => `"${name.replaceAll('"', '""')}"`
  const name = `${quote(change.ref.schema)}.${quote(change.ref.table)}`
  const kind = change.view ? "VIEW" : "TABLE"
  if (change.kind === "drop") return `DROP ${kind} ${name}`
  const to = change.to.trim()
  if (!to) throw new Error("A new name is needed.")
  // MySQL's RENAME TABLE moves views too; it takes the schema on both sides.
  return engine === "mysql"
    ? `RENAME TABLE ${name} TO ${quote(change.ref.schema)}.${quote(to)}`
    : `ALTER ${kind} ${name} RENAME TO ${quote(to)}`
}

/** A table renamed or dropped from the tree, under the connection's access
 * and permissions. */
export async function changeUserTable(
  connections: Connections,
  connectionId: string,
  change: TableChange
): Promise<string> {
  connections.assertWritable(connectionId)
  const sql = tableChangeSql(connections.get(connectionId).engine, change)
  await connections.driver(connectionId).query(sql, { readOnly: false, maxRows: 0 })
  return sql
}
