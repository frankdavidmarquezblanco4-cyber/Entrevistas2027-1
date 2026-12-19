# Arquitectura y diseño

## Plataforma
Aplicación web desplegada en Netlify, con React, Vite y TypeScript en el cliente; Express y tRPC en el servidor; Drizzle sobre PostgreSQL alojado en Neon. El formulario público solo inserta un registro validado. Las operaciones de listado, edición, estado de atención, borrado, alarmas y exportación pasan por procedimientos de servidor protegidos por sesión de administrador.

## Identidad y acceso
Cuentas propias para los dos administradores, con autenticación de contraseña mediante una biblioteca establecida de autenticación (Better Auth), nunca con verificación de contraseña escrita a mano. Un secreto de activación de un solo uso, `TURNOS_ADMIN_SETUP_KEY`, limita el alta inicial; una vez creadas Frank y Carolina, el endpoint de configuración debe quedar cerrado. Desactivar el alta pública. La identidad de sesión se verifica en el servidor antes de cada operación administrativa. No reutilizar cookies/identidades OAuth de Manus para estas cuentas.

## Datos
- `students`: id, fullName, classroom, appointmentDate, phone, appointmentTime, completed, createdAt, updatedAt. `completed` es booleano, persistente, compartido entre administradores y falso por defecto.
- Tablas de autenticación propias del framework de auth.
- `student_alarms`: id, studentId, alarmAt, soundKey, enabled, createdAt, updatedAt; `studentId` referencia `students.id` con borrado en cascada.

Las migraciones son aditivas y se prueban en PostgreSQL aislado antes de aplicar cambios de esquema. Los estudiantes no obtienen ningún procedimiento de lectura; las nuevas mutaciones de estado y borrado requieren sesión administrativa. La zona horaria del recordatorio es la local del navegador del administrador; las horas y fechas de cita se conservan claramente como valores de calendario.

## Exportación y alarmas
Generación de `.xlsx` con cabeceras en el orden definido. Las alarmas guardan hora y selección de sonido en la base de datos; el panel abierto comprueba las alarmas vencidas, solicita permiso de notificación cuando se active la función y reproduce el tono seleccionado. El navegador no puede garantizar aviso cuando la pestaña/navegador está cerrado; para alertas fuera de línea haría falta un canal de notificación/push aparte.

## Diseño
Dirección: herramienta escolar clara y confiable, no una página promocional. Fondo azul cielo muy pálido con superficies blancas, azul profundo para acciones y estados, cyan de acento y alto contraste para errores. Una cabecera de bienvenida marca el propósito y enlaza a Registro de estudiante y Acceso de administración; los paneles administrativos usan tabla legible con filtros básicos, acciones por fila y tarjetas de estado. Formularios cortos, con campos rotulados, ayudas debajo de teléfono/fecha, errores junto al campo y confirmaciones discretas. Navegación de regreso visible. Tipografía sans-serif del sistema, jerarquía tipográfica concisa; transiciones cortas en botones y avisos, sin animación decorativa pesada.

## Componentes
`client/src/pages/Home.tsx` contiene bienvenida y rutas públicas; formularios de estudiante, ingreso, configuración inicial y panel administrativo en páginas/componentes separados. Las consultas tRPC tipadas conectan al servidor. `drizzle/schema.ts` declara tablas y `server/db.ts` encapsula acceso a datos. Excel y sonidos se ejecutan solo tras autorización administrativa.
