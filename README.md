# Control de pagos

Aplicación web de finanzas personales para llevar el control de **ingresos, gastos por año, deudas, tandas y notas con cálculo automático**, con gráficas integradas, modo claro/oscuro y opción de usarla **sin cuenta (modo local)** o sincronizada con **Google**.

Funciona sin procesos de compilación ni frameworks pesados: solo HTML, CSS, JavaScript y SVG nativo.

---

## Qué incluye

- **Resumen** — Saldo disponible con anillo de porcentaje utilizado, KPIs rápidos, gráfica de barras (*Ingresos vs. gastos*) y dona de *Deudas por categoría*.
- **Deudas** — Registro por categoría (*Deuda, Servicio, Compra, Préstamo, Otro*), filtros (*Todas, Pendientes, Pagadas*), barra de avance y vínculo directo con movimientos de Pagos.
- **Pagos** — Periodos organizados por **selector de año**, comparativa anual en gráfica de barras y confirmación explícita de ingresos cobrados y gastos pagados.
- **Tanda** — Soporte para múltiples tandas, vista en **Tarjetas** o **Tabla**, reordenamiento de turnos, estados (*Pendiente / Pagado / Recibido*), marca de *"Mi turno"* y barra de progreso.
- **Bloc** — Notas libres con buscador, **calculadora automática por línea** (ej. `+8500 Salario`, `-1200 Despensa`) con medidor visual sumas vs. restas, e **imágenes adjuntas** (subir archivo o pegar con `Ctrl + V`, con compresión automática y vista ampliada).
- **Cuenta Google o modo local** — Al iniciar puedes continuar con tu cuenta de Google para respaldar tus datos en la nube de forma privada, o usarla sin conexión guardando todo en `localStorage`.

---

## Estructura del proyecto

```text
control-de-pagos/
├── index.html                 # Estructura principal, pestañas y modales
├── assets/
│   └── icon.svg               # Icono de marca y favicon
├── css/
│   ├── tokens.css             # Paleta, tipografías y tema claro/oscuro
│   ├── base.css               # Reset, layout, navegación y animaciones base
│   ├── components.css         # Botones, formularios, paneles y modales
│   ├── charts.css             # Estilos de gráficas SVG nativas
│   └── features/              # Estilos por sección (total, deudas, pagos, tanda, bloc)
└── js/
    ├── main.js                # Arranque de la aplicación
    ├── config/                # Configuración de Firebase y datos de ejemplo
    ├── core/                  # Utilidades, almacenamiento local, cálculos, estado y sync
    ├── ui/                    # Iconos SVG, gráficas, tema, pestañas y modales
    └── features/              # Lógica y render de cada pestaña
```

---

## Cómo usarla

### Opción 1: Uso local rápido
Abre `index.html` directamente en tu navegador y elige **Continuar sin conexión**.

> **Nota:** Por seguridad de los navegadores, el inicio de sesión con Google requiere `http://localhost` o `https://` (por ejemplo GitHub Pages). En `file://` la app funciona completa en modo local.

### Opción 2: Servidor local (recomendado para probar Google Sign-In)
Puedes usar la extensión **Live Server** en VS Code o cualquier servidor estático en la carpeta del proyecto:

```bash
python -m http.server 8000
```

Luego entra a `http://localhost:8000`.

### Opción 3: GitHub Pages
1. Sube el repositorio a GitHub.
2. Ve a **Settings → Pages**.
3. Selecciona la rama principal (`main`) y la carpeta raíz (`/root`).

---

## Configurar sincronización con Google (Firebase)

Si haces un fork o usas tu propio proyecto de Firebase:

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/) y reemplaza `firebaseConfig` en `js/config/firebase.js`.
2. En **Authentication → Sign-in method**, activa **Google**.
3. En **Authentication → Settings → Authorized domains**, agrega `localhost` y tu dominio publicado (ej. `tu-usuario.github.io`).
4. En **Firestore Database → Rules**, usa reglas privadas por usuario:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

Los datos de cada usuario se guardan de forma aislada en `users/{uid}/app/state`. Las imágenes del Bloc se comprimen automáticamente en el navegador para respetar el límite de tamaño de documento en Firestore (900 KB recomendados).

---

## Tecnologías

- HTML5 semántico (`<dialog>`, accesibilidad básica)
- CSS3 con variables (`color-scheme`, tema claro/oscuro, `prefers-reduced-motion`)
- JavaScript vanilla modular (compatible con `file://` y GitHub Pages)
- Gráficas e iconos en SVG nativo (sin librerías externas)
- Firebase Auth (Google) y Cloud Firestore (opcional)
