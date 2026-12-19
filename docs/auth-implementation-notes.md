# Notas de implementación de autenticación

Fuentes oficiales consultadas el 19 de diciembre de 2026:

- Email/password: https://www.better-auth.com/docs/authentication/email-password — habilitar `emailAndPassword.enabled`, crear cuentas desde `auth.api.signUpEmail` y autenticar con rutas/cliente soportados por Better Auth.
- Adaptador Drizzle: https://www.better-auth.com/docs/adapters/drizzle — el adaptador `@better-auth/drizzle-adapter` soporta `provider: "mysql"` y acepta esquema explícito para mapear tablas.
- Plugin Username: https://www.better-auth.com/docs/plugins/username — `username()` habilita `/sign-in/username` y el campo `username` al crear cuenta.
- Opciones: https://www.better-auth.com/docs/reference/options — usar `baseURL` con `allowedHosts` y `fallback` para varios hosts/proxy; confiar explícitamente los encabezados proxy; configurar el secreto del servidor fuera del código.

Aplicación: dos nombres de usuario fijos (Frank y Carolina), creación inicial bajo el secreto protegido y altas HTTP públicas bloqueadas; el administrador conserva una contraseña personal por cuenta. Las sesiones y la autorización se comprueban en el servidor.
