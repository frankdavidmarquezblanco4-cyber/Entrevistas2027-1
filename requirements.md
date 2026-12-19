# Requisitos del producto

## Propósito y usuarios
La plataforma permite registrar turnos estudiantiles y administrarlos en un área privada. Debe ofrecer una ruta de estudiante y una ruta de administración. Solo Frank y Carolina son administradores; los estudiantes pueden registrar sus propios datos, pero nunca consultar la matriz ni las funciones administrativas.

## Experiencia del estudiante
- Mostrar bienvenida y acceso directo al formulario de estudiante o al ingreso administrativo.
- Solicitar, en este orden, nombre completo, salón, fecha asignada, número de teléfono y hora asignada.
- Todos los campos son obligatorios. No guardar registros parciales; marcar claramente los datos ausentes o inválidos.
- Exigir al menos nombre y apellido; aceptar letras Unicode, tildes y separadores habituales de nombres, y rechazar dígitos o símbolos sueltos. Validar también que el salón contenga letras o números y no solo símbolos.
- Validar una fecha real del calendario y una hora válida en formato de 24 horas (`00:00`–`23:59`).
- Aceptar teléfono en formato internacional sencillo con 7–15 dígitos (se permite `+`, espacios, paréntesis, puntos y guiones). Esta verificación valida formato/longitud, no confirma que una línea exista, esté activa o pertenezca al estudiante.
- Mostrar en cada campo del formulario una guía o ejemplo concreto y accesible, incluyendo nombre, salón, fecha, teléfono y hora.
- Al enviar, guardar la entrada en almacenamiento persistente y confirmar el resultado.

## Administración y privacidad
- Acceso de administrador mediante cuentas con contraseña separadas para Frank y Carolina. En cada inicio de sesión nuevo, mostrar primero una elección explícita entre ambas cuentas y solicitar la contraseña después; no seleccionar una cuenta por defecto. La activación inicial utiliza el secreto protegido `TURNOS_ADMIN_SETUP_KEY`; no publicar una ruta de alta abierta.
- El backend debe autenticar y autorizar cada lectura, edición, configuración de alarmas y exportación. Ocultar botones en la interfaz no sustituye esta protección.
- Una vez dentro, mostrar matriz que se actualiza al recibir registros, editar registros existentes y cerrar sesión. Cerrar sesión debe invalidar la sesión y devolver a la portada; al volver al acceso administrativo se debe solicitar nuevamente la elección de Frank o Carolina.
- Cada fila de la matriz debe permitir marcar el registro como atendido/completado y volverlo a pendiente. El estado es persistente y compartido entre las dos cuentas administrativas; los registros existentes comienzan como pendientes.
- Cada fila debe permitir eliminar solo el aspirante seleccionado, con confirmación explícita antes de borrar. La alarma asociada debe eliminarse en cascada.
- El estudiante no puede listar, editar, exportar ni configurar alarmas. El endpoint público de envío solo crea entradas.

## Excel
- Permitir descargar un archivo `.xlsx` con columnas exactamente en el orden solicitado: Nombre completo, Salón, Fecha, Número de teléfono, Hora.
- El contenido descargado proviene de registros y requiere sesión administrativa válida.
- El nuevo estado de atención no altera las cinco columnas ni el orden exigido del archivo Excel.

## Alarmas
- Los administradores pueden crear/editar/eliminar una alarma asociada a cada estudiante, elegir la hora y uno de varios sonidos disponibles, y probar el sonido antes de guardarlo.
- Usar la fecha del turno y la hora elegida para programar el aviso en la zona horaria del navegador.
- La alarma reproduce un sonido del navegador y presenta un aviso cuando la página del panel está abierta; no prometer ejecución con la página/navegador cerrados.

## Diseño y accesibilidad
- Español claro; estética profesional, luminosa, predominantemente celeste/azul claro; bienvenida inicial y navegación de regreso a la portada.
- Diseño adaptable a teléfonos y escritorio, rótulos y mensajes de validación comprensibles, botones con estados de carga y confirmaciones.
