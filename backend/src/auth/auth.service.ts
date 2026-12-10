import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LoginDto } from './dto/login.dto.js';

export interface LoginResult {
  accessToken: string;
  usuario: {
    usuario: string;
    rol: 'ADMIN' | 'PROFESOR';
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto, ip: string): Promise<LoginResult> {
    const usuario = await this.prisma.user.findUnique({
      where: { usuario: dto.usuario },
      select: { id: true, usuario: true, claveHash: true, rol: true, activo: true },
    });

    if (!usuario || !usuario.activo) {
      await this.registrarLoginFallido(usuario?.id, ip, usuario ? 'USUARIO_INACTIVO' : 'USUARIO_NO_ENCONTRADO');
      throw this.errorCredenciales();
    }

    const claveValida = await this.verificarClave(usuario.claveHash, dto.clave);
    if (!claveValida) {
      await this.registrarLoginFallido(usuario.id, ip, 'CLAVE_INVALIDA');
      throw this.errorCredenciales();
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: usuario.id },
        data: { ultimoLoginAt: now },
      }),
      this.prisma.auditLog.create({
        data: {
          usuarioId: usuario.id,
          accion: 'LOGIN',
          entidad: 'User',
          entidadId: usuario.id,
          detalle: { resultado: 'EXITO', ip },
        },
      }),
    ]);

    // iss/aud come from JwtModule signOptions. Repeating them in the payload makes
    // jsonwebtoken throw "Bad options.audience ... payload already has an aud property".
    const payload = {
      sub: usuario.id,
      usuario: usuario.usuario,
      rol: usuario.rol as 'ADMIN' | 'PROFESOR',
    };

    const accessToken = await this.jwt.signAsync(payload);

    return {
      accessToken,
      usuario: {
        usuario: usuario.usuario,
        rol: usuario.rol as 'ADMIN' | 'PROFESOR',
      },
    };
  }

  private async verificarClave(hash: string, clave: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, clave);
    } catch {
      return false;
    }
  }

  private async registrarLoginFallido(
    usuarioId: string | undefined,
    ip: string,
    motivo: string,
  ): Promise<void> {
    if (!usuarioId) return;
    try {
      await this.prisma.auditLog.create({
        data: {
          usuarioId,
          accion: 'LOGIN',
          entidad: 'User',
          entidadId: usuarioId,
          detalle: { resultado: 'FALLO', motivo, ip },
        },
      });
    } catch {
      // No bloquear la respuesta de login por un fallo de auditoría.
    }
  }

  private errorCredenciales(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'UNAUTHENTICATED',
      message: 'usuario o clave incorrectos',
    });
  }
}
