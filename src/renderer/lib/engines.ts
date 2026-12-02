import type { ComponentType, SVGProps } from "react"

import type { Connection, Engine } from "@shared/api"

import { Files } from "@/components/ui/svgs/files"
import { MySQL } from "@/components/ui/svgs/mysql"
import { PostgreSQL } from "@/components/ui/svgs/postgresql"

export const ENGINE_LABEL: Record<Engine, string> = {
  postgres: "PostgreSQL",
  mysql: "MySQL",
  duckdb: "Files",
}

export const ENGINE_LOGO: Record<Engine, ComponentType<SVGProps<SVGSVGElement>>> = {
  postgres: PostgreSQL,
  mysql: MySQL,
  duckdb: Files,
}

/**
 * On this machine: files, or a server at a loopback address reached
 * directly. Through Cloud SQL it is remote, whatever the host says: the
 * connector listens on 127.0.0.1 but the server is in the cloud.
 */
export function isLocalConnection(connection: Pick<Connection, "engine" | "host" | "cloudSql">): boolean {
  if (connection.engine === "duckdb") return true
  if (connection.cloudSql) return false
  const host = connection.host.trim().toLowerCase().replace(/^\[|\]$/g, "")
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    /^127(\.\d{1,3}){3}$/.test(host) ||
    host === "::1" ||
    host === "0.0.0.0"
  )
}

/** Where a remote connection's server is, for a warning about it. */
export const remoteWhere = (connection: Pick<Connection, "host" | "port" | "cloudSql">) =>
  connection.cloudSql ? `Cloud SQL ${connection.cloudSql.instance}` : `${connection.host}:${connection.port}`
