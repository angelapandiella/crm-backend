import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UsersQueryDto } from "./users-query.dto";
import { UserRole } from "../../domain/user.entity";

async function parse(query: Record<string, unknown>) {
    const dto = plainToInstance(UsersQueryDto, query, {
        enableImplicitConversion: false,
    });
    const errors = await validate(dto, { whitelist: true });
    return { dto, errors };
}

describe("UsersQueryDto", () => {
    it("accepts a valid role", async () => {
        const { dto, errors } = await parse({ role: "ADMIN" });
        expect(errors).toHaveLength(0);
        expect(dto.role).toBe(UserRole.ADMIN);
    });

    it("rejects an unknown role", async () => {
        const { errors } = await parse({ role: "SUPER" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("trims the search query", async () => {
        const { dto, errors } = await parse({ q: "  ana  " });
        expect(errors).toHaveLength(0);
        expect(dto.q).toBe("ana");
    });

    it("collapses a blank search query to undefined", async () => {
        const { dto, errors } = await parse({ q: "   " });
        expect(errors).toHaveLength(0);
        expect(dto.q).toBeUndefined();
    });

    it("leaves role and q undefined when not provided", async () => {
        const { dto, errors } = await parse({});
        expect(errors).toHaveLength(0);
        expect(dto.role).toBeUndefined();
        expect(dto.q).toBeUndefined();
    });
});
