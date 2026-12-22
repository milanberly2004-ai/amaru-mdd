# AMARU-MDD · Plan de arquitectura (validado)

Fuentes: el prompt maestro, *Documento de Especificación UML* (en adelante, UML) y *Proyecto completo* (en adelante, Proyecto).
Esquema: [`database/schema.sql`](../database/schema.sql). Pruebas del esquema: [`database/tests/schema_test.sql`](../database/tests/schema_test.sql).

## 1. Contradicciones entre el prompt y los documentos

El Proyecto (1.4) llama a sus reglas "inventario inmutable" y el UML remite a él. El prompt redacta distinto varias de ellas.

| Tema | Prompt | Documentos | Propuesta |
|---|---|---|---|
| **RN-07 reembolso** | >48 h: 100 %; 24–48 h: 50 %; <24 h: 0 % | ≥7 días: 100 %; 2–6 días: parcial; <48 h: 0 % | **Decidido: la versión del prompt.** Exactamente 48 h cuenta como tramo parcial. Es un dato de configuración: cambiarla no toca código. |
| RN-02 | Solo compradores autenticados compran y reservan | El precio lo fija el artesano; la plataforma no lo modifica | Se cumplen ambas. |
| RN-12 | Acciones críticas en bitácora | Protección de datos (Ley 29733), acceso por rol y auditoría | Se cumplen ambas. |
| RN-10 | Una reseña por operación | Además, no editable después de 30 días | Se cumplen ambas. |
| RN-09 | Plazo de 5 días hábiles | Además, vencido el plazo: "en riesgo" y aviso al administrador | Se cumplen ambas. |
| Comunidades semilla | Infierno y Puerto Maldonado | Pueblos Ese Eja, Harakbut y Matsigenka | Tres comunidades: Infierno (Ese Eja), Puerto Luz (Harakbut) y Shipetiari (Matsigenka). Puerto Maldonado es una ciudad, no una comunidad. |
| Artesano "con consentimiento vencido" | Atributo del artesano | El acuerdo se firma con la comunidad (RN-05) | El consentimiento vencido es el de Shipetiari; su artesano queda bloqueado para publicar. |
| `esEditable()` | En Experiencia | En Resena (diagrama de clases) | Se implementa en ambas: Resena, 30 días; Experiencia, no editable si tiene reservas confirmadas pendientes. |

## 2. Decisiones que conviene revisar

1. **Pedidos con varios artesanos.** El carrito los admite (RF-08), pero el diagrama prevé una comisión por pedido. Se mantiene un pedido con un solo pago, y se crea **un envío y una comisión por artesano**. Así cada artesano cobra cuando se entrega lo suyo. El pedido pasa a ENTREGADO cuando todos los envíos lo están.
2. **Se agota el stock o el cupo mientras se paga.** RN-08 prohíbe reservarlos antes del pago, así que dos personas pueden pagar la última pieza. La segunda recibe reembolso total automático, la operación se cancela y se le avisa.
3. **Reserva cancelada con reembolso parcial o nulo.** Los documentos no dicen quién conserva lo retenido. Como RN-11 exige experiencia realizada, la comisión se anula y lo retenido queda registrado, sin liquidarse a nadie. Conviene acordarlo con las comunidades.
4. **Qué se liquida.** Al artesano se le paga el neto (venta menos comisión), según el Proyecto y el atributo `montoArtesano` del diagrama.
5. **Estados añadidos a las publicaciones.** BORRADOR (para subir fotos por partes) y DESPUBLICADO (cuando se retira el consentimiento, RN-05).
6. **Productos digitales.** No generan envío; se entregan por enlace al confirmarse el pago, y ese momento cuenta como entrega para RN-11.
7. **Dólares.** Se muestran como referencia con un tipo de cambio configurable. El cobro es siempre en soles.
8. **Comprobante.** Es un documento interno, no una boleta electrónica SUNAT: la integración tributaria está fuera de alcance (Proyecto 1.5.2).
9. **Experiencia–Artesano.** Un artesano responsable por experiencia, como en el diagrama. El texto del UML sugiere varios para coorganización; queda para otra versión.

**Fuera de esta entrega**, porque el prompt no lo pide: panel de métricas (RF-17), exhibición destacada (RF-18), compartir en redes (RF-19) y material educativo (RF-20).

## 3. Arquitectura

```
Navegador ── React SPA (Vite, TypeScript, Tailwind)
    │ HTTPS / JSON
    ▼
Nginx ──► API NestJS  /api/v1
            ├─ controllers     HTTP, DTO, guardas JWT y de rol
            ├─ modules         casos de uso y transacciones
            ├─ domain          entidades y RN-01..RN-12, sin dependencias externas
            └─ infrastructure  implementa las interfaces del dominio
                 ├─ TypeORM ────────► PostgreSQL (AMARU_DB)
                 ├─ PaymentGateway ─► mock-pasarela  (HMAC)
                 ├─ LogisticsOperator ► mock-logistica
                 ├─ FileStorage ────► volumen local
                 └─ MailService ────► Mailpit (SMTP)
```

- **NestJS y TypeORM**, con `synchronize` desactivado: el SQL es la única fuente del esquema.
- **Interfaces de adaptadores en el dominio.** Pasar de mock a real se hace por variable de entorno. En esta entrega solo funcionan los mocks: un proveedor real requiere contrato y credenciales.
- **Frontend** con las carpetas del prompt (`pages`, `components`, `services`, `store`) más `hooks` e `i18n`, para respetar las reglas R1–R6 del Proyecto: componentes sin reglas de negocio y textos en un diccionario único.
- **HTTPS.** En desarrollo se usa `http://localhost`; el TLS se termina en el proxy al desplegar.

### Garantías transaccionales

| Riesgo | Mecanismo |
|---|---|
| Cobro duplicado | `Idempotency-Key` única y un solo pago activo por operación (índice único parcial) |
| Callback repetido o falso | `evento_pasarela` con clave única; firma HMAC verificada en tiempo constante |
| Pasarela sin respuesta | PENDIENTE_CONCILIACION; una tarea consulta el estado antes de permitir otro cobro |
| Vender de más | `SELECT … FOR UPDATE` ordenado por id, más `CHECK` de stock y cupos |
| Liquidar dos veces | Bloqueo de filas y comisión asociada a una sola liquidación |
| Aprobación sin bitácora | La bitácora se escribe en la misma transacción: si falla, se revierte todo (CU-07 A6) |
| Correo caído | Cola `notificacion` con reintentos; la operación no se pierde |

### Seguridad

Contraseñas con Argon2. JWT de acceso de 15 minutos y refresh rotativo en cookie `httpOnly`, guardado como hash. Autorización por rol **y por propiedad del recurso**: un artesano no ve pedidos ajenos y un coordinador solo actúa sobre su comunidad. El registro público solo crea compradores y artesanos. Los datos de tarjeta nunca pasan por AMARU: se capturan en la página de la pasarela.

## 4. Estados

- **Publicación:** BORRADOR → PENDIENTE_APROBACION → PUBLICADO | PENDIENTE_CORRECCION (se corrige y se reenvía); PUBLICADO → DESPUBLICADO
- **Pedido:** PENDIENTE_PAGO → PAGADO → EN_PREPARACION → ENVIADO → ENTREGADO; CANCELADO
- **Envío:** PENDIENTE_PREPARACION → LISTO_DESPACHO → ENVIADO → ENTREGADO; INCIDENCIA permite reintentar. Con recojo se omite ENVIADO.
- **Reserva:** PENDIENTE_PAGO → CONFIRMADA → REALIZADA | CANCELADA
- **Pago:** INICIADO → AUTORIZADO | RECHAZADO | PENDIENTE_CONCILIACION
- **Comisión:** PENDIENTE → LIQUIDADA | ANULADA

## 5. Permisos

| Acción | Público | Comprador | Artesano | Coordinador | Administrador |
|---|:-:|:-:|:-:|:-:|:-:|
| Ver catálogo y calendario | ✔ | ✔ | ✔ | ✔ | ✔ |
| Carrito, compra, reserva y reseña | | ✔ | | | |
| Crear y enviar publicaciones | | | propias | | |
| Preparar y despachar pedidos | | | propios | | |
| Declarar cupos; marcar REALIZADA; cancelar por la comunidad | | | | su comunidad | |
| Validar o retirar consentimiento | | | | su comunidad | |
| Verificar artesanos; aprobar u observar | | | | | ✔ |
| Moderar reseñas | | | | | ✔ |
| Ver comisiones y liquidaciones | | | propias | | ✔ |
| Liquidar; consultar bitácora | | | | | ✔ |

## 6. Trazabilidad

| CU | Reglas | Endpoints (`/api/v1`) | Pantalla |
|---|---|---|---|
| CU-02 Publicar | RN-01, 02, 03, 05 | `POST /productos`, `POST /experiencias`, `POST /…/:id/fotos`, `POST /…/:id/publicar` | Artesano: nueva publicación, mis publicaciones |
| CU-04 Comprar | RN-01, 02, 04, 08, 09, 11 | `/carrito`, `POST /pedidos/cotizar`, `POST /pedidos`, `POST /pedidos/:id/pagar` | Ficha, carrito, checkout, confirmación |
| CU-05 Reservar | RN-02, 06, 07, 08, 11 | `POST /reservas`, `POST /reservas/:id/pagar`, `POST /reservas/:id/cancelar`, `POST /reservas/:id/realizar` | Ficha de experiencia, mis reservas, panel del coordinador |
| CU-06 Reseñar | RN-10 | `GET /resenas/elegibles`, `POST /resenas`, `PATCH /resenas/:id` | Mis pedidos, mis reservas |
| CU-07 Verificar y aprobar | RN-01, 03, 05, 12 | `GET /admin/bandeja`, `POST /admin/artesanos/:id/{aprobar,observar}`, `POST /admin/publicaciones/:tipo/:id/{aprobar,observar}` | Administrador: bandeja |
| CU-08 Pagar | RN-08, 11 | `POST /pagos`, `POST /pagos/callback`, `GET /pagos/:id`, `POST /pagos/:id/reembolso` | Página simulada de la pasarela, resultado |
| CU-09 Enviar | RN-09, 11 | `POST /envios/:id/{preparar,enviar,entregar}`, `GET /envios/:id/tracking` | Artesano: pedidos; comprador: seguimiento |
| CU-10 Calendario | RN-06, 08 | `GET /experiencias/:id/calendario`, `PUT /experiencias/:id/cupos` | Ficha de experiencia, panel del coordinador |
| CU-11 Liquidar | RN-04, 11, 12 | `GET /comisiones`, `POST /liquidaciones/previsualizar`, `POST /liquidaciones` | Administrador: liquidaciones; artesano: comisiones |

Errores con formato único: `{ codigo, mensaje, regla?, campos? }`. Códigos: 400 formato, 401, 403, 404, 409 conflicto de estado o stock, 422 regla de negocio.

## 7. Diseño visual

Revisado en larueca.pe (portada, colección "Ropa" y una ficha, en escritorio, y la portada en móvil). No se probó su carrito ni su pago. Se toma la **estructura**, no su logo, fotos, textos ni cenefa.

| La Rueca | AMARU-MDD |
|---|---|
| Franja superior con mensajes rotativos | Igual: envíos, origen y apoyo a comunidades |
| Logo a la izquierda, categorías al centro; buscar, cuenta y carrito a la derecha | Igual, con el buscador visible en escritorio. Menú: Artesanías, Experiencias, Comunidades, Nosotros |
| Portada en mosaico: un bloque grande y tres menores | Bloque principal, artesanías, experiencias y comunidades |
| Cenefa geométrica entre secciones | Cenefa SVG propia |
| Tres mensajes de confianza | Origen verificado, compra directa, envío y recojo |
| Regalos por presupuesto | Explorar por comunidad (el origen es el diferencial, Proyecto 1.2.3) |
| Franja verde "Quiénes la hacen", con cifras | Comunidades y artesanos, con cifras calculadas de la base de datos |
| Colección: cabecera, filtros a la izquierda, orden, total de resultados y cuatro columnas | Igual; filtros por comunidad, técnica, material, tipo y precio, como etiquetas removibles |
| Tarjeta: foto vertical, botón sobre la foto, nombre y precio | Se añaden artesano y comunidad |
| Ficha: galería en mosaico; taller, nombre, precio, disponibilidad, cantidad, "Agregar al carrito" y "Comprar ahora" | Igual, más historia de origen, artesano y material/técnica; en experiencias, el calendario sustituye a la cantidad |
| Móvil: menú desplegable, logo centrado, mosaico deslizable | Igual |

La compra toma cuatro pasos como máximo desde la ficha (RNF-01).

| Uso | Color | Contraste sobre crema |
|---|---|---|
| Fondo crema | `#FBF6EC` | – |
| Arena | `#E9DCC3` | – |
| Terracota (acción principal; La Rueca usa granate) | `#A3441F` | 5,7 |
| Verde selva (franjas, enlaces) | `#23452F` | 9,9 |
| Dorado (acento; no para texto sobre crema) | `#C99A3B` | 2,4 |
| Texto | `#2E211A` | cumple AA (11,5 sobre arena) |

Títulos en Fraunces y cuerpo en Source Sans 3, servidas desde el proyecto (La Rueca usa Cormorant y DM Sans). Los patrones SVG son propios y no se presentarán como diseños auténticos de un pueblo sin su autorización (RN-05). Las fotos semilla serán ilustraciones propias, a reemplazar por fotos reales con consentimiento.

## 8. Orden de trabajo

1. **Dominio y reglas**, con al menos una prueba unitaria por cada RN.
2. **Base de datos:** migración inicial y datos semilla del apartado 10 del prompt.
3. **API:** autenticación, casos de uso, OpenAPI y pruebas de acceso denegado (403).
4. **Servicios externos:** mocks con éxito, rechazo y timeout; pruebas de integración de CU-04, CU-05 y CU-11.
5. **Frontend** por rol, con recorridos completos en navegador.
6. **Docker Compose y README** con credenciales de prueba y matriz final.
