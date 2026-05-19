import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

@Injectable()
export class EncryptionService {
    private readonly key: Buffer;
    private readonly algorithm = "aes-256-gcm";

    constructor(private readonly configService: ConfigService) {
        const secret = this.configService.getOrThrow<string>("ENCRYPTION_KEY");
        // ENCRYPTION_KEY must be a 64-char hex string (32 bytes).
        // Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
        this.key = Buffer.from(secret, "hex");
    }

    encrypt(plaintext: string): string {
        const iv = randomBytes(16);
        const cipher = createCipheriv(this.algorithm, this.key, iv);
        const encrypted = Buffer.concat([
            cipher.update(plaintext, "utf8"),
            cipher.final(),
        ]);
        const authTag = cipher.getAuthTag();

        // Stored format: <iv_hex>:<authTag_hex>:<encrypted_hex>
        return [
            iv.toString("hex"),
            authTag.toString("hex"),
            encrypted.toString("hex"),
        ].join(":");
    }

    decrypt(ciphertext: string): string {
        const [ivHex, authTagHex, encryptedHex] = ciphertext.split(":");

        const iv = Buffer.from(ivHex, "hex");
        const authTag = Buffer.from(authTagHex, "hex");
        const encrypted = Buffer.from(encryptedHex, "hex");

        const decipher = createDecipheriv(this.algorithm, this.key, iv);
        decipher.setAuthTag(authTag);

        return (
            decipher.update(encrypted).toString("utf8") + decipher.final("utf8")
        );
    }
}
