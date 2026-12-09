import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

function leerArg(nombre) {
  const prefijo = `--${nombre}=`;
  const arg = process.argv.find((a) => a.startsWith(prefijo));
  return arg ? arg.slice(prefijo.length) : undefined;
}

function tieneFlag(nombre) {
  return process.argv.includes(`--${nombre}`);
}

async function pedir(prompt, oculto = false) {
  if (!oculto) {
    const rl = createInterface({ input, output });
    const valor = await rl.question(prompt);
    rl.close();
    return valor.trim();
  }

  // Sin eco básico para clave en terminal interactiva.
  output.write(prompt);
  return await new Promise((resolve) => {
    let valor = '';
    const onData = (chunk) => {
      const str = chunk.toString('utf8');
      if (str === '\n' || str === '\r' || str === '\r\n') {
        input.setRawMode?.(false);
        input.pause();
        input.removeListener('data', onData);
        output.write('\n');
        resolve(valor.trim());
      } else if (str === '\u0003') {
        process.exit(1);
      } else if (str === '\u007f' || str === '\b') {
        valor = valor.slice(0, -1);
      } else {
        valor += str;
      }
    };
    if (input.isTTY) input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

async function main() {
  const forzar = tieneFlag('forzar');
  let usuario = leerArg('usuario');
  let clave = leerArg('clave');

  if (!usuario) usuario = await pedir('Usuario ADMIN: ', false);
  if (!clave) clave = await pedir('Clave (mínimo 12 caracteres): ', true);

  usuario = usuario.trim().toLowerCase();
  if (!usuario || /\s/.test(usuario)) {
    console.error('El usuario es obligatorio y no debe contener espacios.');
    process.exit(1);
  }
  if (!clave || clave.length < 12) {
    console.error('La clave debe tener al menos 12 caracteres.');
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  if (!databaseUrl || !directUrl) {
    console.error('Faltan DATABASE_URL y/o DIRECT_URL en el entorno.');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const adminExistente = await prisma.user.findFirst({
      where: { rol: 'ADMIN' },
      select: { id: true, usuario: true },
    });

    if (adminExistente && !forzar) {
      console.error(
        `Ya existe un usuario ADMIN (${adminExistente.usuario}). Usa --forzar para crear otro.`,
      );
      process.exit(1);
    }

    const existente = await prisma.user.findUnique({ where: { usuario }, select: { id: true } });
    if (existente) {
      console.error('El usuario ya existe. Elegí otro nombre de usuario.');
      process.exit(1);
    }

    // argon2 0.31 defaults to argon2id. argon2.argon2id is undefined under ESM import, so do not pass it.
    const claveHash = await argon2.hash(clave);
    const creado = await prisma.user.create({
      data: {
        usuario,
        claveHash,
        rol: 'ADMIN',
        activo: true,
      },
      select: { id: true, usuario: true, rol: true, activo: true },
    });

    console.log(`Usuario ADMIN creado: ${creado.usuario} (${creado.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('No se pudo crear el usuario ADMIN:', error instanceof Error ? error.message : error);
  process.exit(1);
});
