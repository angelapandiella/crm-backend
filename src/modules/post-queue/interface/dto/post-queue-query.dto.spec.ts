import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { PostQueueQueryDto } from "./post-queue-query.dto";
import { QueueStatus } from "../../domain/post-queue.entity";

async function parse(query: Record<string, unknown>) {
    const dto = plainToInstance(PostQueueQueryDto, query, {
        enableImplicitConversion: false,
    });
    const errors = await validate(dto, { whitelist: true });
    return { dto, errors };
}

describe("PostQueueQueryDto", () => {
    it("accepts a single valid status", async () => {
        const { dto, errors } = await parse({ status: "PENDING" });
        expect(errors).toHaveLength(0);
        expect(dto.status).toEqual([QueueStatus.PENDING]);
    });

    it("splits a comma-separated list and trims whitespace", async () => {
        const { dto, errors } = await parse({ status: "PENDING, FAILED" });
        expect(errors).toHaveLength(0);
        expect(dto.status).toEqual([QueueStatus.PENDING, QueueStatus.FAILED]);
    });

    it("accepts repeated query params", async () => {
        const { dto, errors } = await parse({
            status: ["PENDING", "COMPLETED"],
        });
        expect(errors).toHaveLength(0);
        expect(dto.status).toEqual([
            QueueStatus.PENDING,
            QueueStatus.COMPLETED,
        ]);
    });

    it("rejects an unknown status", async () => {
        const { errors } = await parse({ status: "NOPE" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("rejects an empty status (?status=)", async () => {
        const { errors } = await parse({ status: "" });
        expect(errors.length).toBeGreaterThan(0);
    });

    it("trims the search query and collapses blanks to undefined", async () => {
        const filled = await parse({ q: "  seo  " });
        expect(filled.errors).toHaveLength(0);
        expect(filled.dto.q).toBe("seo");
        const blank = await parse({ q: "  " });
        expect(blank.dto.q).toBeUndefined();
    });

    it("leaves status and q undefined when not provided", async () => {
        const { dto, errors } = await parse({});
        expect(errors).toHaveLength(0);
        expect(dto.status).toBeUndefined();
        expect(dto.q).toBeUndefined();
    });
});
