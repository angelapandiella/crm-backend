import { EncryptionService } from "./encryption.service";

// 64-char hex = 32 bytes for AES-256
const TEST_KEY = "a".repeat(64);

function makeService(): EncryptionService {
    const mockConfig = { getOrThrow: jest.fn().mockReturnValue(TEST_KEY) };
    return new EncryptionService(mockConfig as any);
}

describe("EncryptionService", () => {
    it("encrypt produces a string with three colon-separated hex segments", () => {
        const service = makeService();
        const result = service.encrypt("hello world");
        const parts = result.split(":");
        expect(parts).toHaveLength(3);
        parts.forEach((p) => expect(p).toMatch(/^[0-9a-f]+$/i));
    });

    it("decrypt recovers the original plaintext", () => {
        const service = makeService();
        const plaintext = "super-secret-password";
        expect(service.decrypt(service.encrypt(plaintext))).toBe(plaintext);
    });

    it("encrypt produces different ciphertext each call (random IV)", () => {
        const service = makeService();
        const ct1 = service.encrypt("same text");
        const ct2 = service.encrypt("same text");
        expect(ct1).not.toBe(ct2);
    });

    it("decrypt throws on tampered ciphertext", () => {
        const service = makeService();
        const ct = service.encrypt("data");
        const [iv, tag, enc] = ct.split(":");
        // Flip a character in the auth tag to break integrity
        const tamperedTag =
            tag.slice(0, -2) + (tag.endsWith("aa") ? "bb" : "aa");
        expect(() => service.decrypt(`${iv}:${tamperedTag}:${enc}`)).toThrow();
    });

    it("encrypts and decrypts unicode content correctly", () => {
        const service = makeService();
        const text = "¡Hola! 日本語 🚀";
        expect(service.decrypt(service.encrypt(text))).toBe(text);
    });

    it("encrypts and decrypts empty string", () => {
        const service = makeService();
        expect(service.decrypt(service.encrypt(""))).toBe("");
    });

    it("encrypts and decrypts a long string", () => {
        const service = makeService();
        const text = "x".repeat(10_000);
        expect(service.decrypt(service.encrypt(text))).toBe(text);
    });
});
