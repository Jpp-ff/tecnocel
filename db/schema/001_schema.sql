-- 001_schema.sql — Responsabilidad ÚNICA: crear el esquema inicial de Tecnocel.
-- Solo estructura, sin datos (los de prueba están en db/seeds/).
-- En local, Postgres lo ejecuta solo la primera vez (volumen vacío); para volver a
-- aplicarlo: docker compose down -v && docker compose up -d
-- En una base vacía fuera de Docker (producción): cd backend && npm run db:schema

-- ── Inventario ───────────────────────────────────────────
CREATE TABLE inventario (
  id            TEXT PRIMARY KEY,                 -- TC-<epoch ms>
  marca         TEXT NOT NULL,
  calidad       TEXT NOT NULL,
  modelo        TEXT NOT NULL,
  precio        NUMERIC(10,2) NOT NULL,
  stock         INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  stock_minimo  INTEGER NOT NULL DEFAULT 3,
  fecha_alta    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Movimientos de stock ─────────────────────────────────
-- marca y modelo se copian para conservar el historial si se borra la pieza.
CREATE TABLE movimientos (
  id_movimiento     TEXT PRIMARY KEY,             -- MOV-<epoch ms>
  id_pieza          TEXT REFERENCES inventario (id) ON DELETE SET NULL,
  marca             TEXT,
  modelo            TEXT,
  tipo              TEXT NOT NULL,                -- entrada | salida
  cantidad          INTEGER NOT NULL,             -- negativa en las salidas
  stock_resultante  INTEGER NOT NULL,
  fecha             TIMESTAMPTZ NOT NULL DEFAULT now(),
  motivo            TEXT
);

CREATE INDEX idx_movimientos_fecha    ON movimientos (fecha DESC);
CREATE INDEX idx_movimientos_id_pieza ON movimientos (id_pieza);

-- ── Órdenes de servicio ──────────────────────────────────
CREATE TABLE ordenes_servicio (
  id_orden           TEXT PRIMARY KEY,            -- ORD-<epoch ms>
  nombre_cliente     TEXT NOT NULL,
  telefono           TEXT NOT NULL,
  dispositivo        TEXT NOT NULL,
  modelo_especifico  TEXT NOT NULL DEFAULT '',
  problema           TEXT NOT NULL,
  estado             TEXT NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente', 'en_reparacion', 'listo', 'entregado')),
  fecha_cotizacion   TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_listo        TIMESTAMPTZ,
  fecha_entrega      TIMESTAMPTZ,
  notas_entrega      TEXT NOT NULL DEFAULT '',
  notificado         BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_ordenes_telefono ON ordenes_servicio (telefono);

-- ── Usuarios del panel ───────────────────────────────────
CREATE TABLE usuarios (
  id              TEXT PRIMARY KEY,               -- USR-<epoch ms>
  nombre          TEXT NOT NULL,
  email           TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  fecha_registro  TIMESTAMPTZ NOT NULL DEFAULT now(),
  rol             TEXT NOT NULL DEFAULT 'tecnico',
  estado          TEXT NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente', 'aprobado', 'denegado'))
);

CREATE UNIQUE INDEX uq_usuarios_email ON usuarios (lower(email));

-- ── Tokens de recuperación de contraseña ─────────────────
CREATE TABLE tokens_reset (
  token_hash  TEXT PRIMARY KEY,                   -- SHA-256; el token en claro solo va en el enlace
  email       TEXT NOT NULL UNIQUE,               -- un token vigente por correo
  expira      TIMESTAMPTZ NOT NULL
);

-- ── Sesiones de login ────────────────────────────────────
-- email, nombre y rol se obtienen con JOIN a usuarios, lo que permite
-- rechazar sesiones de usuarios que ya no estén aprobados.
CREATE TABLE sesiones (
  token_hash  TEXT PRIMARY KEY,                   -- SHA-256 del token de sesión
  usuario_id  TEXT NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  creada      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Resultados de analytics (Python) ─────────────────────
-- Cada corrida reemplaza el contenido completo de estas tablas.
CREATE TABLE predicciones_demanda (
  generado                           TIMESTAMPTZ NOT NULL DEFAULT now(),
  modelo                             TEXT PRIMARY KEY,
  stock                              INTEGER NOT NULL,
  unidades_predichas_proxima_semana  NUMERIC NOT NULL,
  alerta                             TEXT NOT NULL
);

CREATE TABLE predicciones_merma (
  generado        TIMESTAMPTZ NOT NULL DEFAULT now(),
  modelo          TEXT PRIMARY KEY,
  total_salidas   INTEGER NOT NULL,
  total_perdidas  INTEGER NOT NULL,
  pct_merma       NUMERIC NOT NULL
);

CREATE TABLE predicciones_conversion (
  generado                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  id_orden                 TEXT PRIMARY KEY,
  nombre_cliente           TEXT NOT NULL,
  probabilidad_conversion  NUMERIC NOT NULL
);
