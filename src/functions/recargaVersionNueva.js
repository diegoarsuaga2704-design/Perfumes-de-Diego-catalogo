// Después de publicar, quien tenía la página abierta sigue con la versión
// vieja: al entrar a otra sección el navegador pide un archivo que ya no
// existe y saldría "Algo salió mal". En ese caso se recarga sola una vez
// para bajar la versión nueva.

const LLAVE = "recarga_version_nueva";
const ESPERA_MS = 10000; // si vuelve a fallar en menos de esto, es un error real
let recargando = false;

/** ¿El error es por un archivo de una versión anterior que ya no existe? */
export function esErrorDeVersion(error) {
  const msg = String(error?.message || error || "");
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|is not a valid JavaScript MIME type|ChunkLoadError/i.test(
    msg,
  );
}

/**
 * Recarga la página una sola vez. Devuelve true si se está recargando
 * (la pantalla de error no debe salir) y false si ya se intentó hace poco.
 */
export function recargarUnaVez() {
  if (recargando) return true;
  let ultima = 0;
  try {
    ultima = Number(sessionStorage.getItem(LLAVE)) || 0;
  } catch {
    // sin sessionStorage: se recarga igual, una vez por página
  }
  if (Date.now() - ultima < ESPERA_MS) return false;
  try {
    sessionStorage.setItem(LLAVE, String(Date.now()));
  } catch {
    // ignorar
  }
  recargando = true;
  window.location.reload();
  return true;
}
