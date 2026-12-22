-- =====================================================================
-- AMARU-MDD · Esquema de base de datos (PostgreSQL 16)
-- Base de datos: "AMARU_DB". Las comillas son necesarias: sin ellas
-- PostgreSQL convierte el nombre a minúsculas.
--   createdb AMARU_DB && psql -d AMARU_DB -v ON_ERROR_STOP=1 -f schema.sql
--
-- Convenciones
--   * Claves primarias UUID. Importes en NUMERIC(12,2) y en soles (PEN).
--   * Los CHECK, UNIQUE y FK son la última barrera; la regla vive en el dominio.
--   * "RN-xx" señala la regla de negocio que protege cada restricción.
-- =====================================================================
BEGIN;

-- ---------- Tipos ENUM ----------
CREATE TYPE rol_usuario          AS ENUM ('ARTESANO','COMPRADOR','COORDINADOR','ADMINISTRADOR');
CREATE TYPE estado_verificacion  AS ENUM ('PENDIENTE','VERIFICADO','OBSERVADO');
CREATE TYPE estado_consentimiento AS ENUM ('PENDIENTE','VIGENTE','RETIRADO');
CREATE TYPE estado_publicacion   AS ENUM ('BORRADOR','PENDIENTE_APROBACION','PUBLICADO','PENDIENTE_CORRECCION','DESPUBLICADO');
CREATE TYPE tipo_producto        AS ENUM ('FISICO','DIGITAL');
CREATE TYPE modalidad_entrega    AS ENUM ('ENVIO','RECOJO','DIGITAL');
CREATE TYPE estado_pedido        AS ENUM ('PENDIENTE_PAGO','PAGADO','EN_PREPARACION','ENVIADO','ENTREGADO','CANCELADO');
CREATE TYPE estado_envio         AS ENUM ('PENDIENTE_PREPARACION','LISTO_DESPACHO','ENVIADO','ENTREGADO','INCIDENCIA');
CREATE TYPE tipo_evidencia       AS ENUM ('FOTO','FIRMA');
CREATE TYPE estado_reserva       AS ENUM ('PENDIENTE_PAGO','CONFIRMADA','REALIZADA','CANCELADA');
CREATE TYPE origen_cancelacion   AS ENUM ('COMPRADOR','COMUNIDAD','SISTEMA');
CREATE TYPE estado_pago          AS ENUM ('INICIADO','AUTORIZADO','RECHAZADO','PENDIENTE_CONCILIACION');
CREATE TYPE estado_reembolso     AS ENUM ('PENDIENTE','COMPLETADO','FALLIDO');
CREATE TYPE estado_comision      AS ENUM ('PENDIENTE','LIQUIDADA','ANULADA');
CREATE TYPE estado_liquidacion   AS ENUM ('PENDIENTE_PAGO','PAGADA','PAGO_OBSERVADO');
CREATE TYPE estado_resena        AS ENUM ('PUBLICADA','PENDIENTE_MODERACION','OCULTA');
CREATE TYPE estado_notificacion  AS ENUM ('PENDIENTE','ENVIADA','FALLIDA');

-- ---------- Funciones de apoyo ----------
CREATE FUNCTION fn_actualizar_fecha() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.actualizado_en := now(); RETURN NEW; END $$;

CREATE FUNCTION fn_bitacora_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'bitacora_auditoria es inmutable: % no permitido', TG_OP
      USING ERRCODE = 'insufficient_privilege'; END $$;

-- ---------- Comunidades, usuarios y artesanos ----------
CREATE TABLE comunidad (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre         VARCHAR(120) NOT NULL UNIQUE,
  pueblo         VARCHAR(80)  NOT NULL,               -- Ese Eja, Harakbut, Matsigenka
  region         VARCHAR(80)  NOT NULL DEFAULT 'Madre de Dios',
  historia       TEXT,
  imagen_url     TEXT,
  permite_recojo BOOLEAN NOT NULL DEFAULT TRUE,       -- CU-04 A2
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE usuario (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre         VARCHAR(150) NOT NULL,
  email          VARCHAR(254) NOT NULL,
  password_hash  TEXT NOT NULL,
  telefono       VARCHAR(20),
  rol            rol_usuario NOT NULL,
  comunidad_id   UUID REFERENCES comunidad(id) ON DELETE RESTRICT,  -- ámbito del coordinador
  activo         BOOLEAN NOT NULL DEFAULT TRUE,       -- los usuarios se desactivan, no se borran
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_coordinador_comunidad CHECK (rol <> 'COORDINADOR' OR comunidad_id IS NOT NULL)
);
CREATE UNIQUE INDEX uq_usuario_email ON usuario (lower(email));

CREATE TABLE refresh_token (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,                   -- nunca el token en claro
  familia_id  UUID NOT NULL,                          -- detecta la reutilización de un token rotado
  expira_en   TIMESTAMPTZ NOT NULL,
  revocado_en TIMESTAMPTZ,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_refresh_usuario ON refresh_token (usuario_id);

-- RN-05: el consentimiento es un acuerdo con la comunidad.
-- "Vencido" no es un estado: se deduce de vigente_hasta.
CREATE TABLE consentimiento (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comunidad_id   UUID NOT NULL REFERENCES comunidad(id) ON DELETE RESTRICT,
  documento_url  TEXT NOT NULL,
  estado         estado_consentimiento NOT NULL DEFAULT 'PENDIENTE',
  vigente_desde  DATE NOT NULL,
  vigente_hasta  DATE NOT NULL,
  validado_por   UUID REFERENCES usuario(id) ON DELETE RESTRICT,
  validado_en    TIMESTAMPTZ,
  retirado_en    TIMESTAMPTZ,
  motivo_retiro  TEXT,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_consentimiento_fechas   CHECK (vigente_hasta >= vigente_desde),
  CONSTRAINT ck_consentimiento_validado CHECK (estado = 'PENDIENTE' OR (validado_por IS NOT NULL AND validado_en IS NOT NULL)),
  CONSTRAINT ck_consentimiento_retiro   CHECK ((estado = 'RETIRADO') = (retirado_en IS NOT NULL))
);
CREATE INDEX ix_consentimiento_comunidad ON consentimiento (comunidad_id, estado, vigente_hasta);

CREATE TABLE artesano (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id         UUID NOT NULL UNIQUE REFERENCES usuario(id) ON DELETE RESTRICT,
  comunidad_id       UUID NOT NULL REFERENCES comunidad(id) ON DELETE RESTRICT,
  biografia          TEXT,
  especialidad       VARCHAR(120),
  foto_url           TEXT,
  cuenta_liquidacion VARCHAR(60),                     -- dato del beneficiario (CU-11)
  estado             estado_verificacion NOT NULL DEFAULT 'PENDIENTE',   -- RN-01
  observacion        TEXT,
  verificado_por     UUID REFERENCES usuario(id) ON DELETE RESTRICT,
  verificado_en      TIMESTAMPTZ,
  comision_aplicada  NUMERIC(5,4) CHECK (comision_aplicada BETWEEN 0 AND 1), -- NULL = tasa general
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_artesano_verificado CHECK (estado <> 'VERIFICADO' OR (verificado_por IS NOT NULL AND verificado_en IS NOT NULL)),
  CONSTRAINT ck_artesano_observado  CHECK (estado <> 'OBSERVADO' OR observacion IS NOT NULL)
);
CREATE INDEX ix_artesano_comunidad ON artesano (comunidad_id);
CREATE INDEX ix_artesano_estado    ON artesano (estado);

CREATE TABLE documento_artesano (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artesano_id UUID NOT NULL REFERENCES artesano(id) ON DELETE CASCADE,
  tipo        VARCHAR(40) NOT NULL CHECK (tipo IN ('CONSTANCIA_COMUNAL','IDENTIDAD','OTRO')),
  archivo_url TEXT NOT NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_documento_artesano ON documento_artesano (artesano_id);

-- ---------- Catálogo ----------
CREATE TABLE producto (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artesano_id    UUID NOT NULL REFERENCES artesano(id) ON DELETE RESTRICT,
  comunidad_id   UUID REFERENCES comunidad(id) ON DELETE RESTRICT,
  tipo           tipo_producto NOT NULL DEFAULT 'FISICO',
  nombre         VARCHAR(150) NOT NULL,
  descripcion    TEXT NOT NULL DEFAULT '',
  historia       TEXT,
  categoria      VARCHAR(60) NOT NULL,
  material       VARCHAR(120),
  tecnica        VARCHAR(120),
  dimensiones    VARCHAR(120),
  peso_gramos    INTEGER CHECK (peso_gramos > 0),
  precio         NUMERIC(12,2) NOT NULL CHECK (precio > 0),
  stock          INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),          -- RN-08
  archivo_digital_url TEXT,
  estado         estado_publicacion NOT NULL DEFAULT 'BORRADOR',
  observacion    TEXT,
  publicado_en   TIMESTAMPTZ,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- RN-03: fuera de BORRADOR, comunidad, material y técnica son obligatorios
  CONSTRAINT ck_producto_rn03 CHECK (estado = 'BORRADOR' OR
    (comunidad_id IS NOT NULL AND coalesce(btrim(material),'') <> '' AND coalesce(btrim(tecnica),'') <> '')),
  CONSTRAINT ck_producto_observacion CHECK (estado <> 'PENDIENTE_CORRECCION' OR observacion IS NOT NULL)
);
CREATE INDEX ix_producto_artesano ON producto (artesano_id);
CREATE INDEX ix_producto_catalogo ON producto (comunidad_id, categoria, precio) WHERE estado = 'PUBLICADO';
CREATE INDEX ix_producto_estado   ON producto (estado);

CREATE TABLE experiencia (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artesano_id      UUID NOT NULL REFERENCES artesano(id) ON DELETE RESTRICT,
  comunidad_id     UUID REFERENCES comunidad(id) ON DELETE RESTRICT,
  nombre           VARCHAR(150) NOT NULL,
  descripcion      TEXT NOT NULL DEFAULT '',
  historia         TEXT,
  categoria        VARCHAR(60) NOT NULL,
  material         VARCHAR(120),
  tecnica          VARCHAR(120),
  itinerario       JSONB NOT NULL DEFAULT '[]',
  requisitos       TEXT,
  incluye          TEXT,
  no_incluye       TEXT,
  punto_encuentro  VARCHAR(200),
  duracion_minutos INTEGER NOT NULL CHECK (duracion_minutos > 0),
  aforo            INTEGER NOT NULL CHECK (aforo > 0),                   -- RN-06
  precio           NUMERIC(12,2) NOT NULL CHECK (precio > 0),            -- por persona
  estado           estado_publicacion NOT NULL DEFAULT 'BORRADOR',
  observacion      TEXT,
  publicado_en     TIMESTAMPTZ,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_experiencia_rn03 CHECK (estado = 'BORRADOR' OR
    (comunidad_id IS NOT NULL AND coalesce(btrim(material),'') <> '' AND coalesce(btrim(tecnica),'') <> '')),
  CONSTRAINT ck_experiencia_observacion CHECK (estado <> 'PENDIENTE_CORRECCION' OR observacion IS NOT NULL)
);
CREATE INDEX ix_experiencia_artesano  ON experiencia (artesano_id);
CREATE INDEX ix_experiencia_comunidad ON experiencia (comunidad_id);
CREATE INDEX ix_experiencia_estado    ON experiencia (estado);

-- Mínimo 3 por ficha: lo comprueba esPublicable() (RNF-12)
CREATE TABLE foto (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id    UUID REFERENCES producto(id) ON DELETE CASCADE,
  experiencia_id UUID REFERENCES experiencia(id) ON DELETE CASCADE,
  url            TEXT NOT NULL,
  texto_alt      VARCHAR(200) NOT NULL,
  mime           VARCHAR(40) NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  tamano_bytes   INTEGER NOT NULL CHECK (tamano_bytes > 0),
  orden          SMALLINT NOT NULL DEFAULT 0,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_foto_un_dueno CHECK (num_nonnulls(producto_id, experiencia_id) = 1)
);
CREATE INDEX ix_foto_producto    ON foto (producto_id, orden);
CREATE INDEX ix_foto_experiencia ON foto (experiencia_id, orden);

CREATE TABLE cupo_fecha (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiencia_id UUID NOT NULL REFERENCES experiencia(id) ON DELETE CASCADE,  -- composición
  fecha          DATE NOT NULL,
  hora_inicio    TIME NOT NULL DEFAULT '08:00',       -- hora de Lima; base del cálculo de RN-07
  cupos_totales  INTEGER NOT NULL CHECK (cupos_totales > 0),
  cupos_libres   INTEGER NOT NULL,
  habilitado     BOOLEAN NOT NULL DEFAULT TRUE,
  declarado_por  UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  CONSTRAINT ck_cupos_rango CHECK (cupos_libres BETWEEN 0 AND cupos_totales), -- RN-06
  CONSTRAINT uq_cupo_experiencia_fecha UNIQUE (experiencia_id, fecha),
  CONSTRAINT uq_cupo_id_experiencia    UNIQUE (id, experiencia_id)            -- destino de FK compuesta
);
CREATE INDEX ix_cupo_fecha ON cupo_fecha (fecha);

-- ---------- Carrito, direcciones y cobertura ----------
CREATE TABLE carrito_item (
  usuario_id  UUID NOT NULL REFERENCES usuario(id)  ON DELETE CASCADE,
  producto_id UUID NOT NULL REFERENCES producto(id) ON DELETE CASCADE,
  cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
  agregado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, producto_id)
);

CREATE TABLE zona_envio (
  departamento VARCHAR(60) PRIMARY KEY,
  con_cobertura BOOLEAN NOT NULL DEFAULT TRUE,
  costo        NUMERIC(12,2) NOT NULL CHECK (costo >= 0),   -- por paquete (uno por artesano)
  dias_transito SMALLINT NOT NULL CHECK (dias_transito > 0)
);

CREATE TABLE direccion (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id   UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  destinatario VARCHAR(150) NOT NULL,
  telefono     VARCHAR(20)  NOT NULL,
  departamento VARCHAR(60)  NOT NULL REFERENCES zona_envio(departamento) ON DELETE RESTRICT,
  provincia    VARCHAR(80)  NOT NULL,
  distrito     VARCHAR(80)  NOT NULL,
  linea        VARCHAR(200) NOT NULL,
  referencia   VARCHAR(200),
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_direccion_usuario ON direccion (usuario_id);

-- ---------- Pedidos y envíos ----------
CREATE TABLE pedido (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo             VARCHAR(20) NOT NULL UNIQUE,
  comprador_id       UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  estado             estado_pedido NOT NULL DEFAULT 'PENDIENTE_PAGO',
  modalidad          modalidad_entrega NOT NULL,
  direccion_entrega  JSONB,                           -- copia: no cambia si se edita la dirección
  subtotal           NUMERIC(12,2) NOT NULL CHECK (subtotal > 0),
  costo_envio        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (costo_envio >= 0),
  total              NUMERIC(12,2) NOT NULL,
  pagado_en          TIMESTAMPTZ,
  entregado_en       TIMESTAMPTZ,
  cancelado_en       TIMESTAMPTZ,
  motivo_cancelacion TEXT,
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_pedido_total     CHECK (total = subtotal + costo_envio),
  CONSTRAINT ck_pedido_direccion CHECK (modalidad <> 'ENVIO' OR direccion_entrega IS NOT NULL),
  -- RN-08: ningún estado posterior se alcanza sin pago confirmado
  CONSTRAINT ck_pedido_rn08      CHECK (estado IN ('PENDIENTE_PAGO','CANCELADO') OR pagado_en IS NOT NULL),
  CONSTRAINT ck_pedido_entregado CHECK (estado <> 'ENTREGADO' OR entregado_en IS NOT NULL)
);
CREATE INDEX ix_pedido_comprador ON pedido (comprador_id, creado_en DESC);
CREATE INDEX ix_pedido_estado    ON pedido (estado);

CREATE TABLE detalle_pedido (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id       UUID NOT NULL REFERENCES pedido(id)   ON DELETE CASCADE,   -- composición
  producto_id     UUID NOT NULL REFERENCES producto(id) ON DELETE RESTRICT,
  artesano_id     UUID NOT NULL REFERENCES artesano(id) ON DELETE RESTRICT,
  nombre_producto VARCHAR(150) NOT NULL,              -- valores históricos
  precio_unitario NUMERIC(12,2) NOT NULL CHECK (precio_unitario > 0),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  requiere_envio  BOOLEAN NOT NULL,
  subtotal        NUMERIC(12,2) GENERATED ALWAYS AS (precio_unitario * cantidad) STORED,
  CONSTRAINT uq_detalle_pedido_producto UNIQUE (pedido_id, producto_id)
);
CREATE INDEX ix_detalle_artesano ON detalle_pedido (artesano_id);
CREATE INDEX ix_detalle_producto ON detalle_pedido (producto_id);

-- Un paquete por artesano: cada uno prepara y despacha lo suyo (CU-09)
CREATE TABLE envio (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id            UUID NOT NULL REFERENCES pedido(id)   ON DELETE RESTRICT,
  artesano_id          UUID NOT NULL REFERENCES artesano(id) ON DELETE RESTRICT,
  modalidad            modalidad_entrega NOT NULL CHECK (modalidad IN ('ENVIO','RECOJO')),
  estado               estado_envio NOT NULL DEFAULT 'PENDIENTE_PREPARACION',
  fecha_limite         DATE NOT NULL,                 -- RN-09: 5 días hábiles
  en_riesgo            BOOLEAN NOT NULL DEFAULT FALSE,-- RN-09: vencido sin despacho
  operador             VARCHAR(80),
  codigo_seguimiento   VARCHAR(80) UNIQUE,
  evidencia_tipo       tipo_evidencia,
  evidencia_url        TEXT,
  recibido_por         VARCHAR(150),
  detalle_incidencia   TEXT,
  listo_en             TIMESTAMPTZ,
  enviado_en           TIMESTAMPTZ,
  entregado_en         TIMESTAMPTZ,
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_envio_pedido_artesano UNIQUE (pedido_id, artesano_id),
  CONSTRAINT ck_envio_seguimiento CHECK (estado <> 'ENVIADO' OR (codigo_seguimiento IS NOT NULL AND enviado_en IS NOT NULL)),
  CONSTRAINT ck_envio_evidencia   CHECK (estado <> 'ENTREGADO' OR
    (evidencia_tipo IS NOT NULL AND evidencia_url IS NOT NULL AND entregado_en IS NOT NULL))
);
CREATE INDEX ix_envio_artesano ON envio (artesano_id, estado);
CREATE INDEX ix_envio_vencidos ON envio (fecha_limite) WHERE estado = 'PENDIENTE_PREPARACION' AND NOT en_riesgo;

CREATE TABLE evento_envio (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  envio_id    UUID NOT NULL REFERENCES envio(id) ON DELETE CASCADE,
  estado      estado_envio NOT NULL,
  descripcion TEXT NOT NULL,
  ocurrido_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_evento_envio ON evento_envio (envio_id, ocurrido_en);

-- ---------- Reservas ----------
CREATE TABLE reserva (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo             VARCHAR(20) NOT NULL UNIQUE,
  comprador_id       UUID NOT NULL REFERENCES usuario(id)     ON DELETE RESTRICT,
  experiencia_id     UUID NOT NULL REFERENCES experiencia(id) ON DELETE RESTRICT,
  cupo_fecha_id      UUID NOT NULL,
  participantes      INTEGER NOT NULL CHECK (participantes > 0),
  precio_unitario    NUMERIC(12,2) NOT NULL CHECK (precio_unitario > 0),
  total              NUMERIC(12,2) NOT NULL,
  politica_cancelacion JSONB NOT NULL,                -- condiciones de RN-07 aceptadas al reservar
  estado             estado_reserva NOT NULL DEFAULT 'PENDIENTE_PAGO',
  confirmada_en      TIMESTAMPTZ,
  realizada_en       TIMESTAMPTZ,
  cancelada_en       TIMESTAMPTZ,
  cancelada_por      origen_cancelacion,
  monto_reembolso    NUMERIC(12,2) CHECK (monto_reembolso >= 0),
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- la fecha elegida pertenece a la misma experiencia
  CONSTRAINT fk_reserva_cupo FOREIGN KEY (cupo_fecha_id, experiencia_id)
    REFERENCES cupo_fecha (id, experiencia_id) ON DELETE RESTRICT,
  CONSTRAINT ck_reserva_total     CHECK (total = precio_unitario * participantes),
  CONSTRAINT ck_reserva_rn08      CHECK (estado NOT IN ('CONFIRMADA','REALIZADA') OR confirmada_en IS NOT NULL),
  CONSTRAINT ck_reserva_realizada CHECK (estado <> 'REALIZADA' OR realizada_en IS NOT NULL),
  CONSTRAINT ck_reserva_cancelada CHECK ((estado = 'CANCELADA') = (cancelada_en IS NOT NULL AND cancelada_por IS NOT NULL)),
  CONSTRAINT ck_reserva_reembolso CHECK (monto_reembolso IS NULL OR monto_reembolso <= total)
);
CREATE INDEX ix_reserva_comprador ON reserva (comprador_id, creado_en DESC);
CREATE INDEX ix_reserva_cupo      ON reserva (cupo_fecha_id);

-- ---------- Pagos (CU-08) ----------
CREATE TABLE pago (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id       UUID REFERENCES pedido(id)  ON DELETE RESTRICT,
  reserva_id      UUID REFERENCES reserva(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(100) NOT NULL UNIQUE,       -- cabecera Idempotency-Key
  transaccion_id  VARCHAR(100) UNIQUE,                -- identificador de la pasarela
  monto           NUMERIC(12,2) NOT NULL CHECK (monto > 0),
  moneda          CHAR(3) NOT NULL DEFAULT 'PEN' CHECK (moneda = 'PEN'),
  estado          estado_pago NOT NULL DEFAULT 'INICIADO',
  motivo_rechazo  TEXT,
  evidencia       JSONB,                              -- respuesta de la pasarela, sin datos de tarjeta
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_pago_un_origen  CHECK (num_nonnulls(pedido_id, reserva_id) = 1),
  CONSTRAINT ck_pago_autorizado CHECK (estado <> 'AUTORIZADO' OR transaccion_id IS NOT NULL)
);
-- Un solo pago vivo o autorizado por operación: impide el cobro duplicado.
-- Un pago RECHAZADO libera la operación para reintentar.
CREATE UNIQUE INDEX uq_pago_activo_pedido  ON pago (pedido_id)  WHERE estado <> 'RECHAZADO';
CREATE UNIQUE INDEX uq_pago_activo_reserva ON pago (reserva_id) WHERE estado <> 'RECHAZADO';
CREATE INDEX ix_pago_conciliar ON pago (creado_en) WHERE estado IN ('INICIADO','PENDIENTE_CONCILIACION');

-- Cada notificación de la pasarela se procesa una vez (CU-08 A6)
CREATE TABLE evento_pasarela (
  evento_id    VARCHAR(100) PRIMARY KEY,
  pago_id      UUID REFERENCES pago(id) ON DELETE RESTRICT,
  firma_valida BOOLEAN NOT NULL,
  contenido    JSONB NOT NULL,
  recibido_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reembolso (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pago_id         UUID NOT NULL UNIQUE REFERENCES pago(id) ON DELETE RESTRICT,
  idempotency_key VARCHAR(100) NOT NULL UNIQUE,
  transaccion_id  VARCHAR(100) UNIQUE,
  monto           NUMERIC(12,2) NOT NULL CHECK (monto > 0),
  estado          estado_reembolso NOT NULL DEFAULT 'PENDIENTE',
  motivo          TEXT NOT NULL,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE seq_comprobante;
CREATE TABLE comprobante (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero     VARCHAR(20) NOT NULL UNIQUE DEFAULT 'AMR-' || lpad(nextval('seq_comprobante')::text, 8, '0'),
  pago_id    UUID NOT NULL UNIQUE REFERENCES pago(id) ON DELETE RESTRICT,
  datos      JSONB NOT NULL,
  emitido_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Comisiones y liquidaciones (CU-11) ----------
CREATE TABLE liquidacion (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artesano_id     UUID NOT NULL REFERENCES artesano(id) ON DELETE RESTRICT,
  periodo_desde   DATE NOT NULL,
  periodo_hasta   DATE NOT NULL,
  monto_bruto     NUMERIC(12,2) NOT NULL CHECK (monto_bruto > 0),
  monto_comision  NUMERIC(12,2) NOT NULL CHECK (monto_comision >= 0),
  monto_artesano  NUMERIC(12,2) NOT NULL CHECK (monto_artesano >= 0),    -- lo que recibe el artesano
  estado          estado_liquidacion NOT NULL DEFAULT 'PENDIENTE_PAGO',
  referencia_pago VARCHAR(100),
  fecha_pago      TIMESTAMPTZ,
  ejecutada_por   UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_liquidacion_periodo CHECK (periodo_hasta >= periodo_desde),
  CONSTRAINT ck_liquidacion_neto    CHECK (monto_artesano = monto_bruto - monto_comision),
  CONSTRAINT ck_liquidacion_pagada  CHECK (estado <> 'PAGADA' OR (fecha_pago IS NOT NULL AND referencia_pago IS NOT NULL)),
  CONSTRAINT uq_liquidacion_id_artesano UNIQUE (id, artesano_id)
);
CREATE INDEX ix_liquidacion_artesano ON liquidacion (artesano_id, creado_en DESC);

CREATE TABLE comision (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id      UUID REFERENCES pedido(id)  ON DELETE RESTRICT,
  reserva_id     UUID REFERENCES reserva(id) ON DELETE RESTRICT,
  artesano_id    UUID NOT NULL REFERENCES artesano(id) ON DELETE RESTRICT,
  base           NUMERIC(12,2) NOT NULL CHECK (base > 0),                -- RN-04: subtotal sin envío
  tasa           NUMERIC(5,4)  NOT NULL CHECK (tasa BETWEEN 0 AND 1),
  monto          NUMERIC(12,2) GENERATED ALWAYS AS (round(base * tasa, 2)) STORED,
  neto_artesano  NUMERIC(12,2) GENERATED ALWAYS AS (base - round(base * tasa, 2)) STORED,
  estado         estado_comision NOT NULL DEFAULT 'PENDIENTE',
  elegible_desde TIMESTAMPTZ,                         -- RN-11: entrega confirmada o experiencia realizada
  liquidacion_id UUID,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_comision_un_origen CHECK (num_nonnulls(pedido_id, reserva_id) = 1),
  CONSTRAINT uq_comision_pedido    UNIQUE (pedido_id, artesano_id),
  CONSTRAINT uq_comision_reserva   UNIQUE (reserva_id),
  CONSTRAINT ck_comision_liquidada CHECK ((estado = 'LIQUIDADA') = (liquidacion_id IS NOT NULL)),
  CONSTRAINT ck_comision_rn11      CHECK (estado <> 'LIQUIDADA' OR elegible_desde IS NOT NULL),
  -- solo puede entrar en una liquidación del mismo artesano
  CONSTRAINT fk_comision_liquidacion FOREIGN KEY (liquidacion_id, artesano_id)
    REFERENCES liquidacion (id, artesano_id) ON DELETE RESTRICT
);
CREATE INDEX ix_comision_liquidable  ON comision (artesano_id, elegible_desde)
  WHERE estado = 'PENDIENTE' AND elegible_desde IS NOT NULL;
CREATE INDEX ix_comision_liquidacion ON comision (liquidacion_id);

-- ---------- Reseñas (CU-06) ----------
CREATE TABLE resena (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  autor_id       UUID NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  pedido_id      UUID UNIQUE,                         -- RN-10: una por operación
  producto_id    UUID,
  reserva_id     UUID UNIQUE REFERENCES reserva(id) ON DELETE RESTRICT,
  valoracion     SMALLINT NOT NULL CHECK (valoracion BETWEEN 1 AND 5),
  comentario     VARCHAR(1000) NOT NULL CHECK (char_length(btrim(comentario)) >= 10),
  estado         estado_resena NOT NULL DEFAULT 'PUBLICADA',
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),  -- editable durante 30 días
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_resena_un_origen CHECK (num_nonnulls(pedido_id, reserva_id) = 1),
  CONSTRAINT ck_resena_producto  CHECK ((pedido_id IS NULL) = (producto_id IS NULL)),
  -- el producto reseñado estaba en ese pedido
  CONSTRAINT fk_resena_detalle FOREIGN KEY (pedido_id, producto_id)
    REFERENCES detalle_pedido (pedido_id, producto_id) ON DELETE RESTRICT
);
CREATE INDEX ix_resena_producto ON resena (producto_id) WHERE estado = 'PUBLICADA';

-- ---------- Bitácora, notificaciones y configuración ----------
CREATE TABLE bitacora_auditoria (                     -- RN-12
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id    UUID REFERENCES usuario(id) ON DELETE RESTRICT,  -- NULL = proceso del sistema
  accion        VARCHAR(80) NOT NULL,
  entidad       VARCHAR(60) NOT NULL,
  entidad_id    UUID,
  datos_antes   JSONB,
  datos_despues JSONB,
  ip            INET,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_bitacora_entidad ON bitacora_auditoria (entidad, entidad_id);
CREATE INDEX ix_bitacora_fecha   ON bitacora_auditoria (created_at DESC);
CREATE TRIGGER tr_bitacora_inmutable BEFORE UPDATE OR DELETE ON bitacora_auditoria
  FOR EACH ROW EXECUTE FUNCTION fn_bitacora_inmutable();
CREATE TRIGGER tr_bitacora_sin_truncate BEFORE TRUNCATE ON bitacora_auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION fn_bitacora_inmutable();

-- Cola de correo: si el SMTP falla, la operación se conserva y se reintenta (CU-04 A6)
CREATE TABLE notificacion (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id      UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  tipo            VARCHAR(60) NOT NULL,
  asunto          VARCHAR(200) NOT NULL,
  cuerpo          TEXT NOT NULL,
  estado          estado_notificacion NOT NULL DEFAULT 'PENDIENTE',
  intentos        SMALLINT NOT NULL DEFAULT 0,
  proximo_intento TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_error    TEXT,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  enviado_en      TIMESTAMPTZ
);
CREATE INDEX ix_notificacion_pendiente ON notificacion (proximo_intento) WHERE estado = 'PENDIENTE';

CREATE TABLE feriado (fecha DATE PRIMARY KEY, nombre VARCHAR(100) NOT NULL);  -- RN-09

CREATE TABLE configuracion (
  clave       VARCHAR(60) PRIMARY KEY,
  valor       JSONB NOT NULL,
  descripcion TEXT NOT NULL
);
INSERT INTO configuracion (clave, valor, descripcion) VALUES
 ('tasa_comision', '0.10', 'RN-04: tasa general sobre el subtotal, sin envío'),
 ('politica_cancelacion', '{"horasTotal":48,"horasParcial":24,"porcentajeParcial":50}',
  'RN-07: más de horasTotal, 100 %; entre horasParcial y horasTotal, porcentajeParcial; menos, sin reembolso'),
 ('dias_habiles_preparacion', '5', 'RN-09'),
 ('dias_edicion_resena', '30', 'RN-10'),
 ('tipo_cambio_usd', '3.75', 'Soles por dólar, valor de ejemplo; solo para mostrar precios, el cobro es en PEN');

-- Tarifas de envío de ejemplo: ajustarlas con el operador logístico real
INSERT INTO zona_envio (departamento, con_cobertura, costo, dias_transito) VALUES
 ('Madre de Dios',true,8,2),('Cusco',true,15,3),('Puno',true,18,4),('Arequipa',true,20,4),('Lima',true,22,5),
 ('Callao',true,22,5),('Apurímac',true,20,5),('Ayacucho',true,22,6),('Junín',true,24,6),('Ica',true,24,6),
 ('La Libertad',true,26,7),('Lambayeque',true,26,7),('Piura',true,28,7),('Tacna',true,24,6),('Moquegua',true,24,6),
 ('Áncash',true,26,7),('Cajamarca',true,28,8),('Huánuco',true,28,8),('San Martín',true,30,8),('Ucayali',true,30,8),
 ('Amazonas',true,32,9),('Huancavelica',true,26,7),('Pasco',true,26,7),('Tumbes',true,30,8),
 ('Loreto',false,0,15);
INSERT INTO feriado (fecha, nombre) SELECT make_date(a, m, d), n FROM generate_series(2026, 2028) a,
 (VALUES (1,1,'Año Nuevo'),(5,1,'Día del Trabajo'),(6,7,'Batalla de Arica'),(6,29,'San Pedro y San Pablo'),
  (7,23,'Fuerza Aérea'),(7,28,'Fiestas Patrias'),(7,29,'Fiestas Patrias'),(8,6,'Batalla de Junín'),
  (8,30,'Santa Rosa de Lima'),(10,8,'Combate de Angamos'),(11,1,'Todos los Santos'),
  (12,8,'Inmaculada Concepción'),(12,9,'Batalla de Ayacucho'),(12,25,'Navidad')) f(m,d,n);
INSERT INTO feriado VALUES ('2026-04-02','Jueves Santo'),('2026-04-03','Viernes Santo'),('2027-03-25','Jueves Santo'),
 ('2027-03-26','Viernes Santo'),('2028-04-13','Jueves Santo'),('2028-04-14','Viernes Santo');

-- ---------- actualizado_en automático ----------
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema = 'public' AND column_name = 'actualizado_en' LOOP
    EXECUTE format('CREATE TRIGGER tr_%1$s_actualizado BEFORE UPDATE ON %1$I FOR EACH ROW EXECUTE FUNCTION fn_actualizar_fecha()', t);
  END LOOP;
END $$;

COMMIT;
