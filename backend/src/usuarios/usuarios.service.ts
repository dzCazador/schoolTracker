import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUsuarioDto } from './dto/create-usuario.dto.js';
import type { UpdateUsuarioDto } from './dto/update-usuario.dto.js';
import type { CambiarClaveDto } from './dto/cambiar-clave.dto.js';

const USUARIO_SELECT = {
  id: true,
  usuario: true,
  rol: true,
  activo: true,
  ultimoLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    return this.prisma.user.findMany({
      orderBy: { usuario: 'asc' },
      select: USUARIO_SELECT,
    });
  }

  async crear(dto: CreateUsuarioDto, actorId: string) {
    // argon2 0.31 defaults to argon2id; argon2.argon2id is undefined under ESM import.
    const claveHash = await argon2.hash(dto.clave);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const usuario = await tx.user.create({
          data: {
            usuario: dto.usuario,
            claveHash,
            rol: dto.rol,
            activo: dto.activo,
          },
          select: USUARIO_SELECT,
        });

        await tx.auditLog.create({
          data: {
            usuarioId: actorId,
            accion: 'CREAR',
            entidad: 'User',
            entidadId: usuario.id,
            detalle: { usuario: usuario.usuario, rol: usuario.rol, activo: usuario.activo },
          },
        });

        return usuario;
      });
    } catch (error) {
      this.manejarErrorPrisma(error);
    }
  }

  async actualizar(id: string, dto: UpdateUsuarioDto, actorId: string) {
    const existente = await this.prisma.user.findUnique({ where: { id }, select: USUARIO_SELECT });
    if (!existente) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Usuario no encontrado' });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const usuario = await tx.user.update({
          where: { id },
          data: {
            ...(dto.rol !== undefined ? { rol: dto.rol } : {}),
            ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
          },
          select: USUARIO_SELECT,
        });

        await tx.auditLog.create({
          data: {
            usuarioId: actorId,
            accion: 'MODIFICAR',
            entidad: 'User',
            entidadId: usuario.id,
            detalle: {
              antes: { rol: existente.rol, activo: existente.activo },
              despues: { rol: usuario.rol, activo: usuario.activo },
            },
          },
        });

        return usuario;
      });
    } catch (error) {
      this.manejarErrorPrisma(error);
    }
  }

  async cambiarClave(id: string, dto: CambiarClaveDto, actorId: string) {
    const existente = await this.prisma.user.findUnique({ where: { id }, select: { id: true, usuario: true } });
    if (!existente) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Usuario no encontrado' });

    // argon2 0.31 defaults to argon2id; argon2.argon2id is undefined under ESM import.
    const claveHash = await argon2.hash(dto.clave);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { claveHash } });
      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'MODIFICAR',
          entidad: 'User',
          entidadId: id,
          detalle: { usuario: existente.usuario, cambio: 'CLAVE' },
        },
      });
    });

    return { id, usuario: existente.usuario };
  }

  private manejarErrorPrisma(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException({ code: 'DUPLICATE_USER', message: 'El usuario ya existe' });
    }
    throw error;
  }
}
