/* ==========================================================================
   CONFIG / FIREBASE: Configuración pública del SDK y detección de entorno
   Para activar Google Sign-In en tu proyecto:
   1. En Firebase Console > Authentication > Sign-in method, activa "Google".
   2. Agrega tu dominio (ej. usuario.github.io) en Dominios autorizados.
   3. En Firestore Rules permite leer/escribir solo users/{request.auth.uid}/**.
   ========================================================================== */

window.App = window.App || {};

(function (App) {
  const firebaseConfig = {
    apiKey: 'AIzaSyCJJcLOOkx1uIdw7AMHgS3oUlTuYeSGInA',
    authDomain: 'administrador-pagos.firebaseapp.com',
    projectId: 'administrador-pagos',
    storageBucket: 'administrador-pagos.firebasestorage.app',
    messagingSenderId: '361483595137',
    appId: '1:361483595137:web:c5d1a7cb05c64a3eaa8c80'
  };

  // Detecta si la app se abrió con doble clic (file://), donde Google Popup no opera
  const IS_FILE_PROTOCOL = window.location.protocol === 'file:';

  // Verifica que exista configuración válida y que el SDK se haya cargado
  const FIREBASE_CONFIGURED = !!(
    typeof window.firebase !== 'undefined' &&
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.includes('PON_AQUI')
  );

  // Límite seguro de payload para Firestore (el máximo real del documento es 1 MiB)
  const MAX_CLOUD_BYTES = 900 * 1024;

  App.config = {
    firebaseConfig,
    FIREBASE_CONFIGURED,
    IS_FILE_PROTOCOL,
    MAX_CLOUD_BYTES
  };
})(window.App);
