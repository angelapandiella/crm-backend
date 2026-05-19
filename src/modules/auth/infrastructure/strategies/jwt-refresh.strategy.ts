import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy, StrategyOptionsWithRequest } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import { Request } from "express";

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(
    Strategy,
    "jwt-refresh",
) {
    constructor(configService: ConfigService) {
        const options: StrategyOptionsWithRequest = {
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.getOrThrow<string>("JWT_REFRESH_SECRET"),
            passReqToCallback: true,
        };
        super(options);
    }

    async validate(
        req: Request,
        payload: { sub: string; email: string; role: string },
    ) {
        const refreshToken = req
            .get("Authorization")
            ?.replace("Bearer", "")
            .trim();
        return {
            id: payload.sub,
            email: payload.email,
            role: payload.role,
            refreshToken,
        };
    }
}
