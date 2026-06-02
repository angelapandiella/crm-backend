import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { KeywordsQueryDto } from "./keywords-query.dto";
import { KeywordPriority } from "../../domain/seo-keyword.entity";

async function parse(query: Record<string, unknown>) {
    const dto = plainToInstance(KeywordsQueryDto, query, {
        enableImplicitConversion: false,
    });
    const errors = await validate(dto, { whitelist: true });
    return { dto, errors };
}

describe("KeywordsQueryDto", () => {
    it("parses active=true / active=false", async () => {
        const t = await parse({ active: "true" });
        expect(t.errors).toHaveLength(0);
        expect(t.dto.active).toBe(true);
        const f = await parse({ active: "false" });
        expect(f.errors).toHaveLength(0);
        expect(f.dto.active).toBe(false);
    });

    it("rejects a non-boolean active value", async () => {
        const { errors } = await parse({ active: "maybe" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("accepts a valid priority", async () => {
        const { dto, errors } = await parse({ priority: "HIGH" });
        expect(errors).toHaveLength(0);
        expect(dto.priority).toBe(KeywordPriority.HIGH);
    });

    it("rejects an unknown priority", async () => {
        const { errors } = await parse({ priority: "URGENT" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("trims the search query and collapses blanks to undefined", async () => {
        const filled = await parse({ q: "  café  " });
        expect(filled.errors).toHaveLength(0);
        expect(filled.dto.q).toBe("café");
        const blank = await parse({ q: "   " });
        expect(blank.dto.q).toBeUndefined();
    });

    it("leaves all filters undefined when not provided", async () => {
        const { dto, errors } = await parse({});
        expect(errors).toHaveLength(0);
        expect(dto.active).toBeUndefined();
        expect(dto.priority).toBeUndefined();
        expect(dto.q).toBeUndefined();
    });
});
