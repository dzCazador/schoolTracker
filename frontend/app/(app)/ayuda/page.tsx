"use client";

import { useState } from "react";
import { useAuth } from "../../providers/auth-provider";
import type { UserRole } from "../../services/session";
import { RoleGuard } from "../../components/role-guard";
import {
  GUIA_BIBLIOTECARIA,
  GUIA_PROFESOR,
  type AyudaGuia,
  type AyudaSeccion,
} from "../../content/ayuda";

type TipoGuia = "biblioteca" | "profesores";

type Segmento = { tipo: "texto" | "negrita" | "codigo"; texto: string };

function parseTexto(texto: string): Segmento[] {
  const tokens = texto.split(/(\*\*|`)/g);
  type Estado = { segmentos: Segmento[]; enNegrita: boolean; enCodigo: boolean };
  const inicial: Estado = { segmentos: [], enNegrita: false, enCodigo: false };
  const resultado = tokens.reduce<Estado>(
    (acc, token) => {
      if (token === "**") return { ...acc, enNegrita: !acc.enNegrita };
      if (token === "`") return { ...acc, enCodigo: !acc.enCodigo };
      const tipo = acc.enCodigo ? "codigo" : acc.enNegrita ? "negrita" : "texto";
      return { ...acc, segmentos: [...acc.segmentos, { tipo, texto: token }] };
    },
    inicial
  );
  return resultado.segmentos;
}

function Texto({ texto }: { texto: string }) {
  const segmentos = parseTexto(texto);
  return (
    <>
      {segmentos.map((segmento, index) => {
        const Componente =
          segmento.tipo === "codigo" ? "code" : segmento.tipo === "negrita" ? "strong" : "span";
        return (
          <Componente
            key={index}
            className={segmento.tipo === "codigo" ? "rounded bg-slate-100 px-1 py-0.5 text-slate-900" : undefined}
          >
            {segmento.texto}
          </Componente>
        );
      })}
    </>
  );
}

function Nota({ texto }: { texto: string }) {
  return (
    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm text-amber-800">
        <Texto texto={texto} />
      </p>
    </div>
  );
}

function RenderSeccion({ seccion }: { seccion: AyudaSeccion }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold text-slate-900">{seccion.titulo}</h2>
      {seccion.parrafos?.map((parrafo, index) => (
        <p key={`${seccion.id}-p-${index}`} className="text-slate-700 leading-relaxed">
          <Texto texto={parrafo} />
        </p>
      ))}
      {seccion.pasos ? (
        <ol className="list-decimal pl-6 space-y-2 text-slate-700 leading-relaxed">
          {seccion.pasos.map((paso, index) => (
            <li key={`${seccion.id}-paso-${index}`}>
              <Texto texto={paso} />
            </li>
          ))}
        </ol>
      ) : null}
      {seccion.items ? (
        <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
          {seccion.items.map((item, index) => (
            <li key={`${seccion.id}-item-${index}`}>
              <Texto texto={item} />
            </li>
          ))}
        </ul>
      ) : null}
      {seccion.nota ? <Nota texto={seccion.nota} /> : null}
    </section>
  );
}

export default function AyudaPage() {
  const { user } = useAuth();
  const rol: UserRole | undefined = user?.rol;
  const [tipoGuia, setTipoGuia] = useState<TipoGuia>("biblioteca");

  const guia: AyudaGuia =
    rol === "ADMIN" ? (tipoGuia === "biblioteca" ? GUIA_BIBLIOTECARIA : GUIA_PROFESOR) : GUIA_PROFESOR;

  const esAdmin = rol === "ADMIN";

  return (
    <RoleGuard allowedRoles={["ADMIN", "PROFESOR"]}>
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <header className="mb-6">
            <h1 className="text-2xl font-semibold text-slate-900">{guia.titulo}</h1>
            <p className="mt-1 text-sm text-slate-600">{guia.intro}</p>
          </header>

          {esAdmin && (
            <div className="flex gap-1 rounded-md border border-slate-300 bg-white p-1 mb-6">
              <button
                type="button"
                onClick={() => setTipoGuia("biblioteca")}
                className={[
                  "rounded-md px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-slate-400",
                  tipoGuia === "biblioteca" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100",
                ].join(" ")}
              >
                Para la biblioteca
              </button>
              <button
                type="button"
                onClick={() => setTipoGuia("profesores")}
                className={[
                  "rounded-md px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-slate-400",
                  tipoGuia === "profesores" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100",
                ].join(" ")}
              >
                Para profesores
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Índice de escritorio: siempre visible y fijo */}
            <aside
              className="hidden lg:flex lg:flex-col lg:sticky lg:top-6 lg:w-full"
              aria-label="Índice de la guía"
            >
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Contenido</h3>
              <nav className="space-y-1">
                <ul className="space-y-1">
                  {guia.secciones.map((seccion) => (
                    <li key={seccion.id}>
                      <a
                        href={`#${seccion.id}`}
                        className="block rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        {seccion.titulo}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </aside>

            {/* Índice de móvil: colapsable al principio de la columna única */}
            <details className="block lg:hidden rounded-lg border border-slate-200 bg-white p-4 mb-6">
              <summary
                className="font-semibold text-slate-900 list-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-400 rounded-md"
              >
                Índice de la guía
              </summary>
              <nav className="mt-3 space-y-1" aria-label="Índice de la guía">
                <ul className="space-y-1">
                  {guia.secciones.map((seccion) => (
                    <li key={seccion.id}>
                      <a
                        href={`#${seccion.id}`}
                        className="block rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        {seccion.titulo}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </details>

            <div className="lg:col-span-9 space-y-8" aria-label="Contenido de la guía">
              {guia.secciones.map((seccion) => (
                <RenderSeccion key={seccion.id} seccion={seccion} />
              ))}
            </div>
          </div>
        </div>
      </main>
    </RoleGuard>
  );
}
