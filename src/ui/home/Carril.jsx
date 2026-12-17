import FilaDeslizable from "../FilaDeslizable";

// Fila del inicio que se desliza de lado: con el dedo en celular y con
// flechas en computadora. En celular llega hasta la orilla de la pantalla,
// para que la tarjeta cortada invite a deslizar.
export default function Carril({ children }) {
  return (
    <FilaDeslizable
      colorFlecha="#A47E3B"
      colorTexto="#ffffff"
      className="flex gap-4 sm:gap-6 overflow-x-auto overscroll-x-contain -mx-4 px-4 sm:mx-0 sm:px-0 pb-2"
    >
      {children}
    </FilaDeslizable>
  );
}
