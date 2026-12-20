import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { scrypt } from "@noble/hashes/scrypt";
import { bytesToHex, hexToBytes, randomBytes } from "@noble/hashes/utils";
import { encodePHC } from "password-hash-wasm/scrypt-encode";
import { verifyPassword } from "password-hash-wasm/scrypt";

// Lucia stores the salt as hex and derives the key from the hex text itself.
function derivePasswordKey(password: string, salt: string) {
  return scrypt(password.normalize("NFKC"), salt, { N: 16384, r: 16, p: 1, dkLen: 64 });
}

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [Password({
    crypto: {
      async hashSecret(password) {
        const salt = bytesToHex(randomBytes(16));
        return `${salt}:${bytesToHex(derivePasswordKey(password, salt))}`;
      },
      async verifySecret(password, hash) {
        if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(hash)) return false;
        const [salt, key] = hash.split(":");
        const phc = await encodePHC({ ln: 14, r: 16, p: 1, salt: new TextEncoder().encode(salt), hash: hexToBytes(key) });
        return verifyPassword(password.normalize("NFKC"), phc);
      },
    },
    profile(params) {
      if (params.flow === "signUp") throw new Error("Self-registration is disabled");
      if (typeof params.email !== "string" || !params.email.trim()) throw new Error("Email is required");
      return { email: params.email };
    },
  })],
});
