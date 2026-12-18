-- Voto Abierto: esquema de la base de datos (PostgreSQL 14 o superior)
-- Doble sobre: "sobres_exteriores" une a cada persona con su sobre vigente; "urna" guarda los votos cifrados.
-- Al cierre se separan: se exporta la urna sin la tabla de sobres exteriores.

create table if not exists padron (
  dni         bigint primary key,
  apellido    text not null,
  nombre      text not null,
  provincia   text not null,
  distrito    text not null,
  afiliacion  text not null default ''
);

create table if not exists sobres_exteriores (
  dni       bigint primary key references padron(dni),
  sobre     text not null,            -- código del sobre vigente de esta persona
  emitido   timestamptz not null default now(),
  cambios   int not null default 0    -- cuántas veces cambió el voto
);

create table if not exists urna (
  registro   bigserial,
  sobre      text primary key,        -- código que recibe el votante como comprobante
  cifrado    bytea not null,          -- sobre interior: el voto cifrado con la clave pública de la elección
  provincia  text not null,
  distrito   text not null,
  red        text not null,           -- huella de la conexión (no la IP en claro)
  estado     text not null default 'vigente' check (estado in ('vigente','reemplazado','anulado')),
  emitido    timestamptz not null default now()
);
create index if not exists urna_red on urna(red) where estado = 'vigente';

create table if not exists participacion (
  provincia  text not null,
  distrito   text not null,
  votaron    int not null default 0,
  primary key (provincia, distrito)
);

create table if not exists alertas (
  red     text primary key,
  votos   int not null,
  estado  text not null default 'pendiente' check (estado in ('pendiente','validado','anulado')),
  desde   timestamptz not null default now()
);

create table if not exists eleccion (
  id            int primary key default 1 check (id = 1),
  clave_publica text not null,
  huella_padron text,
  abierta       boolean not null default true
);
