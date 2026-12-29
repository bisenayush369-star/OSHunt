import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { getCloudflareContext } from "@opennextjs/cloudflare"

// Cloudflare Workers cannot run Prisma's old "binary" engine, so Prisma talks to Postgres through the `pg` driver.
// A connection opened for one request cannot be used by another on Cloudflare, so each request gets its own client.
const createPrismaClient = (maxUses?: number) =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, maxUses }),
    errorFormat: "pretty",
  })

const clientsByRequest = new WeakMap<object, PrismaClient>()
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

const currentClient = (): PrismaClient => {
  let request: object
  try {
    request = getCloudflareContext().ctx
  } catch {
    // Not inside a Cloudflare request (build, scripts, another host): one shared client is fine.
    return (globalForPrisma.prisma ??= createPrismaClient())
  }

  let client = clientsByRequest.get(request)
  if (!client) {
    client = createPrismaClient(1)
    clientsByRequest.set(request, client)
  }
  return client
}

// Everything else keeps using `import { prisma } from "@/components/lib/prisma"` as before.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = currentClient()
    const value = Reflect.get(client, property, client)
    return typeof value === "function" ? value.bind(client) : value
  },
})
