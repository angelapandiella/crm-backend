import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ArticlesQueryDto } from "./articles-query.dto";
import { ArticleStatus } from "../../domain/article.entity";

async function parse(query: Record<string, unknown>) {
    const dto = plainToInstance(ArticlesQueryDto, query, {
        enableImplicitConversion: false,
    });
    const errors = await validate(dto, { whitelist: true });
    return { dto, errors };
}

describe("ArticlesQueryDto", () => {
    it("accepts a single valid status", async () => {
        const { dto, errors } = await parse({ status: "REVIEW_PENDING" });
        expect(errors).toHaveLength(0);
        expect(dto.status).toEqual([ArticleStatus.REVIEW_PENDING]);
    });

    it("splits a comma-separated list and trims whitespace", async () => {
        const { dto, errors } = await parse({
            status: "REVIEW_PENDING, APPROVED ,POSTED",
        });
        expect(errors).toHaveLength(0);
        expect(dto.status).toEqual([
            ArticleStatus.REVIEW_PENDING,
            ArticleStatus.APPROVED,
            ArticleStatus.POSTED,
        ]);
    });

    it("leaves status undefined when not provided", async () => {
        const { dto, errors } = await parse({});
        expect(errors).toHaveLength(0);
        expect(dto.status).toBeUndefined();
    });

    it("rejects an unknown value", async () => {
        const { errors } = await parse({ status: "WAT" });
        expect(errors.length).toBeGreaterThan(0);
        const messages = errors.flatMap((e) =>
            Object.values(e.constraints ?? {}),
        );
        expect(messages.some((m) => m.includes("status"))).toBe(true);
    });

    it("rejects a list containing an unknown value", async () => {
        const { errors } = await parse({ status: "REVIEW_PENDING,NOPE" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("rejects an empty list (e.g. ?status=)", async () => {
        const { errors } = await parse({ status: "" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("accepts repeated query params (Nest delivers them as an array)", async () => {
        const { dto, errors } = await parse({
            status: ["REVIEW_PENDING", "APPROVED"],
        });
        expect(errors).toHaveLength(0);
        expect(dto.status).toEqual([
            ArticleStatus.REVIEW_PENDING,
            ArticleStatus.APPROVED,
        ]);
    });
});
