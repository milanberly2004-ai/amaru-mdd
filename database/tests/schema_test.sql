-- Prueba las restricciones del esquema. Todo se revierte al final.
--   psql -d AMARU_DB -v ON_ERROR_STOP=1 -f database/tests/schema_test.sql
BEGIN;
CREATE FUNCTION pg_temp.falla(caso text, consulta text, codigo text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE consulta;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = codigo THEN RAISE NOTICE 'OK    %', caso; RETURN; END IF;
    RAISE EXCEPTION 'MAL   %: se esperaba % y llegó % (%)', caso, codigo, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'MAL   %: la base de datos lo aceptó', caso;
END $$;
-- u(n): UUID fijo para las pruebas
CREATE FUNCTION pg_temp.u(n int) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;

INSERT INTO comunidad(id,nombre,pueblo) VALUES (pg_temp.u(1),'Prueba','Ese Eja');
INSERT INTO usuario(id,nombre,email,password_hash,rol) VALUES
 (pg_temp.u(10),'Admin','admin@t.pe','x','ADMINISTRADOR'),(pg_temp.u(11),'Art1','a1@t.pe','x','ARTESANO'),
 (pg_temp.u(12),'Art2','a2@t.pe','x','ARTESANO'),(pg_temp.u(13),'Comp','c@t.pe','x','COMPRADOR');
INSERT INTO artesano(id,usuario_id,comunidad_id,estado,verificado_por,verificado_en) VALUES
 (pg_temp.u(21),pg_temp.u(11),pg_temp.u(1),'VERIFICADO',pg_temp.u(10),now()),
 (pg_temp.u(22),pg_temp.u(12),pg_temp.u(1),'VERIFICADO',pg_temp.u(10),now());
INSERT INTO producto(id,artesano_id,comunidad_id,nombre,categoria,material,tecnica,precio,stock,estado) VALUES
 (pg_temp.u(31),pg_temp.u(21),pg_temp.u(1),'Collar','Semillería','Huayruro','Ensartado',45.50,3,'PUBLICADO'),
 (pg_temp.u(32),pg_temp.u(22),pg_temp.u(1),'Arco','Tallado','Pona','Tallado',80,1,'PUBLICADO');
INSERT INTO experiencia(id,artesano_id,nombre,categoria,duracion_minutos,aforo,precio) VALUES
 (pg_temp.u(41),pg_temp.u(21),'Pesca','Río',240,4,120),(pg_temp.u(42),pg_temp.u(21),'Taller','Taller',120,4,60);
INSERT INTO cupo_fecha(id,experiencia_id,fecha,cupos_totales,cupos_libres,declarado_por) VALUES
 (pg_temp.u(51),pg_temp.u(41),current_date+10,4,4,pg_temp.u(10));
INSERT INTO pedido(id,codigo,comprador_id,modalidad,subtotal,costo_envio,total) VALUES
 (pg_temp.u(61),'P-1',pg_temp.u(13),'RECOJO',91,0,91);
INSERT INTO detalle_pedido(pedido_id,producto_id,artesano_id,nombre_producto,precio_unitario,cantidad,requiere_envio)
 VALUES (pg_temp.u(61),pg_temp.u(31),pg_temp.u(21),'Collar',45.50,2,true);
INSERT INTO comision(id,pedido_id,artesano_id,base,tasa) VALUES (pg_temp.u(71),pg_temp.u(61),pg_temp.u(21),91,0.10);
INSERT INTO liquidacion(id,artesano_id,periodo_desde,periodo_hasta,monto_bruto,monto_comision,monto_artesano,ejecutada_por)
 VALUES (pg_temp.u(82),pg_temp.u(22),current_date,current_date,91,9.10,81.90,pg_temp.u(10)),
        (pg_temp.u(81),pg_temp.u(21),current_date,current_date,91,9.10,81.90,pg_temp.u(10));
INSERT INTO pago(pedido_id,idempotency_key,monto,estado) VALUES (pg_temp.u(61),'k1',91,'RECHAZADO'),(pg_temp.u(61),'k2',91,'INICIADO');
INSERT INTO bitacora_auditoria(usuario_id,accion,entidad) VALUES (pg_temp.u(10),'PRUEBA','x');

DO $$ BEGIN
  ASSERT (SELECT monto=9.10 AND neto_artesano=81.90 FROM comision), 'RN-04 comisión calculada';
  RAISE NOTICE 'OK    RN-04 comisión 10%% de 91.00 = 9.10, neto 81.90';
END $$;
SELECT pg_temp.falla('email repetido (mayúsculas)', $$INSERT INTO usuario(nombre,email,password_hash,rol) VALUES('x','ADMIN@T.pe','x','COMPRADOR')$$,'23505');
SELECT pg_temp.falla('coordinador sin comunidad', $$INSERT INTO usuario(nombre,email,password_hash,rol) VALUES('x','z@t.pe','x','COORDINADOR')$$,'23514');
SELECT pg_temp.falla('RN-01 verificado sin responsable', $$UPDATE artesano SET verificado_por=NULL WHERE id=pg_temp.u(21)$$,'23514');
SELECT pg_temp.falla('RN-03 publicar sin técnica', $$UPDATE producto SET tecnica=' ' WHERE id=pg_temp.u(31)$$,'23514');
SELECT pg_temp.falla('RN-03 experiencia sin comunidad', $$UPDATE experiencia SET estado='PENDIENTE_APROBACION' WHERE id=pg_temp.u(41)$$,'23514');
SELECT pg_temp.falla('stock negativo', $$UPDATE producto SET stock=stock-9 WHERE id=pg_temp.u(31)$$,'23514');
SELECT pg_temp.falla('RN-06 cupos por debajo de cero', $$UPDATE cupo_fecha SET cupos_libres=cupos_libres-5$$,'23514');
SELECT pg_temp.falla('cupo de otra experiencia', $$INSERT INTO reserva(codigo,comprador_id,experiencia_id,cupo_fecha_id,participantes,precio_unitario,total,politica_cancelacion) VALUES('R',pg_temp.u(13),pg_temp.u(42),pg_temp.u(51),1,60,60,'[]')$$,'23503');
SELECT pg_temp.falla('RN-08 pedido PAGADO sin pago', $$UPDATE pedido SET estado='PAGADO'$$,'23514');
SELECT pg_temp.falla('RN-08 enviar sin pago', $$UPDATE pedido SET estado='ENVIADO'$$,'23514');
SELECT pg_temp.falla('Idempotency-Key repetida', $$INSERT INTO pago(pedido_id,idempotency_key,monto,estado) VALUES(pg_temp.u(61),'k1',91,'RECHAZADO')$$,'23505');
SELECT pg_temp.falla('segundo pago activo del pedido', $$INSERT INTO pago(pedido_id,idempotency_key,monto) VALUES(pg_temp.u(61),'k3',91)$$,'23505');
SELECT pg_temp.falla('pago sin origen', $$INSERT INTO pago(idempotency_key,monto) VALUES('k4',91)$$,'23514');
SELECT pg_temp.falla('entrega sin evidencia', $$INSERT INTO envio(pedido_id,artesano_id,modalidad,estado,fecha_limite,entregado_en) VALUES(pg_temp.u(61),pg_temp.u(21),'RECOJO','ENTREGADO',current_date,now())$$,'23514');
SELECT pg_temp.falla('RN-11 liquidar sin entrega', $$UPDATE comision SET estado='LIQUIDADA',liquidacion_id=pg_temp.u(81)$$,'23514');
SELECT pg_temp.falla('liquidación de otro artesano', $$UPDATE comision SET estado='LIQUIDADA',liquidacion_id=pg_temp.u(82),elegible_desde=now()$$,'23503');
SELECT pg_temp.falla('comisión duplicada', $$INSERT INTO comision(pedido_id,artesano_id,base,tasa) VALUES(pg_temp.u(61),pg_temp.u(21),91,0.1)$$,'23505');
SELECT pg_temp.falla('valoración 6', $$INSERT INTO resena(autor_id,pedido_id,producto_id,valoracion,comentario) VALUES(pg_temp.u(13),pg_temp.u(61),pg_temp.u(31),6,'Muy buena pieza')$$,'23514');
SELECT pg_temp.falla('reseña de producto no comprado', $$INSERT INTO resena(autor_id,pedido_id,producto_id,valoracion,comentario) VALUES(pg_temp.u(13),pg_temp.u(61),pg_temp.u(32),5,'Muy buena pieza')$$,'23503');
INSERT INTO resena(autor_id,pedido_id,producto_id,valoracion,comentario) VALUES(pg_temp.u(13),pg_temp.u(61),pg_temp.u(31),5,'Muy buena pieza');
SELECT pg_temp.falla('RN-10 segunda reseña', $$INSERT INTO resena(autor_id,pedido_id,producto_id,valoracion,comentario) VALUES(pg_temp.u(13),pg_temp.u(61),pg_temp.u(31),4,'Otra opinión más')$$,'23505');
SELECT pg_temp.falla('RN-12 UPDATE en bitácora', $$UPDATE bitacora_auditoria SET accion='y'$$,'42501');
SELECT pg_temp.falla('RN-12 DELETE en bitácora', $$DELETE FROM bitacora_auditoria$$,'42501');
SELECT pg_temp.falla('RN-12 TRUNCATE en bitácora', $$TRUNCATE bitacora_auditoria$$,'42501');
UPDATE comision SET estado='LIQUIDADA',liquidacion_id=pg_temp.u(81),elegible_desde=now();
DO $$ BEGIN RAISE NOTICE 'OK    liquidación válida aceptada'; END $$;
ROLLBACK;
