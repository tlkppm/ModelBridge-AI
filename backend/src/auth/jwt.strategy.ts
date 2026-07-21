import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { UnauthorizedException } from '@nestjs/common';
import { Status } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  username?: string;
  role?: string;
  /** 临时用途：2fa_pending 不可访问受保护接口 */
  purpose?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET', 'modelbridge-secret'),
    });
  }

  async validate(payload: JwtPayload) {
    // 登录第二步临时令牌不能当会话用
    if (payload.purpose === '2fa_pending') {
      throw new UnauthorizedException('请完成两步验证');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || user.status !== Status.ACTIVE) {
      throw new UnauthorizedException('用户不存在或已禁用');
    }
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      balance: user.balance,
    };
  }
}