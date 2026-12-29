import crypto from "crypto"
import { promisify } from "util"

const pbkdf2 = promisify(crypto.pbkdf2)

// Stored passwords use 120,000 rounds of PBKDF2-SHA512. The live Cloudflare runtime refuses more than 100,000 in one call
// (a local `wrangler dev` does not), so the remaining rounds are run one by one. The result is exactly the same,
// which means passwords saved before still work.
const ROUNDS = 120_000
const MAX_ROUNDS_PER_CALL = 100_000
const KEY_BYTES = 64 // one SHA-512 block: the method below depends on this

export async function derivePasswordKey(password: string, salt: string): Promise<Buffer> {
  const [oneRoundShort, key] = await Promise.all([
    pbkdf2(password, salt, MAX_ROUNDS_PER_CALL - 1, KEY_BYTES, "sha512"),
    pbkdf2(password, salt, MAX_ROUNDS_PER_CALL, KEY_BYTES, "sha512"),
  ])

  // PBKDF2's result after n rounds is U1 ^ U2 ^ ... ^ Un, so XOR-ing the results for n and n-1 rounds leaves Un.
  let block: Buffer = Buffer.alloc(KEY_BYTES)
  for (let i = 0; i < KEY_BYTES; i++) block[i] = oneRoundShort[i] ^ key[i]

  // Carry on from there: each next U is the HMAC of the one before, XOR-ed into the result.
  for (let round = MAX_ROUNDS_PER_CALL; round < ROUNDS; round++) {
    block = crypto.createHmac("sha512", password).update(block).digest()
    for (let i = 0; i < KEY_BYTES; i++) key[i] ^= block[i]
  }
  return key
}
