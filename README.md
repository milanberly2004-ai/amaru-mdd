# AMARU-MDD

Tienda en línea de artesanías y experiencias vivenciales de comunidades de Madre de Dios, Perú. React, NestJS y PostgreSQL.

## Arranque

Solo hace falta Docker con Compose. No se necesita ningún archivo `.env`.

```bash
docker compose up --build
```

La primera vez descarga las imágenes. Cuando los servicios estén listos:

| Qué | Dirección |
|---|---|
| Tienda y paneles | http://localhost:8080 |
| API y documentación OpenAPI | http://localhost:3000/api/docs |
| Correos enviados (Mailpit) | http://localhost:8025 |
| Operador logístico simulado | http://localhost:4002 |
| Pasarela simulada (se abre sola al pagar) | http://localhost:4001 |

Para volver a los datos iniciales (borra todo lo registrado en el entorno):

```bash
docker compose down -v
```

## Cuentas de prueba

Todas usan la clave `Amaru2026!`. Son personas ficticias.

| Correo | Rol | Situación |
|---|---|---|
| `admin@amaru.test` | Administrador | |
| `coordinador@amaru.test` | Coordinador comunal | Comunidad Infierno |
| `rosa@amaru.test`, `elena@amaru.test` | Artesana | Verificadas, Infierno |
| `dario@amaru.test` | Artesano | Verificado, Puerto Luz; tiene un pedido con plazo vencido |
| `marcos@amaru.test` | Artesano | Pendiente de verificación |
| `nelly@amaru.test` | Artesana | Verificada, Shipetiari; el consentimiento de su comunidad está vencido |
| `lucia@amaru.test`, `tomas@amaru.test` | Comprador | Con pedidos y reservas en distintos estados |

## Guía de los flujos

| Caso de uso | Cómo recorrerlo |
|---|---|
| **CU-04 Comprar** y **CU-08 Pagar** | Sin sesión, agrega una pieza al carrito y continúa. Ingresa como Lucía: el carrito se conserva. Completa la dirección y pulsa «Ir a pagar». En la pasarela elige *Pagar*, *Simular rechazo* o *Simular falta de respuesta*. |
| **CU-10 Calendario** y **CU-05 Reservar** | Como Tomás, abre «Pesca tradicional Ese Eja», elige una fecha con cupos y paga. |
| **CU-05 Cancelar** | En *Mis reservas*, Lucía tiene una reserva a 10 días (100 %) y Tomás una a unas 36 h (50 %) de un inicio limpio. El importe se muestra antes de confirmar. |
| **CU-06 Reseñar** | Lucía y Tomás tienen pedidos entregados sin reseña en *Mis pedidos*. |
| **CU-02 Publicar** | Como Rosa, *Nueva publicación*. Pide origen, material, técnica y 3 fotos, y muestra la comisión. Con Marcos o Nelly se ven los bloqueos de RN-01 y RN-05. |
| **CU-07 Verificar y aprobar** | Como administrador, *Verificación*: aprueba a Marcos, y aprueba u observa «Panera de tamshi». |
| **CU-10 Cupos** | Como coordinador, *Experiencias y cupos*: elige fechas y guarda su capacidad. |
| **CU-09 Enviar** | Como Rosa, *Pedidos y reservas*: marca el paquete como listo y entrégalo al operador. En http://localhost:4002 pulsa *Entregar*. El comprador ve el seguimiento y la evidencia. Con recojo en la comunidad, la entrega y su evidencia las registra el artesano. |
| **CU-11 Liquidar** | Como administrador, *Liquidación*: elige artesano y periodo, calcula y liquida. Lo que no está entregado o realizado queda fuera. La artesana lo ve en *Comisiones*. |

### Provocar fallos

- **Pasarela:** los botones de su página. *Falta de respuesta* cobra a los 15 segundos sin avisar; AMARU lo descubre al conciliar.
- **Operador logístico:** en http://localhost:4002 elige `exito`, `rechazo` o `timeout`. También permite registrar incidencias. El valor inicial se fija con `LOGISTICA_ESCENARIO`.

## Trazabilidad

Rutas de la API bajo `/api/v1`.

| CU | Reglas | Endpoints | Pantalla |
|---|---|---|---|
| CU-02 Publicar | RN-01, 02, 03, 05 | `POST /productos`, `POST /experiencias`, `POST /{tipo}/:id/fotos`, `POST /{tipo}/:id/publicar`, `GET /comisiones/simular` | `/artesano/nueva`, `/artesano/publicaciones` |
| CU-04 Comprar | RN-01, 02, 04, 08, 09, 11 | `/carrito`, `POST /pedidos/cotizar`, `POST /pedidos`, `POST /pedidos/:id/pagar` | `/artesanias/:id`, `/carrito`, `/checkout`, `/pago/:id` |
| CU-05 Reservar y cancelar | RN-02, 06, 07, 08, 11 | `POST /reservas`, `POST /reservas/:id/pagar`, `GET /reservas/:id/cancelacion`, `POST /reservas/:id/{cancelar,realizar}` | `/experiencias/:id`, `/cuenta/reservas`, `/coordinador/reservas` |
| CU-06 Reseñar | RN-10 | `GET /resenas/elegibles`, `POST /resenas`, `PATCH /resenas/:id` | `/cuenta/pedidos/:id`, `/cuenta/reservas`, `/cuenta/resenas` |
| CU-07 Verificar y aprobar | RN-01, 03, 05, 12 | `GET /admin/bandeja`, `POST /admin/artesanos/:id/{aprobar,observar}`, `POST /admin/publicaciones/:tipo/:id/{aprobar,observar}` | `/admin`, `/admin/bitacora` |
| CU-08 Pagar | RN-08, 11 | `POST /pagos`, `POST /pagos/callback`, `GET /pagos/:id`, `POST /pagos/:id/reembolso` | Pasarela simulada, `/pago/:id`, `/admin/operaciones` |
| CU-09 Enviar | RN-09, 11 | `POST /envios/:id/{preparar,enviar,entregar}`, `GET /envios/:id/{tracking,evidencia}`, `POST /envios/callback` | `/artesano/pedidos`, `/cuenta/pedidos/:id` |
| CU-10 Calendario | RN-06, 08 | `GET /experiencias/:id/calendario`, `PUT /experiencias/:id/cupos` | `/experiencias/:id`, `/coordinador` |
| CU-11 Liquidar | RN-04, 11, 12 | `GET /comisiones`, `POST /liquidaciones/previsualizar`, `POST /liquidaciones` | `/admin/liquidacion`, `/artesano/comisiones` |

Las reglas están en [`backend/src/domain`](backend/src/domain) y se prueban una a una en [`dominio.spec.ts`](backend/src/tests/dominio.spec.ts).

## Pruebas

Unitarias (RN-01 a RN-12) y de integración (CU-04, CU-05, CU-11 y otras). Usan una base aparte, `AMARU_TEST`, que crean y borran:

```bash
docker compose run --build --rm pruebas
```

Restricciones del esquema, también en una base temporal y con el entorno levantado:

```bash
sh database/tests/ejecutar.sh
```

## Estructura

```
backend/src/domain          entidades y reglas, sin dependencias externas
backend/src/modules         casos de uso y transacciones
backend/src/controllers     HTTP, validación y permisos
backend/src/infrastructure  base de datos, pasarela, operador, archivos y correo
frontend/src                pages, components, hooks, services, store, i18n
database                    esquema, semilla y pruebas
docker                      nginx y servicios simulados
docs                        plan de arquitectura
```

## Decisiones

El detalle está en el [plan de arquitectura](docs/PLAN_ARQUITECTURA.md). Las que más afectan al negocio:

- **Reembolsos (RN-07).** Más de 48 h, 100 %; de 24 a 48 h, 50 %; menos de 24 h, nada. Exactamente 48 h cuenta como parcial. Si cancela la comunidad, se devuelve todo. Se cambia en la tabla `configuracion`.
- **Lo retenido en una cancelación** queda registrado y no se liquida a nadie. Conviene acordar su destino con las comunidades.
- **Pedidos con varios artesanos.** Un solo pago, y un envío y una comisión (10 %, sin contar el envío) por cada artesano.
- **Última unidad pagada por dos personas.** Como RN-08 no permite reservar antes del pago, la segunda recibe un reembolso total automático.
- **Retirar el consentimiento** alcanza a todos los acuerdos vigentes de la comunidad y despublica su contenido en ese momento.
- **Días hábiles (RN-09).** Sin fines de semana ni feriados. La tabla `feriado` trae los de 2026 a 2028; hay que ampliarla después.
- **Dólares.** Solo como referencia, con un tipo de cambio de ejemplo. Se cobra en soles.
- **Comprobante.** Documento interno, sin valor tributario ante SUNAT.

## Antes de usarlo con personas reales

- **Proveedores.** La pasarela y el operador son simulados. Conectar uno real exige contrato y escribir su adaptador en `backend/src/infrastructure`.
- **Datos semilla.** Quita la línea de `2-seed.sql` de `docker-compose.yml`: crea cuentas con una clave pública. Sin la semilla hay que crear el primer administrador en la base de datos.
- **Secretos.** Copia `.env.example` a `.env`, pon `AMARU_ENTORNO=produccion` y genera cada secreto. La API no arranca con los de desarrollo.
- **HTTPS.** Termina el TLS en un proxy delante del servicio `frontend`. Los puertos solo escuchan en `127.0.0.1`.
- **Contenido.** Nombres, relatos e ilustraciones son de demostración. Los datos de cada comunidad deben venir de ella, con su consentimiento. Tarifas de envío y tipo de cambio también son de ejemplo.
- **Dependencias.** `npm audit` informa 4 avisos moderados en el backend (`glob` y `minimatch`, a través de TypeORM y la CLI de Nest). La API no pasa patrones de usuarios a esas librerías; corregirlos exige pasar a TypeORM 1.x.

No incluye métricas, exhibición destacada, compartir en redes ni material educativo (RF-17 a RF-20).
