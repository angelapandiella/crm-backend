# CRM Backend

CRM multi-tenant para una agencia de marketing. Automatiza la generación de artículos SEO: un editor configura el contexto del blog, el tono editorial, la cadencia y las keywords de cada cliente; un pipeline por cron genera artículos con un LLM, los deja como borrador en el WordPress del cliente y los encola para revisión/aprobación humana antes de publicarlos.

> **Documento de referencia completo:** `CLAUDE.md` (API, modelo de auth, modelo de datos, workflow). `ENDPOINTS.md` (tabla de rutas y niveles de acceso). `WORKFLOW.md` (pipeline end-to-end). `prisma/schema.prisma` (esquema de BD).

---

## Stack

- **NestJS 11** (Express) + TypeScript. Layout DDD por módulo: `interface / application / infrastructure / domain`.
- **PostgreSQL 15** vía **Prisma 6**.
- **Auth:** JWT access (15 min) + refresh (7 días) con secretos distintos. Bcrypt para passwords.
- **LLM:** Google Gemini (`@google/generative-ai`), modelo por defecto `gemini-2.5-flash`. **→ Ver "Migración a Claude" más abajo.**
- **WordPress:** REST API con Basic auth (Application Password). El orquestador crea posts como `draft`; al publicar pasan a `publish`.
- **Cripto:** `aes-256-gcm` para cifrar `wpAppPassword` en reposo.
- **Scheduler:** `@nestjs/schedule`, cron del orquestador cada minuto (`* * * * *`).

---

## Puesta en marcha (desarrollo)

```bash
# 1. Dependencias
npm install

# 2. Levantar PostgreSQL (y WordPress de pruebas, opcional)
docker compose up -d db
docker compose up -d wordpress   # sandbox WP local, ver sección dedicada

# 3. Variables de entorno
cp .env.example .env
# Generar secretos seguros (ejecutar 3 veces, uno por cada secreto):
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. Migraciones + cliente Prisma
npx prisma migrate deploy
npx prisma generate

# 5. Arrancar
npm run start:dev          # watch mode
```

API en `http://localhost:3000/api`. Swagger en `http://localhost:3000/docs`. Health check público: `GET /api/health`.

### Variables de entorno

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión Postgres |
| `JWT_SECRET` | 32 bytes hex |
| `JWT_REFRESH_SECRET` | 32 bytes hex — **distinto** de `JWT_SECRET` |
| `ENCRYPTION_KEY` | 64 chars hex (32 bytes) para AES-GCM de `wpAppPassword` |
| `GEMINI_API_KEY` | API key del LLM (ver migración a Claude) |
| `GEMINI_MODEL` | Opcional, por defecto `gemini-2.5-flash` |
| `PORT` | Por defecto `3000` |
| `CORS_ORIGIN` | Origen del frontend; **debe coincidir exacto** o el navegador bloquea las llamadas |
| `IP_WHITELIST` | Reservada, sin uso en código actualmente |

> **Importante:** `ENCRYPTION_KEY` es irreemplazable una vez en producción. Si se pierde o se cambia, los `wpAppPassword` ya cifrados quedan ilegibles y hay que re-introducir las credenciales WP de todos los clientes. Guardarla en el gestor de secretos del entorno, no en el repo.

---

## Despliegue (producción)

```bash
npm ci
npx prisma migrate deploy     # aplica migraciones, NO usar `migrate dev` en prod
npx prisma generate
npm run build
npm run start:prod            # node dist/main
```

Checklist de producción:
- Definir las 5 variables sensibles (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, y la API key del LLM) en el gestor de secretos del proveedor, nunca en `.env` commiteado.
- `CORS_ORIGIN` apuntando al dominio real del frontend.
- `NODE_ENV=production`.
- El cron del orquestador corre cada minuto **dentro del proceso**: hay un lock de instancia única para evitar ticks solapados, pero **no escalar a múltiples réplicas** del proceso sin revisar ese lock (dos instancias procesarían slots en paralelo).
- Hay un `Dockerfile` en la raíz para contenerizar el backend.

---

## Migración de Gemini a Claude (cambio previsto en producción)

Toda la integración LLM está **aislada en un único servicio**, por lo que el cambio es acotado:

**Archivo a sustituir:** `src/modules/articles/infrastructure/gemini.service.ts`

Ese servicio expone un solo método público:

```ts
generateArticle(prompt: string): Promise<GeneratedArticle>
// GeneratedArticle = { title: string; metaDescription: string; content: string }
```

Para migrar a Claude, manteniendo el mismo contrato:

1. **Instalar el SDK:** `npm install @anthropic-ai/sdk`.
2. **Reescribir el cuerpo de `generateArticle`** usando el SDK de Anthropic (modelo recomendado actual: `claude-opus-4-8`, o un Sonnet/Haiku según coste/latencia). Claude no tiene un "JSON mode" como `responseMimeType`; para forzar JSON limpio, usar tool use / structured output, o instruir el formato en el prompt y reaprovechar el `parseResponse()` que ya existe (limpia fences markdown y extrae el `{...}` externo — pensado precisamente para esto).
3. **Variables de entorno:** reemplazar `GEMINI_API_KEY` / `GEMINI_MODEL` por `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` (y actualizar `.env.example`).
4. **No hace falta tocar nada más en la lógica:** el servicio se inyecta por DI en `articles.module.ts` (declarado y exportado) y se consume solo en `generation-orchestrator.service.ts` (`this.geminiService.generateArticle(prompt)`, línea ~153). Si se quiere renombrar la clase a `ClaudeService`, hay que actualizar esos dos sitios. La opción más limpia y de menor riesgo es **conservar la firma y los nombres**, cambiando solo el contenido del método.

> El `parseResponse()` actual ya es defensivo (tolera fences ```` ```json ````, texto sobrante alrededor del objeto, y trunca `metaDescription` a 160 chars). Conviene reutilizarlo.

> Para asistencia con el SDK de Anthropic, prompt caching y buenas prácticas, existe el skill `claude-api`.

---

## El prompt maestro

**Archivo:** `src/modules/articles/application/services/prompt-builder.service.ts`

`PromptBuilderService.build(context)` arma el prompt completo que se envía al LLM. Recibe un `PromptContext`:

```ts
{ blogContext, editorialTone, keyword, secondaryKeywords? }
```

`blogContext` y `editorialTone` vienen del `SeoProfile` del cliente; `keyword` es la keyword primaria del slot; las secundarias se inyectan opcionalmente. El template define el rol ("expert SEO content writer"), las reglas (mínimo 800 palabras, jerarquía de headings, HTML sin `<html>/<body>`) y **fuerza el formato de respuesta JSON** `{ title, metaDescription, content }`.

Este es el único sitio para ajustar la calidad/estructura de los artículos. El orquestador llama a `build()`, guarda el resultado en `Article.generationPrompt` y se lo pasa al servicio LLM.

---

## El pipeline de generación (resumen)

1. **Generación de slots** — explícita vía `POST /post-queue/client/:clientId/generate`. Reparte `articlesPerMonth` fechas en el mes actual y siguiente, ancladas al día/hora de publicación del `SeoProfile`, asignando keywords round-robin (HIGH→MEDIUM→LOW). Idempotente.
2. **Tick del cron** (cada minuto) — `GenerationOrchestratorService.processDueSlots()` toma slots `PENDING` con `scheduledDate <= now()`, en lotes de 3, en paralelo. Lock de instancia única.
3. Por cada slot: `PROCESSING` → arma prompt → crea `Article` (`GENERATING`) → **llama al LLM** → postea borrador a WordPress → slot `COMPLETED`, artículo `REVIEW_PENDING`.
4. **Revisión humana:** `approve` (→ `APPROVED`), `publish` (`APPROVED → POSTED`, publica en WP), o `reject` (→ `REJECTED`).

Reintentos: error en pasos 3–5 incrementa `attemptCount`; <3 vuelve a `PENDING`, a las 3 queda `FAILED`. OWNER/ADMIN pueden `PATCH /post-queue/:id/retry`. Un slot tiene **como mucho un** artículo (los reintentos reutilizan la fila, no crean huérfanos).

---

## WordPress dev sandbox

`docker-compose.yml` incluye un WordPress local para probar el pipeline end-to-end sin un WP real.

```bash
docker compose up -d wordpress
```

El servicio monta `wordpress/mu-plugins/` en el contenedor. El mu-plugin (`enable-app-passwords.php`) hace dos ajustes solo-dev: fuerza la UI de Application Passwords sobre HTTP plano (WP la oculta sin HTTPS) y activa pretty permalinks en el primer arranque para que la REST API `/wp-json/wp/v2/...` resuelva.

1. Abrir `http://localhost:8080`, completar el instalador (admin user, p. ej. `admin`/`admin`).
2. **Users → Profile** → abajo del todo, sección **Application Passwords**. Crear una llamada `crm` y copiar el string generado. (Si no aparece, el mu-plugin no cargó: `docker compose restart wordpress`.)
3. Al crear un cliente en el CRM: `wpUrl` → `http://localhost:8080`, `wpUser` → el admin, `wpAppPassword` → la App Password.

En `POST /clients` y `PATCH /clients/:id` el backend valida las credenciales contra `GET /wp-json/wp/v2/users/me` antes de persistir. Credenciales malas → `400` con el error de WP y no se guarda nada.

---

## Tests

```bash
npm run test          # unit
npm run test:e2e      # e2e
npm run test:cov      # coverage
```

---

## Notas de mantenimiento

- **Soft delete:** usuarios, clientes y keywords usan flag `isActive` (no hard delete). Endpoints `/reactivate` los reactivan.
- **Roles:** global `ADMIN | EDITOR` (`User.role`) + por-cliente `OWNER | EDITOR` (`UserClient.permission`). `ADMIN` siempre puede; mutar un cliente requiere `OWNER` o `ADMIN`.
- **No hay flujo de reset de password:** ADMIN actualiza usuarios out-of-band por ahora.
- **El reject no toca WordPress** (a diferencia del approve/publish): el borrador WP queda para limpiar manualmente.
- **SSE:** `GET /post-queue/client/:clientId/events` emite eventos en cada mutación de la cola (el frontend lo usa en vez de polling).
