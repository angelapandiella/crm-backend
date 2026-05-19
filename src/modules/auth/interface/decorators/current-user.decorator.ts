import { createParamDecorator, ExecutionContext } from "@nestjs/common";

// Usage: @CurrentUser() user — returns the whole req.user object
// Usage: @CurrentUser('id') id — returns a specific field
export const CurrentUser = createParamDecorator(
    (field: string | undefined, ctx: ExecutionContext) => {
        const request = ctx.switchToHttp().getRequest();
        const user = request.user;
        return field ? user?.[field] : user;
    },
);
