-- =====================================================================
-- Datos de demostración. Personas y operaciones ficticias; no usar en producción.
-- Clave de todas las cuentas: Amaru2026!  (guardada como hash Argon2)
-- Las fechas son relativas al día en que se ejecuta.
-- =====================================================================
BEGIN;
CREATE FUNCTION pg_temp.u(grupo int, n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS
$$ SELECT (lpad(grupo::text, 8, '0') || '-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
CREATE FUNCTION pg_temp.lima() RETURNS timestamp LANGUAGE sql STABLE AS $$ SELECT now() AT TIME ZONE 'America/Lima' $$;

INSERT INTO comunidad (id, nombre, pueblo, historia) VALUES
 (pg_temp.u(1,1),'Infierno','Ese Eja','Comunidad a orillas del río Tambopata, donde la pesca, las semillas y el monte organizan la vida diaria. Texto de demostración: la historia definitiva debe escribirla la propia comunidad.'),
 (pg_temp.u(1,2),'Puerto Luz','Harakbut','Comunidad de la cuenca del río Colorado, vinculada al trabajo de la madera y el barro. Texto de demostración: la historia definitiva debe escribirla la propia comunidad.'),
 (pg_temp.u(1,3),'Shipetiari','Matsigenka','Comunidad del Alto Madre de Dios, conocida por sus tejidos. Texto de demostración: la historia definitiva debe escribirla la propia comunidad.');

INSERT INTO usuario (id, nombre, email, password_hash, telefono, rol, comunidad_id)
SELECT pg_temp.u(2,n), nombre, correo || '@amaru.test', '$argon2id$v=19$m=65536,t=3,p=4$bYX55I8+CXIIE4vYMaD5Fg$BuXApUAZTV+q0TJpjiJ0hXkS3dahRO9suI56oKP9aHo', '+51 900 000 0' || lpad(n::text,2,'0'), rol::rol_usuario, comunidad FROM (VALUES
 (1,'Administración AMARU','admin','ADMINISTRADOR',NULL::uuid),
 (2,'Coordinación Infierno','coordinador','COORDINADOR',pg_temp.u(1,1)),
 (3,'Rosa Meshi (demo)','rosa','ARTESANO',NULL),(4,'Darío Tayori (demo)','dario','ARTESANO',NULL),
 (5,'Elena Shajao (demo)','elena','ARTESANO',NULL),(6,'Marcos Irey (demo)','marcos','ARTESANO',NULL),
 (7,'Nelly Vargas (demo)','nelly','ARTESANO',NULL),
 (8,'Lucía Paredes (demo)','lucia','COMPRADOR',NULL),(9,'Tomás Rivera (demo)','tomas','COMPRADOR',NULL)
) v(n,nombre,correo,rol,comunidad);

INSERT INTO consentimiento (comunidad_id, documento_url, estado, vigente_desde, vigente_hasta, validado_por, validado_en) VALUES
 (pg_temp.u(1,1),'privado/semilla-acuerdo.pdf','VIGENTE',current_date-90,current_date+275,pg_temp.u(2,2),now()-interval '90 days'),
 (pg_temp.u(1,2),'privado/semilla-acuerdo.pdf','VIGENTE',current_date-60,current_date+305,pg_temp.u(2,1),now()-interval '60 days'),
 (pg_temp.u(1,3),'privado/semilla-acuerdo.pdf','VIGENTE',current_date-400,current_date-35,pg_temp.u(2,1),now()-interval '400 days'); -- vencido

-- 3 verificados; Marcos pendiente; Nelly verificada, pero su comunidad tiene el acuerdo vencido
INSERT INTO artesano (id, usuario_id, comunidad_id, biografia, especialidad, cuenta_liquidacion, estado, verificado_por, verificado_en) VALUES
 (pg_temp.u(3,1),pg_temp.u(2,3),pg_temp.u(1,1),'Aprendió a ensartar semillas con su madre y hoy acompaña a visitantes en la pesca tradicional.','Semillería','CTA-DEMO-001','VERIFICADO',pg_temp.u(2,1),now()-interval '80 days'),
 (pg_temp.u(3,2),pg_temp.u(2,4),pg_temp.u(1,2),'Trabaja el barro y la madera de pona siguiendo las formas que usaba su abuelo.','Cerámica y tallado','CTA-DEMO-002','VERIFICADO',pg_temp.u(2,1),now()-interval '55 days'),
 (pg_temp.u(3,3),pg_temp.u(2,5),pg_temp.u(1,1),'Teje cestas de tamshi y experimenta con tintes de plantas del monte.','Cestería y tintes','CTA-DEMO-003','VERIFICADO',pg_temp.u(2,1),now()-interval '70 days'),
 (pg_temp.u(3,4),pg_temp.u(2,6),pg_temp.u(1,2),NULL,'Tallado',NULL,'PENDIENTE',NULL,NULL),
 (pg_temp.u(3,5),pg_temp.u(2,7),pg_temp.u(1,3),NULL,'Tejido en algodón',NULL,'VERIFICADO',pg_temp.u(2,1),now()-interval '390 days');
INSERT INTO documento_artesano (artesano_id, tipo, archivo_url) SELECT pg_temp.u(3,n),'CONSTANCIA_COMUNAL','privado/semilla-constancia.pdf' FROM generate_series(1,5) n;

INSERT INTO producto (id, artesano_id, comunidad_id, tipo, nombre, descripcion, historia, categoria, material, tecnica, dimensiones, peso_gramos, precio, stock, archivo_digital_url, estado, publicado_en) VALUES
 (pg_temp.u(4,1),pg_temp.u(3,1),pg_temp.u(1,1),'FISICO','Collar de semillas de huayruro','Collar de tres vueltas con semillas rojas y negras de huayruro, ensartadas una a una. Cierre de nudo corredizo.','Las semillas se recogen del suelo después de la lluvia y se perforan a mano.','Semillería','Semillas de huayruro','Ensartado a mano','Largo: 48 cm',60,45.50,12,NULL,'PUBLICADO',now()-interval '40 days'),
 (pg_temp.u(4,2),pg_temp.u(3,2),pg_temp.u(1,2),'FISICO','Cuenco de barro con engobe','Cuenco modelado sin torno, pintado con tierras de color y cocido a leña. Cada pieza es distinta.','El barro se recoge en la ribera cuando baja el río.','Cerámica','Arcilla de río','Modelado y cocción a leña','18 × 11 cm',850,80.00,5,NULL,'PUBLICADO',now()-interval '30 days'),
 (pg_temp.u(4,3),pg_temp.u(3,3),pg_temp.u(1,1),'FISICO','Cesta de tamshi con tapa','Cesta tejida con raíz aérea de tamshi, con bandas teñidas con achiote. Resistente para uso diario.','El tamshi se corta sin matar la planta, para que vuelva a crecer.','Cestería','Fibra de tamshi','Tejido en espiral','28 × 24 cm',600,65.00,3,NULL,'PUBLICADO',now()-interval '20 days'),
 (pg_temp.u(4,4),pg_temp.u(3,2),pg_temp.u(1,2),'FISICO','Arco y flechas decorativos de pona','Juego decorativo de un arco y dos flechas, tallado en madera de pona, con puntas romas.','La forma recuerda a los arcos de pesca, en tamaño reducido para la pared.','Tallado','Madera de pona','Tallado y pulido a mano','Largo: 90 cm',700,120.00,1,NULL,'PUBLICADO',now()-interval '10 days'),
 (pg_temp.u(4,5),pg_temp.u(3,1),pg_temp.u(1,1),'DIGITAL','Láminas digitales: aves del Tambopata','Archivo PDF para imprimir en A4, con ilustraciones de aves de la zona.',NULL,'Láminas y guías','Archivo digital (PDF)','Ilustración',NULL,NULL,15.00,0,'privado/semilla-laminas.pdf','PUBLICADO',now()-interval '15 days'),
 (pg_temp.u(4,6),pg_temp.u(3,3),pg_temp.u(1,1),'DIGITAL','Guía digital de tintes naturales','Guía PDF con las plantas, los tiempos y los pasos para teñir fibras en casa.',NULL,'Láminas y guías','Archivo digital (PDF)','Teñido natural',NULL,NULL,20.00,0,'privado/semilla-guia.pdf','PUBLICADO',now()-interval '12 days');
-- Séptima ficha, en revisión, para probar CU-07
INSERT INTO producto (id, artesano_id, comunidad_id, tipo, nombre, descripcion, categoria, material, tecnica, dimensiones, precio, stock, estado) VALUES
 (pg_temp.u(4,7),pg_temp.u(3,3),pg_temp.u(1,1),'FISICO','Panera de tamshi','Panera baja tejida con la misma técnica de las cestas.','Cestería','Fibra de tamshi','Tejido en espiral','30 × 20 cm',38.00,6,'PENDIENTE_APROBACION');

INSERT INTO experiencia (id, artesano_id, comunidad_id, nombre, descripcion, historia, categoria, material, tecnica, itinerario, requisitos, incluye, no_incluye, punto_encuentro, duracion_minutos, aforo, precio, estado, publicado_en) VALUES
 (pg_temp.u(5,1),pg_temp.u(3,1),pg_temp.u(1,1),'Pesca tradicional Ese Eja','Una mañana en el río para conocer las artes de pesca de la comunidad y cocinar lo compartido.','La pesca se enseña mirando: quien visita acompaña, pregunta y ayuda.','En el río','Anzuelo, cordel y canoa','Pesca artesanal',
  '[{"hora":"08:00","actividad":"Bienvenida en la comunidad"},{"hora":"08:30","actividad":"Salida en canoa"},{"hora":"11:00","actividad":"Preparación del pescado en hoja"},{"hora":"12:30","actividad":"Almuerzo compartido"}]',
  'Saber nadar. Mayores de 8 años. Pide permiso antes de tomar fotos a las personas.','Canoa, chaleco, guía local y almuerzo','Transporte desde Puerto Maldonado','Embarcadero de la comunidad',300,6,120.00,'PUBLICADO',now()-interval '35 days'),
 (pg_temp.u(5,2),pg_temp.u(3,3),pg_temp.u(1,1),'Taller de tintes naturales','Reconoce plantas tintóreas, prepara los baños de color y tiñe tu propia fibra.',NULL,'Talleres','Achiote, huito y fibras vegetales','Teñido natural',
  '[{"hora":"14:00","actividad":"Recorrido por la huerta"},{"hora":"15:00","actividad":"Preparación de tintes"},{"hora":"16:00","actividad":"Teñido y secado"}]',
  'Ropa que se pueda manchar. El huito tiñe la piel varios días.','Materiales y refresco','Transporte','Casa comunal',180,10,70.00,'PUBLICADO',now()-interval '25 days');

INSERT INTO foto (producto_id, url, texto_alt, mime, tamano_bytes, orden)
 SELECT pg_temp.u(4,p), '/semilla/' || archivo || '-' || n || '.jpg', texto || ', ilustración ' || n, 'image/jpeg', 90000, n-1 FROM (VALUES
 (1,'collar','Collar de semillas rojas y negras'),(2,'cuenco','Cuenco de barro'),(3,'cesta','Cesta tejida con tapa'),(4,'arco','Arco y dos flechas de madera'),
 (5,'laminas','Láminas de aves'),(6,'guia','Guía de tintes'),(7,'cesta','Cesta tejida')) v(p,archivo,texto), generate_series(1,3) n;
INSERT INTO foto (experiencia_id, url, texto_alt, mime, tamano_bytes, orden)
 SELECT pg_temp.u(5,p), '/semilla/' || archivo || '-' || n || '.jpg', texto || ', ilustración ' || n, 'image/jpeg', 90000, n-1 FROM (VALUES (1,'pesca','Canoa en el río'),(2,'tintes','Ollas con tintes de colores')) v(p,archivo,texto), generate_series(1,3) n;

-- Cupos de los próximos 30 días y dos fechas pasadas para el historial
INSERT INTO cupo_fecha (experiencia_id, fecha, hora_inicio, cupos_totales, cupos_libres, declarado_por)
 SELECT pg_temp.u(5,e), lima::date + d, CASE e WHEN 1 THEN time '08:00' ELSE time '14:00' END, CASE e WHEN 1 THEN 6 ELSE 10 END, CASE WHEN d = 5 THEN 0 WHEN e = 1 THEN 6 ELSE 10 END, pg_temp.u(2,2)
 FROM (SELECT pg_temp.lima() lima) x, generate_series(1,2) e, generate_series(-12,30) d WHERE d > 0 OR d IN (-12,-3);
-- La fecha a 36 horas queda en el tramo de reembolso parcial de RN-07
UPDATE cupo_fecha SET hora_inicio = date_trunc('hour', pg_temp.lima() + interval '36 hours')::time WHERE experiencia_id = pg_temp.u(5,1) AND fecha = (pg_temp.lima() + interval '36 hours')::date;
UPDATE cupo_fecha SET cupos_libres = 6, cupos_totales = 6 WHERE cupos_libres = 0 AND experiencia_id = pg_temp.u(5,1) AND fecha = (pg_temp.lima() + interval '36 hours')::date;

-- ---------- Pedidos en distintos estados ----------
CREATE TEMP TABLE sp (n int, codigo text, comprador int, producto int, cantidad int, est text, dias int) ON COMMIT DROP;
INSERT INTO sp VALUES
 (1,'AM-DEMO0001',8,1,1,'ENTREGADO',15),   -- con reseña y comisión ya liquidada
 (2,'AM-DEMO0002',8,3,1,'ENTREGADO',10),   -- por reseñar (CU-06) y por liquidar (CU-11)
 (3,'AM-DEMO0003',9,2,1,'ENTREGADO',9),    -- por reseñar y por liquidar
 (4,'AM-DEMO0004',8,2,1,'ENVIADO',4),      -- seguimiento (CU-09)
 (5,'AM-DEMO0005',9,1,2,'PAGADO',1),       -- por preparar (CU-09)
 (6,'AM-DEMO0006',9,4,1,'PAGADO',14),      -- plazo vencido (RN-09)
 (7,'AM-DEMO0007',8,1,1,'PENDIENTE_PAGO',0);
INSERT INTO pedido (id, codigo, comprador_id, estado, modalidad, direccion_entrega, subtotal, costo_envio, total, pagado_en, entregado_en, creado_en)
 SELECT pg_temp.u(6,n), codigo, pg_temp.u(2,comprador), est::estado_pedido, 'ENVIO',
  '{"destinatario":"Persona de prueba","telefono":"+51 900 000 000","departamento":"Lima","provincia":"Lima","distrito":"Miraflores","linea":"Calle de Prueba 123"}',
  precio*cantidad, 22, precio*cantidad+22, CASE WHEN est <> 'PENDIENTE_PAGO' THEN now()-make_interval(days=>dias) END,
  CASE WHEN est = 'ENTREGADO' THEN now()-make_interval(days=>dias-7) END, now()-make_interval(days=>dias)
 FROM sp JOIN producto p ON p.id = pg_temp.u(4,producto);
INSERT INTO detalle_pedido (pedido_id, producto_id, artesano_id, nombre_producto, precio_unitario, cantidad, requiere_envio)
 SELECT pg_temp.u(6,n), p.id, p.artesano_id, p.nombre, p.precio, cantidad, true FROM sp JOIN producto p ON p.id = pg_temp.u(4,producto);
INSERT INTO envio (id, pedido_id, artesano_id, modalidad, estado, fecha_limite, operador, codigo_seguimiento, evidencia_tipo, evidencia_url, recibido_por, listo_en, enviado_en, entregado_en, creado_en)
 SELECT pg_temp.u(7,n), pg_temp.u(6,n), p.artesano_id, 'ENVIO', (CASE est WHEN 'PAGADO' THEN 'PENDIENTE_PREPARACION' ELSE est END)::estado_envio, (now()-make_interval(days=>dias-7))::date,
  CASE WHEN est <> 'PAGADO' THEN 'Operador simulado' END, CASE WHEN n = 4 THEN 'SIM-SEMILLA-0001' WHEN est = 'ENTREGADO' THEN 'SIM-HISTORICO-' || n END,
  CASE WHEN est = 'ENTREGADO' THEN 'FIRMA'::tipo_evidencia END, CASE WHEN est = 'ENTREGADO' THEN 'privado/semilla-firma.png' END, CASE WHEN est = 'ENTREGADO' THEN 'Persona de prueba' END,
  CASE WHEN est <> 'PAGADO' THEN now()-make_interval(days=>dias-1) END, CASE WHEN est <> 'PAGADO' THEN now()-make_interval(days=>dias-2) END,
  CASE WHEN est = 'ENTREGADO' THEN now()-make_interval(days=>dias-7) END, now()-make_interval(days=>dias)
 FROM sp JOIN producto p ON p.id = pg_temp.u(4,producto) WHERE est <> 'PENDIENTE_PAGO';
INSERT INTO evento_envio (envio_id, estado, descripcion, ocurrido_en)
 SELECT id, 'PENDIENTE_PREPARACION'::estado_envio, 'Pago confirmado. El artesano prepara tu pieza.', creado_en FROM envio
 UNION ALL SELECT id, 'LISTO_DESPACHO', 'Tu pieza está lista para el despacho.', listo_en FROM envio WHERE listo_en IS NOT NULL
 UNION ALL SELECT id, 'ENVIADO', 'Enviado con ' || operador || '. Código de seguimiento: ' || codigo_seguimiento || '.', enviado_en FROM envio WHERE enviado_en IS NOT NULL
 UNION ALL SELECT id, 'ENTREGADO', 'Entregado a ' || recibido_por || '.', entregado_en FROM envio WHERE entregado_en IS NOT NULL;
INSERT INTO pago (id, pedido_id, idempotency_key, transaccion_id, monto, estado, creado_en)
 SELECT pg_temp.u(8,n), pg_temp.u(6,n), 'semilla-pedido-' || n, 'TX-SEMILLA-P' || n, p.total, 'AUTORIZADO', p.creado_en FROM sp JOIN pedido p ON p.id = pg_temp.u(6,n) WHERE est <> 'PENDIENTE_PAGO';
INSERT INTO comision (id, pedido_id, artesano_id, base, tasa, elegible_desde, creado_en)
 SELECT pg_temp.u(9,n), pg_temp.u(6,n), d.artesano_id, p.subtotal, 0.10, p.entregado_en, p.creado_en FROM sp JOIN pedido p ON p.id = pg_temp.u(6,n) JOIN detalle_pedido d ON d.pedido_id = p.id WHERE est <> 'PENDIENTE_PAGO';

INSERT INTO liquidacion (id, artesano_id, periodo_desde, periodo_hasta, monto_bruto, monto_comision, monto_artesano, estado, referencia_pago, fecha_pago, ejecutada_por, creado_en)
 VALUES (pg_temp.u(10,1),pg_temp.u(3,1),current_date-30,current_date-7,45.50,4.55,40.95,'PAGADA','TRANSF-DEMO-1',now()-interval '6 days',pg_temp.u(2,1),now()-interval '6 days');
UPDATE comision SET estado = 'LIQUIDADA', liquidacion_id = pg_temp.u(10,1) WHERE id = pg_temp.u(9,1);
INSERT INTO resena (autor_id, pedido_id, producto_id, valoracion, comentario, creado_en) VALUES
 (pg_temp.u(2,8),pg_temp.u(6,1),pg_temp.u(4,1),5,'Llegó bien protegido y las semillas tienen un brillo precioso.',now()-interval '6 days');

-- ---------- Reservas en distintos estados ----------
CREATE TEMP TABLE sr (n int, codigo text, comprador int, exp int, fecha date, participantes int, estado text) ON COMMIT DROP;
INSERT INTO sr SELECT v.n, v.codigo, v.comprador, v.exp, v.fecha, v.participantes, v.estado FROM (SELECT pg_temp.lima() l) x, LATERAL (VALUES
 (1,'RS-DEMO0001',8,1,l::date-12,2,'REALIZADA'),    -- por reseñar y por liquidar
 (2,'RS-DEMO0002',9,2,l::date-3,1,'CONFIRMADA'),    -- el coordinador puede marcarla como realizada
 (3,'RS-DEMO0003',8,2,l::date+10,2,'CONFIRMADA'),   -- cancelable con 100 %
 (4,'RS-DEMO0004',9,1,(l+interval '36 hours')::date,1,'CONFIRMADA'), -- cancelable con 50 %
 (5,'RS-DEMO0005',8,1,l::date+15,1,'PENDIENTE_PAGO')) v(n,codigo,comprador,exp,fecha,participantes,estado);
INSERT INTO reserva (id, codigo, comprador_id, experiencia_id, cupo_fecha_id, participantes, precio_unitario, total, politica_cancelacion, estado, confirmada_en, realizada_en, creado_en)
 SELECT pg_temp.u(11,n), codigo, pg_temp.u(2,comprador), e.id, c.id, participantes, e.precio, e.precio*participantes, (SELECT valor FROM configuracion WHERE clave='politica_cancelacion'), sr.estado::estado_reserva,
  CASE WHEN sr.estado <> 'PENDIENTE_PAGO' THEN now()-interval '20 days' END, CASE WHEN sr.estado = 'REALIZADA' THEN now()-interval '11 days' END, now()-interval '20 days'
 FROM sr JOIN experiencia e ON e.id = pg_temp.u(5,exp) JOIN cupo_fecha c ON c.experiencia_id = e.id AND c.fecha = sr.fecha;
UPDATE cupo_fecha c SET cupos_libres = cupos_libres - r.participantes FROM reserva r WHERE r.cupo_fecha_id = c.id AND r.estado <> 'PENDIENTE_PAGO';
INSERT INTO pago (id, reserva_id, idempotency_key, transaccion_id, monto, estado, creado_en)
 SELECT pg_temp.u(12,n), r.id, 'semilla-reserva-' || n, 'TX-SEMILLA-R' || n, r.total, 'AUTORIZADO', r.creado_en FROM sr JOIN reserva r ON r.id = pg_temp.u(11,n) WHERE r.estado <> 'PENDIENTE_PAGO';
INSERT INTO comision (reserva_id, artesano_id, base, tasa, elegible_desde, creado_en)
 SELECT r.id, e.artesano_id, r.total, 0.10, r.realizada_en, r.creado_en FROM reserva r JOIN experiencia e ON e.id = r.experiencia_id WHERE r.estado <> 'PENDIENTE_PAGO';

INSERT INTO comprobante (pago_id, datos, emitido_en) SELECT p.id, jsonb_build_object('codigo', coalesce(pe.codigo, r.codigo), 'total', p.monto), p.creado_en
 FROM pago p LEFT JOIN pedido pe ON pe.id = p.pedido_id LEFT JOIN reserva r ON r.id = p.reserva_id ORDER BY p.creado_en;
INSERT INTO bitacora_auditoria (usuario_id, accion, entidad, entidad_id, datos_antes, datos_despues, created_at)
 SELECT pg_temp.u(2,1),'VERIFICAR_ARTESANO','artesano',id,'{"estado":"PENDIENTE"}','{"estado":"VERIFICADO"}',verificado_en FROM artesano WHERE estado = 'VERIFICADO';
INSERT INTO bitacora_auditoria (usuario_id, accion, entidad, entidad_id, datos_despues, created_at) VALUES (pg_temp.u(2,1),'LIQUIDAR','liquidacion',pg_temp.u(10,1),'{"montoArtesano":40.95}',now()-interval '6 days');
COMMIT;
