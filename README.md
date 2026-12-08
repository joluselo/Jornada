# Jornada · control horario

App web para registrar la jornada e imputar horas por proyecto y tarea.

## Cómo abrirla
- **En el ordenador:** doble clic en `index.html` (Chrome o Edge). Funciona sin conexión.
- **Importar tu histórico:** Ajustes › Importar Excel… y elige tu Excel de control de horas.
- **Archivo:** Nuevo, Abrir y Guardar (Ctrl+S) trabajan con un archivo `.json` que contiene
  todo: registros, ausencias, proyectos y ajustes. Con «Guardar automáticamente» activado,
  cada cambio se escribe en ese archivo.
- **En el móvil / instalar como app:** hay que publicarla en una web (p. ej. GitHub Pages).
  Cada dispositivo guarda sus propios datos; para pasarlos, usa Guardar en uno y Abrir en el otro.

## Reglas de cálculo
- Bolsa del día = horas trabajadas − jornada (8 h por defecto) en días laborables.
- Fines de semana: todo lo trabajado suma.
- Ausencias de día completo (Vacaciones, Festivo, Enfermo, Médico) no restan.
  «Asuntos propios» sí resta (como en el Excel); se cambia por tipo en Ajustes.
- Ausencia parcial: sus horas justificadas se descuentan de la jornada de ese día.
- Vacaciones: 22 días laborables al año por defecto; «Vacaciones 2025» disfrutadas en enero
  de 2026 cuentan para 2025.
