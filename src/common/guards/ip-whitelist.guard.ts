import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class IpWhitelistGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const clientIp = request.ip || request.connection.remoteAddress;

    console.log('IP detectada:', clientIp);

    const whitelist = this.configService
      .get<string>('IP_WHITELIST', '127.0.0.1,::1')
      .split(',')
      .map((ip) => ip.trim());

    console.log('Whitelist:', whitelist);

    if (!whitelist.includes(clientIp)) {
      throw new ForbiddenException('Acceso denegado desde esta IP');
    }

    return true;
  }
}