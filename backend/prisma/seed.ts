import { PrismaClient } from '@prisma/client';

const escuelas = [
  { nombre: 'CPEM N° 31', sigla: 'CPEM 31' },
  { nombre: 'EPET N° 26', sigla: 'EPET 26' },
  { nombre: 'EPEA N° 3', sigla: 'EPEA 3' },
  { nombre: 'Jardín N° 67', sigla: 'JARDIN 67' },
];

const prisma = new PrismaClient();

try {
  for (const escuela of escuelas) {
    await prisma.school.upsert({
      where: { sigla: escuela.sigla },
      update: { nombre: escuela.nombre },
      create: escuela,
    });
  }
} finally {
  await prisma.$disconnect();
}
