import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';

@Injectable()
export class IpWhitelistGuard implements CanActivate {
  private readonly logger = new Logger(IpWhitelistGuard.name);

  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    
    const clientIp =
      request.headers['x-forwarded-for']?.split(',')[0].trim() ||
      request.headers['x-real-ip'] ||
      request.ip ||
      request.connection.remoteAddress;

    const whitelist = this.configService
      .get<string>('IP_WHITELIST', '127.0.0.1,::1,::ffff:127.0.0.1')
      .split(',')
      .map((ip) => ip.trim());

    this.logger.log(`Acceso desde IP: ${clientIp}`);

    if (!whitelist.includes(clientIp)) {
      this.logger.warn(`IP bloqueada: ${clientIp}`);
      throw new ForbiddenException('Acceso denegado desde esta IP');
    }

    return true;
  }
}